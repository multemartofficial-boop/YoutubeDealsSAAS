import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, uuid } from './db';

const DEFAULT_BASE_URL = (process.env.FREELMAPI_BASE_URL || 'https://freellmapi.com/v1').replace(/\/+$/, '');
const DATA_DIR = path.resolve(process.cwd(), 'data');
const KEY_FILE_PATH = path.join(DATA_DIR, '.enc_key');
const REQUEST_TIMEOUT_MS = 18000;

export type KeySlotStatus = 'unconfigured' | 'valid' | 'invalid' | 'rate_limited' | 'error';

export interface StoredFreeLlmConfig {
  provider: 'FreeLLMAPI';
  baseUrl: string;
  model: string;
  key1Encrypted: string;
  key1Masked: string;
  key1Enabled: boolean;
  key1Status: KeySlotStatus;
  key1LastError: string;
  key2Encrypted: string;
  key2Masked: string;
  key2Enabled: boolean;
  key2Status: KeySlotStatus;
  key2LastError: string;
  extractionEnabled: boolean;
  complianceEnabled: boolean;
  assistantEnabled: boolean;
  extractionInstructions: string;
  complianceInstructions: string;
  lastConnectionStatus: 'unconfigured' | 'connected' | 'degraded' | 'error';
  lastConnectionAt: string | null;
  lastConnectionMessage: string;
  discoveredModels: string[];
  lastModelsSyncAt: string | null;
  providerUsageSnapshot: Record<string, unknown> | null;
  providerUsageSupported: boolean | null;
  lastUsageSyncAt: string | null;
}

export interface PublicFreeLlmConfig {
  provider: 'FreeLLMAPI';
  baseUrl: string;
  model: string;
  key1Configured: boolean;
  key1Masked: string;
  key1Enabled: boolean;
  key1Status: KeySlotStatus;
  key1LastError: string;
  key2Configured: boolean;
  key2Masked: string;
  key2Enabled: boolean;
  key2Status: KeySlotStatus;
  key2LastError: string;
  extractionEnabled: boolean;
  complianceEnabled: boolean;
  assistantEnabled: boolean;
  extractionInstructions: string;
  complianceInstructions: string;
  lastConnectionStatus: 'unconfigured' | 'connected' | 'degraded' | 'error';
  lastConnectionAt: string | null;
  lastConnectionMessage: string;
  discoveredModels: string[];
  lastModelsSyncAt: string | null;
  providerUsageSnapshot: Record<string, unknown> | null;
  providerUsageSupported: boolean | null;
  lastUsageSyncAt: string | null;
  balanceSupported: false;
  balanceNotice: string;
}

export function defaultStoredAiConfig(): StoredFreeLlmConfig {
  return {
    provider: 'FreeLLMAPI',
    baseUrl: DEFAULT_BASE_URL,
    model: 'auto',
    key1Encrypted: '',
    key1Masked: '',
    key1Enabled: true,
    key1Status: 'unconfigured',
    key1LastError: '',
    key2Encrypted: '',
    key2Masked: '',
    key2Enabled: true,
    key2Status: 'unconfigured',
    key2LastError: '',
    extractionEnabled: true,
    complianceEnabled: true,
    assistantEnabled: true,
    extractionInstructions:
      'Extract sponsorship terms conservatively and list missing or ambiguous items in uncertainFields.',
    complianceInstructions:
      'Assess disclosure clarity objectively without claiming guaranteed legal compliance.',
    lastConnectionStatus: 'unconfigured',
    lastConnectionAt: null,
    lastConnectionMessage: 'No FreeLLMAPI key configured yet.',
    discoveredModels: ['auto', 'auto:smart', 'auto:fast', 'auto:reliable', 'auto:balanced'],
    lastModelsSyncAt: null,
    providerUsageSnapshot: null,
    providerUsageSupported: null,
    lastUsageSyncAt: null,
  };
}

let cachedEncryptionKey: Buffer | null = null;

export function getEncryptionKey(): Buffer {
  if (cachedEncryptionKey) return cachedEncryptionKey;
  const envSecret = (process.env.AI_ENCRYPTION_KEY || process.env.SESSION_SECRET || '').trim();
  if (envSecret.length >= 16) {
    cachedEncryptionKey = crypto.createHash('sha256').update(envSecret).digest();
    return cachedEncryptionKey;
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(KEY_FILE_PATH)) {
    const raw = fs.readFileSync(KEY_FILE_PATH, 'utf8').trim();
    if (/^[a-f0-9]{64}$/i.test(raw)) {
      cachedEncryptionKey = Buffer.from(raw, 'hex');
      return cachedEncryptionKey;
    }
  }
  const generated = crypto.randomBytes(32);
  fs.writeFileSync(KEY_FILE_PATH, generated.toString('hex'), { mode: 0o600 });
  cachedEncryptionKey = generated;
  return cachedEncryptionKey;
}

