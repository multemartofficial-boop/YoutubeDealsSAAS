import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import tls from 'node:tls';
import type { NextFunction, Request, Response } from 'express';
import { db, uuid } from './db';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const SESSION_SECRET_PATH = path.join(DATA_DIR, '.session_secret');

let cachedSessionSecret = '';

export function getSessionSecret(): string {
  if (cachedSessionSecret) return cachedSessionSecret;
  const envSecret = (process.env.SESSION_SECRET || '').trim();
  if (envSecret.length >= 16) {
    cachedSessionSecret = envSecret;
    return cachedSessionSecret;
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(SESSION_SECRET_PATH)) {
    const stored = fs.readFileSync(SESSION_SECRET_PATH, 'utf8').trim();
    if (stored.length >= 32) {
      cachedSessionSecret = stored;
      return cachedSessionSecret;
    }
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SESSION_SECRET_PATH, generated, { mode: 0o600 });
  cachedSessionSecret = generated;
  return cachedSessionSecret;
}

export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
}

export class SlidingWindowRateLimiter {
  private hits = new Map<string, number[]>();

  constructor(private readonly windowMs: number, private readonly maxRequests: number) {}

  consume(key: string, now = Date.now()): { allowed: boolean; retryAfterSeconds: number; remaining: number } {
    const cutoff = now - this.windowMs;
    const existing = (this.hits.get(key) || []).filter((ts) => ts > cutoff);
    if (existing.length >= this.maxRequests) {
      const oldest = existing[0] || now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.hits.set(key, existing);
      return { allowed: false, retryAfterSeconds, remaining: 0 };
    }
    existing.push(now);
    this.hits.set(key, existing);
    // Occasional pruning to avoid unbounded memory growth
    if (this.hits.size > 5000) {
      for (const [k, stamps] of this.hits.entries()) {
        const fresh = stamps.filter((ts) => ts > cutoff);
        if (fresh.length === 0) this.hits.delete(k);
        else this.hits.set(k, fresh);
      }
    }
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, this.maxRequests - existing.length),
    };
  }
}

export function createRateLimitMiddleware(
  windowMs: number,
  maxRequests: number,
  scope: string
): (req: Request, res: Response, next: NextFunction) => void {
  const limiter = new SlidingWindowRateLimiter(windowMs, maxRequests);
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const result = limiter.consume(`${scope}:${ip}`);
    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
      res.status(429).json({
        error: `Too many requests. Please wait ${result.retryAfterSeconds}s and try again.`,
      });
      return;
    }
    next();
  };
}

export function hashAuthToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function createAuthToken(params: {
  userId: string;
  tokenType: 'email_verify' | 'password_reset';
  ttlMinutes: number;
}): string {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashAuthToken(rawToken);
  // Invalidate prior unused tokens of same type for this user
  db.prepare(
    "UPDATE auth_tokens SET used_at = datetime('now') WHERE user_id = ? AND token_type = ? AND used_at IS NULL"
  ).run(params.userId, params.tokenType);

  db.prepare(`
    INSERT INTO auth_tokens (id, user_id, token_hash, token_type, expires_at)
    VALUES (?, ?, ?, ?, datetime('now', '+' || ? || ' minutes'))
  `).run(uuid(), params.userId, tokenHash, params.tokenType, params.ttlMinutes);

  return rawToken;
}

export function consumeAuthToken(
  rawToken: string,
  tokenType: 'email_verify' | 'password_reset'
): { userId: string } | null {
  const cleaned = rawToken.trim();
  if (!cleaned) return null;
  const tokenHash = hashAuthToken(cleaned);
  const row = db
    .prepare(
      `SELECT id, user_id FROM auth_tokens
       WHERE token_hash = ? AND token_type = ? AND used_at IS NULL AND expires_at > datetime('now')
       LIMIT 1`
    )
    .get(tokenHash, tokenType) as { id: string; user_id: string } | undefined;

  if (!row) return null;

  db.prepare("UPDATE auth_tokens SET used_at = datetime('now') WHERE id = ?").run(row.id);
  return { userId: row.user_id };
}

