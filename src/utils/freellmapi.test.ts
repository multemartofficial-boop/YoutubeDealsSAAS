import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  defaultStoredAiConfig,
  decryptSecret,
  encryptSecret,
  executeFreeLlmChat,
  maskApiKey,
  normalizeBaseUrl,
  sanitizeSecretText,
} from '../../server/freellmapi';
import { hashAuthToken, SlidingWindowRateLimiter } from '../../server/security';

test('encryptSecret and decryptSecret round-trip via AES-256-GCM', () => {
  const testKey = crypto.randomBytes(32);
  const raw = 'freellmapi-secret-9876543210abcdef';
  const encrypted = encryptSecret(raw, testKey);

  assert.ok(encrypted.startsWith('v1:'));
  assert.notEqual(encrypted, raw);
  assert.equal(encrypted.includes(raw), false);
  assert.equal(decryptSecret(encrypted, testKey), raw);

  // Tampered auth tag or different key must fail closed
  const wrongKey = crypto.randomBytes(32);
  assert.equal(decryptSecret(encrypted, wrongKey), '');
});

test('maskApiKey never leaks raw key body', () => {
  assert.equal(maskApiKey('freellmapi-1234567890abcdef'), 'freellmapi-••••••••cdef');
  assert.equal(maskApiKey('short'), '••••••••');
  assert.equal(maskApiKey(''), '');
});

test('sanitizeSecretText strips Bearer tokens and known secrets', () => {
  const key1 = 'freellmapi-live-key-abc123xyz';
  const rawError = `Authorization: Bearer ${key1} failed with key=${key1}`;
  const cleaned = sanitizeSecretText(rawError, [key1]);
  assert.equal(cleaned.includes(key1), false);
  assert.ok(cleaned.includes('[REDACTED'));
});

test('normalizeBaseUrl enforces valid http/https URLs', () => {
  assert.equal(normalizeBaseUrl('https://freellmapi.com/v1/'), 'https://freellmapi.com/v1');
  assert.throws(() => normalizeBaseUrl('ftp://invalid.example.com'));
  assert.throws(() => normalizeBaseUrl('not a url'));
});

test('executeFreeLlmChat marks invalid primary key (401) and falls back once to Key 2', async () => {
  const cfg = defaultStoredAiConfig();
  cfg.key1Encrypted = encryptSecret('freellmapi-bad-key-1111111');
  cfg.key1Masked = maskApiKey('freellmapi-bad-key-1111111');
  cfg.key1Enabled = true;
  cfg.key2Encrypted = encryptSecret('freellmapi-good-key-2222222');
  cfg.key2Masked = maskApiKey('freellmapi-good-key-2222222');
  cfg.key2Enabled = true;

  let callCount = 0;
  const mockFetch: typeof fetch = async (_url, init) => {
    callCount += 1;
    const headers = (init?.headers || {}) as Record<string, string>;
    if (headers.Authorization?.includes('1111111')) {
      return new Response(
        JSON.stringify({ error: { message: 'Invalid API key freellmapi-bad-key-1111111' } }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({
        model: 'auto:smart',
        choices: [{ message: { content: '{"ok":true}' } }],
        usage: { prompt_tokens: 18, completion_tokens: 7, total_tokens: 25 },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json', 'x-routed-via': 'groq' } }
    );
  };

  const { result, updatedCfg } = await executeFreeLlmChat({
    cfg,
    messages: [{ role: 'user', content: 'ping' }],
    fetchImpl: mockFetch,
  });

  assert.equal(callCount, 2);
  assert.equal(result.keySlot, 2);
  assert.equal(result.totalTokens, 25);
  assert.equal(result.routedVia, 'groq');
  assert.equal(updatedCfg.key1Status, 'invalid');
  assert.equal(updatedCfg.key1LastError.includes('1111111'), false);
  assert.equal(updatedCfg.key2Status, 'valid');
  assert.equal(updatedCfg.lastConnectionStatus, 'degraded');

  // Subsequent call must skip Key 1 because it is marked invalid (no wasted retries)
  callCount = 0;
  await executeFreeLlmChat({
    cfg: updatedCfg,
    messages: [{ role: 'user', content: 'ping again' }],
    fetchImpl: mockFetch,
  });
  assert.equal(callCount, 1);
});

test('executeFreeLlmChat avoids infinite loops when all enabled keys fail', async () => {
  const cfg = defaultStoredAiConfig();
  cfg.key1Encrypted = encryptSecret('freellmapi-rate-limited-1111');
  cfg.key1Enabled = true;
  cfg.key2Encrypted = encryptSecret('freellmapi-down-2222');
  cfg.key2Enabled = true;

  let attempts = 0;
  const mockFetch: typeof fetch = async () => {
    attempts += 1;
    return new Response(JSON.stringify({ message: 'Rate limit exceeded' }), {
      status: 429,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  await assert.rejects(() =>
    executeFreeLlmChat({
      cfg,
      messages: [{ role: 'user', content: 'hello' }],
      fetchImpl: mockFetch,
    })
  );
  assert.equal(attempts, 2);
});

test('hashAuthToken produces deterministic SHA-256 hex digest and rate limiter enforces window', () => {
  const h1 = hashAuthToken('token-abc');
  const h2 = hashAuthToken('token-abc');
  assert.equal(h1.length, 64);
  assert.equal(h1, h2);
  assert.notEqual(h1, hashAuthToken('token-xyz'));

  const limiter = new SlidingWindowRateLimiter(1000, 2);
  assert.equal(limiter.consume('ip:1', 100).allowed, true);
  assert.equal(limiter.consume('ip:1', 200).allowed, true);
  assert.equal(limiter.consume('ip:1', 300).allowed, false);
  assert.equal(limiter.consume('ip:1', 1200).allowed, true);
});