export function encryptSecret(plaintext: string, keyOverride?: Buffer): string {
  const value = plaintext.trim();
  if (!value) return '';
  const key = keyOverride ?? getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(payload: string, keyOverride?: Buffer): string {
  if (!payload || !payload.startsWith('v1:')) return '';
  const parts = payload.split(':');
  if (parts.length !== 4) return '';
  try {
    const key = keyOverride ?? getEncryptionKey();
    const iv = Buffer.from(parts[1], 'hex');
    const tag = Buffer.from(parts[2], 'hex');
    const encrypted = Buffer.from(parts[3], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

export function maskApiKey(rawKey: string): string {
  const k = rawKey.trim();
  if (!k) return '';
  if (k.length <= 8) return '••••••••';
  const last4 = k.slice(-4);
  const dashIdx = k.indexOf('-');
  if (dashIdx > 0 && dashIdx <= 12) {
    return `${k.slice(0, dashIdx + 1)}••••••••${last4}`;
  }
  return `${k.slice(0, 4)}••••••••${last4}`;
}

export function normalizeBaseUrl(rawUrl: string | undefined): string {
  const cleaned = (rawUrl || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
  if (!cleaned) return DEFAULT_BASE_URL;
  let parsed: URL;
  try {
    parsed = new URL(cleaned);
  } catch {
    throw new Error('Invalid FreeLLMAPI Base URL.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('FreeLLMAPI Base URL must use http or https.');
  }
  return parsed.toString().replace(/\/+$/, '');
}

export function sanitizeSecretText(message: string, knownSecrets: string[] = []): string {
  let output = String(message || '').trim();
  for (const secret of knownSecrets) {
    const trimmed = secret.trim();
    if (trimmed.length >= 6) {
      output = output.split(trimmed).join('[REDACTED_KEY]');
    }
  }
  output = output.replace(/Bearer\s+[A-Za-z0-9._\-+/=]{8,}/gi, 'Bearer [REDACTED]');
  output = output.replace(/\b(?:freellmapi|sk|flm)-[A-Za-z0-9_\-]{8,}/gi, '[REDACTED_KEY]');
  return output.slice(0, 400);
}

export function getStoredAiConfig(): StoredFreeLlmConfig {
  const defaults = defaultStoredAiConfig();
  const row = db.prepare("SELECT value_json FROM admin_settings WHERE key = 'ai_config'").get() as
    | { value_json: string }
    | undefined;
  if (!row) return defaults;
  try {
    const parsed = JSON.parse(row.value_json);
    if (parsed.provider !== 'FreeLLMAPI') {
      return defaults;
    }
    return {
      ...defaults,
      ...parsed,
      provider: 'FreeLLMAPI',
      discoveredModels: Array.isArray(parsed.discoveredModels)
        ? parsed.discoveredModels
        : defaults.discoveredModels,
    };
  } catch {
    return defaults;
  }
}

export function saveStoredAiConfig(config: StoredFreeLlmConfig): void {
  db.prepare(`
    INSERT INTO admin_settings (key, value_json, updated_at)
    VALUES ('ai_config', ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')
  `).run(JSON.stringify(config));
}

export function toPublicAiConfig(cfg: StoredFreeLlmConfig): PublicFreeLlmConfig {
  return {
    provider: 'FreeLLMAPI',
    baseUrl: cfg.baseUrl,
    model: cfg.model,
    key1Configured: Boolean(cfg.key1Encrypted),
    key1Masked: cfg.key1Masked,
    key1Enabled: cfg.key1Enabled,
    key1Status: cfg.key1Encrypted ? cfg.key1Status : 'unconfigured',
    key1LastError: cfg.key1LastError,
    key2Configured: Boolean(cfg.key2Encrypted),
    key2Masked: cfg.key2Masked,
    key2Enabled: cfg.key2Enabled,
    key2Status: cfg.key2Encrypted ? cfg.key2Status : 'unconfigured',
    key2LastError: cfg.key2LastError,
    extractionEnabled: cfg.extractionEnabled,
    complianceEnabled: cfg.complianceEnabled,
    assistantEnabled: cfg.assistantEnabled,
    extractionInstructions: cfg.extractionInstructions,
    complianceInstructions: cfg.complianceInstructions,
    lastConnectionStatus: cfg.lastConnectionStatus,
    lastConnectionAt: cfg.lastConnectionAt,
    lastConnectionMessage: cfg.lastConnectionMessage,
    discoveredModels: cfg.discoveredModels,
    lastModelsSyncAt: cfg.lastModelsSyncAt,
    providerUsageSnapshot: cfg.providerUsageSnapshot,
    providerUsageSupported: cfg.providerUsageSupported,
    lastUsageSyncAt: cfg.lastUsageSyncAt,
    balanceSupported: false,
    balanceNotice:
      'FreeLLMAPI aggregates free LLM provider tiers and does not expose an account balance or credits endpoint. Observed token consumption below reflects real responses logged by Kordia (plus provider /usage when exposed).',
  };
}

export function getPublicAiConfig(): PublicFreeLlmConfig {
  return toPublicAiConfig(getStoredAiConfig());
}

export function isFreeLlmConfigured(): boolean {
  const cfg = getStoredAiConfig();
  const hasK1 = Boolean(cfg.key1Encrypted && cfg.key1Enabled && cfg.key1Status !== 'invalid');
  const hasK2 = Boolean(cfg.key2Encrypted && cfg.key2Enabled && cfg.key2Status !== 'invalid');
  return hasK1 || hasK2;
}

export function updateAdminAiSettings(input: {
  baseUrl?: string;
  model?: string;
  key1Input?: string;
  clearKey1?: boolean;
  key1Enabled?: boolean;
  key2Input?: string;
  clearKey2?: boolean;
  key2Enabled?: boolean;
  extractionEnabled?: boolean;
  complianceEnabled?: boolean;
  assistantEnabled?: boolean;
  extractionInstructions?: string;
  complianceInstructions?: string;
}): PublicFreeLlmConfig {
  const current = getStoredAiConfig();
  const next: StoredFreeLlmConfig = { ...current };

  if (typeof input.baseUrl === 'string' && input.baseUrl.trim()) {
    next.baseUrl = normalizeBaseUrl(input.baseUrl);
  }
  if (typeof input.model === 'string' && input.model.trim()) {
    next.model = input.model.trim().slice(0, 120);
  }
  if (typeof input.extractionEnabled === 'boolean') next.extractionEnabled = input.extractionEnabled;
  if (typeof input.complianceEnabled === 'boolean') next.complianceEnabled = input.complianceEnabled;
  if (typeof input.assistantEnabled === 'boolean') next.assistantEnabled = input.assistantEnabled;
  if (typeof input.extractionInstructions === 'string') {
    next.extractionInstructions = input.extractionInstructions.trim().slice(0, 1000);
  }
  if (typeof input.complianceInstructions === 'string') {
    next.complianceInstructions = input.complianceInstructions.trim().slice(0, 1000);
  }

  if (input.clearKey1) {
    next.key1Encrypted = '';
    next.key1Masked = '';
    next.key1Status = 'unconfigured';
    next.key1LastError = '';
  } else if (typeof input.key1Input === 'string' && input.key1Input.trim()) {
    const clean = input.key1Input.trim();
    next.key1Encrypted = encryptSecret(clean);
    next.key1Masked = maskApiKey(clean);
    next.key1Status = 'unconfigured';
    next.key1LastError = '';
  }
  if (typeof input.key1Enabled === 'boolean') {
    next.key1Enabled = input.key1Enabled;
  }

  if (input.clearKey2) {
    next.key2Encrypted = '';
    next.key2Masked = '';
    next.key2Status = 'unconfigured';
    next.key2LastError = '';
  } else if (typeof input.key2Input === 'string' && input.key2Input.trim()) {
    const clean = input.key2Input.trim();
    next.key2Encrypted = encryptSecret(clean);
    next.key2Masked = maskApiKey(clean);
    next.key2Status = 'unconfigured';
    next.key2LastError = '';
  }
  if (typeof input.key2Enabled === 'boolean') {
    next.key2Enabled = input.key2Enabled;
  }

  const anyEnabled =
    (next.key1Encrypted && next.key1Enabled) || (next.key2Encrypted && next.key2Enabled);
  if (!anyEnabled) {
    next.lastConnectionStatus = 'unconfigured';
    next.lastConnectionMessage = 'No active FreeLLMAPI key enabled.';
  }

  saveStoredAiConfig(next);
  return toPublicAiConfig(next);
}

interface SlotCandidate {
  slot: 1 | 2;
  apiKey: string;
}

function getEligibleKeyCandidates(cfg: StoredFreeLlmConfig, includeInvalid = false): SlotCandidate[] {
  const candidates: SlotCandidate[] = [];
  if (cfg.key1Encrypted && cfg.key1Enabled && (includeInvalid || cfg.key1Status !== 'invalid')) {
    const k1 = decryptSecret(cfg.key1Encrypted);
    if (k1) candidates.push({ slot: 1, apiKey: k1 });
  }
  if (cfg.key2Encrypted && cfg.key2Enabled && (includeInvalid || cfg.key2Status !== 'invalid')) {
    const k2 = decryptSecret(cfg.key2Encrypted);
    if (k2) candidates.push({ slot: 2, apiKey: k2 });
  }
  return candidates;
}

function logAiCall(params: {
  requestId: string;
  workspaceId: string | null;
  userId: string | null;
  feature: string;
  model: string;
  routedVia?: string;
  keySlot: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  latencyMs: number;
  status: 'success' | 'error' | 'unconfigured';
  errorMessage?: string;
}): void {
  db.prepare(`
    INSERT INTO ai_usage_logs (
      id, request_id, workspace_id, user_id, feature, model, routed_via, key_slot,
      input_tokens, output_tokens, total_tokens, estimated_tokens, latency_ms, status, error_message
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    uuid(),
    params.requestId,
    params.workspaceId,
    params.userId,
    params.feature,
    params.model,
    params.routedVia || '',
    params.keySlot,
    params.inputTokens,
    params.outputTokens,
    params.totalTokens,
    params.totalTokens,
    params.latencyMs,
    params.status,
    params.errorMessage ? params.errorMessage.slice(0, 400) : ''
  );
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export interface ChatExecutionResult {
  requestId: string;
  content: string;
  model: string;
  routedVia: string;
  keySlot: 1 | 2;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  latencyMs: number;
}

export async function executeFreeLlmChat(params: {
  cfg: StoredFreeLlmConfig;
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  jsonMode?: boolean;
  temperature?: number;
  maxTokens?: number;
  includeInvalid?: boolean;
  fetchImpl?: typeof fetch;
}): Promise<{ result: ChatExecutionResult; updatedCfg: StoredFreeLlmConfig }> {
  const candidates = getEligibleKeyCandidates(params.cfg, Boolean(params.includeInvalid));
  const nextCfg: StoredFreeLlmConfig = { ...params.cfg };
  const secrets = candidates.map((c) => c.apiKey);
  const fetchFn = params.fetchImpl ?? fetch;

  if (candidates.length === 0) {
    throw new Error(
      'No valid, enabled FreeLLMAPI key is configured. Ask an administrator to configure Key 1 or Key 2 in the Control Center.'
    );
  }

  let lastErrMessage = 'FreeLLMAPI request failed.';
  const requestId = uuid();

  for (const candidate of candidates) {
    const startedAt = Date.now();
    try {
      const payload: Record<string, unknown> = {
        model: nextCfg.model || 'auto',
        messages: params.messages,
        temperature: params.temperature ?? 0.2,
      };
      if (params.maxTokens) payload.max_tokens = params.maxTokens;
      if (params.jsonMode) payload.response_format = { type: 'json_object' };

      const res = await fetchWithTimeout(
        `${nextCfg.baseUrl}/chat/completions`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${candidate.apiKey}`,
          },
          body: JSON.stringify(payload),
        },
        fetchFn
      );

      const latencyMs = Date.now() - startedAt;
      const textBody = await res.text();
      let parsedBody: Record<string, unknown> = {};
      try {
        parsedBody = textBody ? (JSON.parse(textBody) as Record<string, unknown>) : {};
      } catch {
        parsedBody = {};
      }

      if (!res.ok) {
        const apiErrObj = (parsedBody.error || {}) as Record<string, unknown>;
        const rawErr =
          (typeof apiErrObj.message === 'string' && apiErrObj.message) ||
          (typeof parsedBody.message === 'string' && parsedBody.message) ||
          `HTTP ${res.status} from FreeLLMAPI`;
        const cleanErr = sanitizeSecretText(rawErr, secrets);
        lastErrMessage = `Key ${candidate.slot}: ${cleanErr}`;

        const statusValue: KeySlotStatus =
          res.status === 401 || res.status === 403
            ? 'invalid'
            : res.status === 429
            ? 'rate_limited'
            : 'error';

        if (candidate.slot === 1) {
          nextCfg.key1Status = statusValue;
          nextCfg.key1LastError = cleanErr;
        } else {
          nextCfg.key2Status = statusValue;
          nextCfg.key2LastError = cleanErr;
        }
        continue;
      }

      const choices = Array.isArray(parsedBody.choices)
        ? (parsedBody.choices as Array<{ message?: { content?: string } }>)
        : [];
      const content = String(choices[0]?.message?.content ?? '').trim();
      if (!content) {
        lastErrMessage = `Key ${candidate.slot}: Empty completion returned by provider.`;
        if (candidate.slot === 1) {
          nextCfg.key1Status = 'error';
          nextCfg.key1LastError = 'Empty completion returned by provider.';
        } else {
          nextCfg.key2Status = 'error';
          nextCfg.key2LastError = 'Empty completion returned by provider.';
        }
        continue;
      }

      const usage = (parsedBody.usage || {}) as Record<string, unknown>;
      const inputTokens = Number(usage.prompt_tokens || 0);
      const outputTokens = Number(usage.completion_tokens || 0);
      const totalTokens = Number(usage.total_tokens || inputTokens + outputTokens || 0);
      const actualModel = String(parsedBody.model || nextCfg.model || 'auto');
      const routedVia = res.headers.get('x-routed-via') || '';

      if (candidate.slot === 1) {
        nextCfg.key1Status = 'valid';
        nextCfg.key1LastError = '';
      } else {
        nextCfg.key2Status = 'valid';
        nextCfg.key2LastError = '';
      }

      nextCfg.lastConnectionStatus = candidate.slot === 2 && nextCfg.key1Enabled && nextCfg.key1Encrypted ? 'degraded' : 'connected';
      nextCfg.lastConnectionAt = new Date().toISOString();
      nextCfg.lastConnectionMessage =
        nextCfg.lastConnectionStatus === 'degraded'
          ? `Active via fallback Key 2 (${actualModel}).`
          : `Connected via Key ${candidate.slot} (${actualModel}).`;

      return {
        result: {
          requestId,
          content,
          model: actualModel,
          routedVia,
          keySlot: candidate.slot,
          inputTokens,
          outputTokens,
          totalTokens,
          latencyMs,
        },
        updatedCfg: nextCfg,
      };
    } catch (err) {
      const cleanErr = sanitizeSecretText(
        err instanceof Error && err.name === 'AbortError'
          ? 'Provider request timed out'
          : err instanceof Error
          ? err.message
          : 'Network error connecting to FreeLLMAPI',
        secrets
      );
      lastErrMessage = `Key ${candidate.slot}: ${cleanErr}`;
      if (candidate.slot === 1) {
        nextCfg.key1Status = 'error';
        nextCfg.key1LastError = cleanErr;
      } else {
        nextCfg.key2Status = 'error';
        nextCfg.key2LastError = cleanErr;
      }
    }
  }

  nextCfg.lastConnectionStatus = 'error';
  nextCfg.lastConnectionMessage = sanitizeSecretText(lastErrMessage, secrets);
  const error = new Error(nextCfg.lastConnectionMessage);
  (error as Error & { updatedCfg?: StoredFreeLlmConfig; requestId?: string }).updatedCfg = nextCfg;
  (error as Error & { requestId?: string }).requestId = requestId;
  throw error;
}

export async function fetchFreeLlmModels(
  baseUrl: string,
  apiKey: string,
  fetchImpl: typeof fetch = fetch
): Promise<string[]> {
  const res = await fetchWithTimeout(
    `${baseUrl}/models`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
    },
    fetchImpl,
    10000
  );
  if (!res.ok) return [];
  const data = (await res.json()) as { data?: Array<{ id?: string }> };
  if (!Array.isArray(data.data)) return [];
  return data.data
    .map((m) => String(m?.id || '').trim())
    .filter(Boolean)
    .slice(0, 60);
}

export async function fetchFreeLlmProviderUsage(
  baseUrl: string,
  apiKey: string,
  fetchImpl: typeof fetch = fetch
): Promise<{ supported: boolean; snapshot: Record<string, unknown> | null }> {
  try {
    const res = await fetchWithTimeout(
      `${baseUrl}/usage`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
      },
      fetchImpl,
      8000
    );
    if (res.status === 404 || res.status === 405 || res.status === 501) {
      return { supported: false, snapshot: null };
    }
    if (!res.ok) {
      return { supported: false, snapshot: null };
    }
    const payload = (await res.json()) as Record<string, unknown>;
    return { supported: true, snapshot: payload };
  } catch {
    return { supported: false, snapshot: null };
  }
}