export function isSmtpConfigured(): boolean {
  return Boolean(
    (process.env.SMTP_HOST || '').trim() &&
      (process.env.SMTP_USER || '').trim() &&
      (process.env.SMTP_PASS || '').trim()
  );
}

async function sendRawSmtpCommand(socket: net.Socket | tls.TLSSocket, expectedPrefix: string): Promise<string> {
  return new Promise((resolve, reject) => {
    let buffer = '';
    const onData = (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split(/\r?\n/).filter(Boolean);
      const last = lines[lines.length - 1] || '';
      if (/^\d{3}\s/.test(last)) {
        socket.off('data', onData);
        socket.off('error', onErr);
        if (!last.startsWith(expectedPrefix)) {
          reject(new Error(`SMTP unexpected response: ${last.slice(0, 120)}`));
        } else {
          resolve(buffer);
        }
      }
    };
    const onErr = (err: Error) => {
      socket.off('data', onData);
      reject(err);
    };
    socket.on('data', onData);
    socket.on('error', onErr);
  });
}

export async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  text: string;
}): Promise<{ sent: boolean; reason?: string }> {
  if (!isSmtpConfigured()) {
    return { sent: false, reason: 'SMTP email transport is not configured on this server.' };
  }

  const host = (process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  const from = (process.env.SMTP_FROM || user).trim();

  const useDirectTls = port === 465;

  const execMail = (socket: net.Socket | tls.TLSSocket) =>
    new Promise<void>(async (resolve, reject) => {
      socket.setTimeout(10000, () => reject(new Error('SMTP timeout')));
      try {
        await sendRawSmtpCommand(socket, '220');
        socket.write(`EHLO kordia.app\r\n`);
        await sendRawSmtpCommand(socket, '250');

        let activeSocket: net.Socket | tls.TLSSocket = socket;
        if (!useDirectTls) {
          socket.write(`STARTTLS\r\n`);
          await sendRawSmtpCommand(socket, '220');
          activeSocket = tls.connect({ socket, servername: host });
          activeSocket.write(`EHLO kordia.app\r\n`);
          await sendRawSmtpCommand(activeSocket, '250');
        }

        activeSocket.write(`AUTH LOGIN\r\n`);
        await sendRawSmtpCommand(activeSocket, '334');
        activeSocket.write(`${Buffer.from(user).toString('base64')}\r\n`);
        await sendRawSmtpCommand(activeSocket, '334');
        activeSocket.write(`${Buffer.from(pass).toString('base64')}\r\n`);
        await sendRawSmtpCommand(activeSocket, '235');

        activeSocket.write(`MAIL FROM:<${from}>\r\n`);
        await sendRawSmtpCommand(activeSocket, '250');
        activeSocket.write(`RCPT TO:<${params.to}>\r\n`);
        await sendRawSmtpCommand(activeSocket, '250');
        activeSocket.write(`DATA\r\n`);
        await sendRawSmtpCommand(activeSocket, '354');

        const safeBody = params.text.replace(/\r?\n\./g, '\r\n..');
        activeSocket.write(
          `From: ${from}\r\nTo: ${params.to}\r\nSubject: ${params.subject}\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n${safeBody}\r\n.\r\n`
        );
        await sendRawSmtpCommand(activeSocket, '250');
        activeSocket.write(`QUIT\r\n`);
        activeSocket.end();
        resolve();
      } catch (err) {
        socket.destroy();
        reject(err);
      }
    });

  try {
    const rawSocket = useDirectTls
      ? tls.connect({ host, port, servername: host })
      : net.connect({ host, port });
    await execMail(rawSocket);
    return { sent: true };
  } catch (err) {
    return { sent: false, reason: err instanceof Error ? err.message : 'SMTP delivery failed.' };
  }
}