export async function testFreeLlmConnection(fetchImpl: typeof fetch = fetch): Promise<{
  ok: boolean;
  config: PublicFreeLlmConfig;
  testedSlots: Array<{
    slot: 1 | 2;
    status: KeySlotStatus;
    latencyMs: number;
    model?: string;
    message: string;
  }>;
}> {
  const cfg = getStoredAiConfig();
  const candidates = getEligibleKeyCandidates(cfg, true);
  const secrets = candidates.map((c) => c.apiKey);
  const nextCfg: StoredFreeLlmConfig = { ...cfg };

  if (candidates.length === 0) {
    nextCfg.lastConnectionStatus = 'unconfigured';
    nextCfg.lastConnectionMessage = 'No enabled FreeLLMAPI API keys configured.';
    saveStoredAiConfig(nextCfg);
    return {
      ok: false,
      config: toPublicAiConfig(nextCfg),
      testedSlots: [],
    };
  }

  const testedSlots: Array<{
    slot: 1 | 2;
    status: KeySlotStatus;
    latencyMs: number;
    model?: string;
    message: string;
  }> = [];

  let anyValid = false;
  let winningApiKey = '';
  let winningModel = '';

  for (const candidate of candidates) {
    const startedAt = Date.now();
    try {
      const res = await fetchWithTimeout(
        `${nextCfg.baseUrl}/chat/completions`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${candidate.apiKey}`,
          },
          body: JSON.stringify({
            model: nextCfg.model || 'auto',
            messages: [{ role: 'user', content: 'Reply with OK' }],
            max_tokens: 12,
            temperature: 0,
          }),
        },
        fetchImpl,
        15000
      );
      const latencyMs = Date.now() - startedAt;
      const bodyText = await res.text();
      let parsed: Record<string, unknown> = {};
      try {
        parsed = bodyText ? (JSON.parse(bodyText) as Record<string, unknown>) : {};
      } catch {
        parsed = {};
      }

      if (!res.ok) {
        const errObj = (parsed.error || {}) as Record<string, unknown>;
        const cleanMsg = sanitizeSecretText(
          String(errObj.message || parsed.message || `HTTP ${res.status}`),
          secrets
        );
        const status: KeySlotStatus =
          res.status === 401 || res.status === 403
            ? 'invalid'
            : res.status === 429
            ? 'rate_limited'
            : 'error';
        if (candidate.slot === 1) {
          nextCfg.key1Status = status;
          nextCfg.key1LastError = cleanMsg;
        } else {
          nextCfg.key2Status = status;
          nextCfg.key2LastError = cleanMsg;
        }
        testedSlots.push({
          slot: candidate.slot,
          status,
          latencyMs,
          message: cleanMsg,
        });
        logAiCall({
          requestId: uuid(),
          workspaceId: null,
          userId: null,
          feature: 'connection_test',
          model: nextCfg.model || 'auto',
          keySlot: candidate.slot,
          inputTokens: 0,
          outputTokens: 0,
          totalTokens: 0,
          latencyMs,
          status: 'error',
          errorMessage: cleanMsg,
        });
        continue;
      }

      const actualModel = String(parsed.model || nextCfg.model || 'auto');
      const usage = (parsed.usage || {}) as Record<string, unknown>;
      const inputTokens = Number(usage.prompt_tokens || 0);
      const outputTokens = Number(usage.completion_tokens || 0);
      const totalTokens = Number(usage.total_tokens || inputTokens + outputTokens || 0);

      if (candidate.slot === 1) {
        nextCfg.key1Status = 'valid';
        nextCfg.key1LastError = '';
      } else {
        nextCfg.key2Status = 'valid';
        nextCfg.key2LastError = '';
      }

      anyValid = true;
      if (!winningApiKey) {
        winningApiKey = candidate.apiKey;
        winningModel = actualModel;
      }

      testedSlots.push({
        slot: candidate.slot,
        status: 'valid',
        latencyMs,
        model: actualModel,
        message: `Verified (${actualModel}) in ${latencyMs}ms`,
      });

      logAiCall({
        requestId: uuid(),
        workspaceId: null,
        userId: null,
        feature: 'connection_test',
        model: actualModel,
        routedVia: res.headers.get('x-routed-via') || '',
        keySlot: candidate.slot,
        inputTokens,
        outputTokens,
        totalTokens,
        latencyMs,
        status: 'success',
      });
    } catch (err) {
      const latencyMs = Date.now() - startedAt;
      const cleanMsg = sanitizeSecretText(
        err instanceof Error && err.name === 'AbortError'
          ? 'Connection test timed out'
          : err instanceof Error
          ? err.message
          : 'Network failure',
        secrets
      );
      if (candidate.slot === 1) {
        nextCfg.key1Status = 'error';
        nextCfg.key1LastError = cleanMsg;
      } else {
        nextCfg.key2Status = 'error';
        nextCfg.key2LastError = cleanMsg;
      }
      testedSlots.push({
        slot: candidate.slot,
        status: 'error',
        latencyMs,
        message: cleanMsg,
      });
    }
  }

  if (winningApiKey) {
    try {
      const models = await fetchFreeLlmModels(nextCfg.baseUrl, winningApiKey, fetchImpl);
      if (models.length > 0) {
        nextCfg.discoveredModels = models;
        nextCfg.lastModelsSyncAt = new Date().toISOString();
      }
    } catch {
      // Optional metadata call; ignore failure
    }
    const usageProbe = await fetchFreeLlmProviderUsage(nextCfg.baseUrl, winningApiKey, fetchImpl);
    nextCfg.providerUsageSupported = usageProbe.supported;
    nextCfg.providerUsageSnapshot = usageProbe.snapshot;
    nextCfg.lastUsageSyncAt = new Date().toISOString();
  }

  const allSucceeded = testedSlots.length > 0 && testedSlots.every((t) => t.status === 'valid');
  nextCfg.lastConnectionAt = new Date().toISOString();
  if (allSucceeded) {
    nextCfg.lastConnectionStatus = 'connected';
    nextCfg.lastConnectionMessage = `Verified ${testedSlots.length} key(s); active model ${winningModel || nextCfg.model}.`;
  } else if (anyValid) {
    nextCfg.lastConnectionStatus = 'degraded';
    nextCfg.lastConnectionMessage = `Connected with fallback; review failing key slot details.`;
  } else {
    nextCfg.lastConnectionStatus = 'error';
    nextCfg.lastConnectionMessage = testedSlots[0]?.message || 'Connection test failed.';
  }

  saveStoredAiConfig(nextCfg);
  return {
    ok: anyValid,
    config: toPublicAiConfig(nextCfg),
    testedSlots,
  };
}

export function extractJsonObject<T>(raw: string): T {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    // Strip markdown fences if model included them
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      try {
        return JSON.parse(fenced[1].trim()) as T;
      } catch {
        // continue
      }
    }
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1)) as T;
    }
    throw new Error('Provider returned non-JSON output.');
  }
}

async function runStructuredFeature<T>(params: {
  workspaceId: string;
  userId: string;
  feature: string;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  checkEnabled: (cfg: StoredFreeLlmConfig) => string | null;
}): Promise<T> {
  const cfg = getStoredAiConfig();
  const disabledReason = params.checkEnabled(cfg);
  if (disabledReason) {
    throw new Error(disabledReason);
  }

  const candidates = getEligibleKeyCandidates(cfg, false);
  if (candidates.length === 0) {
    logAiCall({
      requestId: uuid(),
      workspaceId: params.workspaceId,
      userId: params.userId,
      feature: params.feature,
      model: cfg.model || 'auto',
      keySlot: 0,
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      latencyMs: 0,
      status: 'unconfigured',
      errorMessage: 'No enabled FreeLLMAPI key is available.',
    });
    throw new Error(
      'AI is not configured yet. Ask your administrator to configure a FreeLLMAPI key in the Control Center.'
    );
  }

  try {
    const { result, updatedCfg } = await executeFreeLlmChat({
      cfg,
      messages: [
        { role: 'system', content: params.systemPrompt },
        { role: 'user', content: params.userPrompt },
      ],
      jsonMode: true,
      temperature: params.temperature ?? 0.2,
    });
    saveStoredAiConfig(updatedCfg);
    const parsed = extractJsonObject<T>(result.content);
    logAiCall({
      requestId: result.requestId,
      workspaceId: params.workspaceId,
      userId: params.userId,
      feature: params.feature,
      model: result.model,
      routedVia: result.routedVia,
      keySlot: result.keySlot,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      totalTokens: result.totalTokens,
      latencyMs: result.latencyMs,
      status: 'success',
    });
    return parsed;
  } catch (err) {
    const tagged = err as Error & { updatedCfg?: StoredFreeLlmConfig; requestId?: string };
    if (tagged.updatedCfg) {
      saveStoredAiConfig(tagged.updatedCfg);
    }
    logAiCall({
      requestId: tagged.requestId || uuid(),
      workspaceId: params.workspaceId,
      userId: params.userId,
      feature: params.feature,
      model: cfg.model || 'auto',
      keySlot: 0,
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      latencyMs: 0,
      status: 'error',
      errorMessage: sanitizeSecretText(
        err instanceof Error ? err.message : 'FreeLLMAPI error',
        candidates.map((c) => c.apiKey)
      ),
    });
    throw err;
  }
}

export async function extractDealFromText(workspaceId: string, userId: string, rawText: string) {
  return runStructuredFeature<{
    brandName: string;
    campaignName: string;
    title: string;
    compensation: number;
    currency: string;
    platform: string;
    deliverables: string[];
    deadline: string;
    paymentTerms: string;
    usageRights: string;
    exclusivityTerms: string;
    revisionLimit: number;
    disclosureRequirements: string;
    uncertainFields: string[];
  }>({
    workspaceId,
    userId,
    feature: 'deal_extraction',
    checkEnabled: (cfg) =>
      cfg.extractionEnabled ? null : 'AI deal extraction is currently disabled by administrator settings.',
    systemPrompt: `You are a creator business operations assistant. Never fabricate compensation numbers or deadlines that are not in the source text. Always return strictly valid JSON matching keys: brandName (string), campaignName (string), title (string), compensation (number), currency (string), platform (string), deliverables (string[]), deadline (string YYYY-MM-DD or empty), paymentTerms (string), usageRights (string), exclusivityTerms (string), revisionLimit (number), disclosureRequirements (string), uncertainFields (string[]). ${getStoredAiConfig().extractionInstructions}`,
    userPrompt: `Extract structured sponsorship deal fields from this email or brief. Leave unknown strings empty and list uncertain/missing items in uncertainFields:\n\n${rawText.slice(0, 12000)}`,
  });
}

export async function extractContractTerms(workspaceId: string, userId: string, rawText: string) {
  return runStructuredFeature<{
    compensation: string;
    paymentTerms: string;
    deliverables: string[];
    deadlines: string[];
    usageRights: string;
    exclusivity: string;
    revisionLimit: string;
    termination: string;
    uncertainFields: string[];
    obligations: Array<{
      category: string;
      description: string;
      dueDate: string;
      isUncertain: boolean;
    }>;
  }>({
    workspaceId,
    userId,
    feature: 'contract_extraction',
    checkEnabled: (cfg) =>
      cfg.extractionEnabled ? null : 'AI contract extraction is currently disabled by administrator settings.',
    systemPrompt: `You provide informational contract summaries, NOT legal advice. Clearly mark uncertain or missing terms in uncertainFields. Return strictly valid JSON with keys: compensation (string), paymentTerms (string), deliverables (string[]), deadlines (string[]), usageRights (string), exclusivity (string), revisionLimit (string), termination (string), uncertainFields (string[]), obligations (array of {category, description, dueDate, isUncertain}). ${getStoredAiConfig().extractionInstructions}`,
    userPrompt: `Analyze this creator sponsorship contract text and extract key commercial terms, obligations, deadlines, and unusual or missing clauses:\n\n${rawText.slice(0, 16000)}`,
  });
}

export async function assessComplianceWithAI(
  workspaceId: string,
  userId: string,
  params: {
    submittedText: string;
    contentType: string;
    platform: string;
    region: string;
    guidelineSummary?: string;
  }
) {
  return runStructuredFeature<{
    aiDisclosureClassification: string;
    aiConfidenceNote: string;
    findings: Array<{
      category: string;
      severity: string;
      message: string;
      suggestion: string;
    }>;
  }>({
    workspaceId,
    userId,
    feature: 'compliance_check',
    checkEnabled: (cfg) =>
      cfg.complianceEnabled ? null : 'AI compliance assessment is disabled by administrator settings.',
    systemPrompt: `Assess sponsorship disclosure clarity, brand guideline alignment, and whether AI-generated/manipulated disclosure may apply. Differentiate ordinary_editing, ai_assisted, ai_generated, and synthetic_media. Never claim guaranteed legal compliance. Return strictly valid JSON with keys: aiDisclosureClassification (string), aiConfidenceNote (string), findings (array of {category, severity, message, suggestion}). ${getStoredAiConfig().complianceInstructions}`,
    userPrompt: `Content Type: ${params.contentType}\nPlatform: ${params.platform}\nTarget Region: ${params.region}\nBrand Guidelines: ${params.guidelineSummary || 'None provided'}\n\nSubmitted Content:\n${params.submittedText.slice(0, 10000)}`,
  });
}

export async function generateBusinessInsights(
  workspaceId: string,
  userId: string,
  snapshot: Record<string, unknown>
) {
  return runStructuredFeature<{
    summary: string;
    opportunities: string[];
    riskAlerts: string[];
    revenueAdvice: string[];
  }>({
    workspaceId,
    userId,
    feature: 'business_insights',
    checkEnabled: (cfg) =>
      cfg.assistantEnabled ? null : 'AI creator assistant is disabled by administrator settings.',
    systemPrompt: `You are an analytical creator business operations advisor. Base all observations strictly on the workspace figures supplied—never invent fake numbers or guarantees. Return strictly valid JSON with keys: summary (string, max 2 sentences), opportunities (string[], 2-4 concrete points), riskAlerts (string[], 1-3 concrete alerts), revenueAdvice (string[], 2-3 actionable pricing/collection steps).`,
    userPrompt: `Analyze this creator workspace summary and provide practical business insights:\n${JSON.stringify(snapshot)}`,
    temperature: 0.3,
  });
}

export async function generateProposalAssist(
  workspaceId: string,
  userId: string,
  params: {
    dealTitle: string;
    brandName: string;
    platform: string;
    stage: string;
    compensation: number;
    currency: string;
    deliverablesSummary: string;
    goal: 'pitch' | 'follow_up' | 'invoice_nudge' | 'negotiate_rate';
    creatorName: string;
  }
) {
  return runStructuredFeature<{
    subject: string;
    emailDraft: string;
    negotiationTips: string[];
  }>({
    workspaceId,
    userId,
    feature: 'proposal_assist',
    checkEnabled: (cfg) =>
      cfg.assistantEnabled ? null : 'AI creator assistant is disabled by administrator settings.',
    systemPrompt: `You write concise, professional brand partnership emails and negotiation notes for creators. Do not fabricate metrics or false claims. Return strictly valid JSON with keys: subject (string), emailDraft (string), negotiationTips (string[], 2-3 concise bullet strings).`,
    userPrompt: `Goal: ${params.goal}\nCreator/Studio: ${params.creatorName}\nBrand: ${params.brandName}\nDeal: ${params.dealTitle}\nPlatform: ${params.platform}\nStage: ${params.stage}\nCompensation: ${params.currency} ${params.compensation}\nDeliverables: ${params.deliverablesSummary}`,
    temperature: 0.35,
  });
}

export async function generateWorkflowRecommendations(
  workspaceId: string,
  userId: string,
  snapshot: Record<string, unknown>
) {
  return runStructuredFeature<{
    prioritySummary: string;
    recommendations: Array<{
      title: string;
      reason: string;
      actionLabel: string;
      targetModule: string;
    }>;
  }>({
    workspaceId,
    userId,
    feature: 'workflow_assistant',
    checkEnabled: (cfg) =>
      cfg.assistantEnabled ? null : 'AI creator assistant is disabled by administrator settings.',
    systemPrompt: `You are a creator workflow assistant. Recommend only realistic next steps based on the creator's actual counts and deadlines. Allowed targetModule values: overview, deals, brands, contracts, deliverables, invoices, payments, compliance, calendar, analytics. Return strictly valid JSON with keys: prioritySummary (string), recommendations (array of up to 4 items: {title, reason, actionLabel, targetModule}).`,
    userPrompt: `Workspace status:\n${JSON.stringify(snapshot)}`,
    temperature: 0.25,
  });
}
