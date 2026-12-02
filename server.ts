import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import {
  db,
  initSchema,
  seedDefaults,
  hashPassword,
  verifyPassword,
  uuid,
  createDefaultAutomationsForWorkspace,
  writeAuditLog,
} from './server/db';
import {
  extractDealFromText,
  extractContractTerms,
  assessComplianceWithAI,
  generateBusinessInsights,
  generateProposalAssist,
  generateWorkflowRecommendations,
  isFreeLlmConfigured,
  getPublicAiConfig,
  updateAdminAiSettings,
  testFreeLlmConnection,
} from './server/freellmapi';
import {
  getSessionSecret,
  securityHeadersMiddleware,
  createRateLimitMiddleware,
  createAuthToken,
  consumeAuthToken,
  isSmtpConfigured,
  sendTransactionalEmail,
} from './server/security';
import {
  getUddoktaPayConfig,
  initiateUddoktaPayCheckout,
  verifyUddoktaPayInvoice,
  verifyWebhookSignatureHeader,
} from './server/uddoktapay';
import {
  computeInvoiceTotals,
  generateNextInvoiceNumber,
  evaluateDeterministicCompliance,
} from './src/utils/finance';

initSchema();
seedDefaults();

const app = express();
app.use(securityHeadersMiddleware);
app.use(express.json({ limit: '4mb' }));

const authLimiter = createRateLimitMiddleware(15 * 60 * 1000, 35, 'auth');
const adminAuthLimiter = createRateLimitMiddleware(15 * 60 * 1000, 15, 'admin_auth');
const aiLimiter = createRateLimitMiddleware(5 * 60 * 1000, 40, 'ai');

interface TokenPayload {
  sub: string;
  role: 'creator' | 'admin';
  workspaceId?: string;
  tv?: number;
  exp: number;
}

function signToken(payload: Omit<TokenPayload, 'exp'>, ttlSeconds = 60 * 60 * 24 * 7): string {
  const full: TokenPayload = { ...payload, exp: Math.floor(Date.now() / 1000) + ttlSeconds };
  const body = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token: string | undefined): TokenPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface AuthedRequest extends Request {
  userId?: string;
  workspaceId?: string;
  adminEmail?: string;
}

function requireCreator(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
  const payload = verifyToken(token);
  if (!payload || payload.role !== 'creator' || !payload.workspaceId) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const user = db.prepare('SELECT id, status, token_version FROM users WHERE id = ?').get(payload.sub) as
    | { id: string; status: string; token_version: number }
    | undefined;
  if (!user || user.status === 'suspended') {
    res.status(403).json({ error: 'Account is suspended or unavailable' });
    return;
  }
  if (payload.tv !== undefined && payload.tv !== user.token_version) {
    res.status(401).json({ error: 'Session has been signed out. Please sign in again.' });
    return;
  }
  const member = db
    .prepare('SELECT workspace_id FROM workspace_members WHERE workspace_id = ? AND user_id = ?')
    .get(payload.workspaceId, payload.sub) as { workspace_id: string } | undefined;
  if (!member) {
    res.status(403).json({ error: 'Unauthorized workspace access' });
    return;
  }
  req.userId = payload.sub;
  req.workspaceId = payload.workspaceId;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
  const payload = verifyToken(token);
  if (!payload || payload.role !== 'admin') {
    res.status(401).json({ error: 'Super Admin authentication required' });
    return;
  }
  req.adminEmail = payload.sub;
  next();
}

// Automation evaluation engine (generates deduplicated actionable notifications from real DB state)
function evaluateWorkspaceAutomations(workspaceId: string) {
  const rules = db
    .prepare('SELECT * FROM automations WHERE workspace_id = ? AND enabled = 1')
    .all(workspaceId) as { rule_type: string; days_before: number }[];
  const enabledMap = new Map(rules.map((r) => [r.rule_type, r.days_before]));
  const today = new Date();
  const insertNotif = db.prepare(`
    INSERT OR IGNORE INTO notifications
    (id, workspace_id, deal_id, dedupe_key, title, why_it_matters, next_action, link_module, severity)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  if (enabledMap.has('deadline_approaching')) {
    const windowDays = enabledMap.get('deadline_approaching') ?? 5;
    const deals = db
      .prepare(
        "SELECT id, title, deadline, stage FROM deals WHERE workspace_id = ? AND archived = 0 AND stage NOT IN ('Paid', 'Cancelled') AND deadline != ''"
      )
      .all(workspaceId) as { id: string; title: string; deadline: string; stage: string }[];
    for (const d of deals) {
      const diffDays = Math.ceil((new Date(d.deadline).getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays <= windowDays && diffDays >= -7) {
        insertNotif.run(
          uuid(),
          workspaceId,
          d.id,
          `deal_due_${d.id}_${d.deadline}`,
          diffDays < 0 ? `Overdue deal deadline: ${d.title}` : `Deadline in ${diffDays}d: ${d.title}`,
          'Missing campaign milestones can delay brand approval and payout.',
          'Review deliverables and submit content before the brand deadline.',
          'deliverables',
          diffDays <= 1 ? 'urgent' : 'warning'
        );
      }
    }
  }

  if (enabledMap.has('invoice_overdue')) {
    const invoices = db
      .prepare(
        "SELECT id, deal_id, invoice_number, brand_name, due_date, status FROM invoices WHERE workspace_id = ? AND status IN ('Sent', 'Awaiting Payment', 'Overdue') AND due_date != ''"
      )
      .all(workspaceId) as {
      id: string;
      deal_id: string | null;
      invoice_number: string;
      brand_name: string;
      due_date: string;
      status: string;
    }[];
    for (const inv of invoices) {
      const diffDays = Math.ceil((new Date(inv.due_date).getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays < 0 && inv.status !== 'Overdue') {
        db.prepare("UPDATE invoices SET status = 'Overdue' WHERE id = ? AND workspace_id = ?").run(
          inv.id,
          workspaceId
        );
      }
      if (diffDays <= 3) {
        insertNotif.run(
          uuid(),
          workspaceId,
          inv.deal_id,
          `inv_due_${inv.id}_${inv.due_date}`,
          diffDays < 0
            ? `Invoice ${inv.invoice_number} is overdue`
            : `Invoice ${inv.invoice_number} due soon (${inv.brand_name})`,
          'Timely follow-up keeps creator cashflow predictable.',
          'Follow up with the brand finance contact or record confirmed payment.',
          'invoices',
          diffDays < 0 ? 'urgent' : 'warning'
        );
      }
    }
  }

  if (enabledMap.has('usage_rights_expiring')) {
    const windowDays = enabledMap.get('usage_rights_expiring') ?? 14;
    const rights = db
      .prepare("SELECT id, deal_id, content_title, license_end FROM usage_rights WHERE workspace_id = ? AND license_end != ''")
      .all(workspaceId) as { id: string; deal_id: string | null; content_title: string; license_end: string }[];
    for (const r of rights) {
      const diffDays = Math.ceil((new Date(r.license_end).getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays <= windowDays && diffDays >= 0) {
        insertNotif.run(
          uuid(),
          workspaceId,
          r.deal_id,
          `license_exp_${r.id}_${r.license_end}`,
          `Usage license expiring in ${diffDays}d: ${r.content_title}`,
          'Brands wishing to continue running paid ads or whitelisting must renew licensing.',
          'Send a license renewal quote before expiration.',
          'compliance',
          'info'
        );
      }
    }
  }

  if (enabledMap.has('contract_awaiting_review')) {
    const contracts = db
      .prepare("SELECT id, deal_id, title FROM contracts WHERE workspace_id = ? AND review_status = 'pending_review'")
      .all(workspaceId) as { id: string; deal_id: string | null; title: string }[];
    for (const c of contracts) {
      insertNotif.run(
        uuid(),
        workspaceId,
        c.deal_id,
        `contract_review_${c.id}`,
        `Contract awaiting review: ${c.title}`,
        'Extracted terms should be verified manually before confirming obligations.',
        'Open Contracts and approve or adjust extracted obligations.',
        'contracts',
        'info'
      );
    }
  }
}

// ---------- PUBLIC ENDPOINTS ----------
app.get('/api/public/bootstrap', (_req, res) => {
  const sysRow = db.prepare("SELECT value_json FROM admin_settings WHERE key = 'system_config'").get() as
    | { value_json: string }
    | undefined;
  const systemConfig = sysRow ? JSON.parse(sysRow.value_json) : {};
  const plans = db
    .prepare('SELECT * FROM subscription_plans WHERE is_active = 1 ORDER BY sort_order ASC')
    .all()
    .map((p: any) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      targetAudience: p.target_audience,
      description: p.description,
      priceBdt: p.price_bdt,
      priceUsd: p.price_usd,
      billingInterval: p.billing_interval,
      trialDays: p.trial_days,
      features: JSON.parse(p.features_json),
      usageLimits: JSON.parse(p.usage_limits_json),
      promoBadge: p.promo_badge,
      isActive: Boolean(p.is_active),
    }));

  const legalDocs = db
    .prepare('SELECT id, slug, title, version, effective_date, content, requires_consent FROM legal_documents ORDER BY title ASC')
    .all()
    .map((d: any) => ({
      id: d.id,
      slug: d.slug,
      title: d.title,
      version: d.version,
      effectiveDate: d.effective_date,
      content: d.content,
      requiresConsent: Boolean(d.requires_consent),
    }));

  const integrationsStatus = {
    supabaseConfigured: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY),
    aiConfigured: isFreeLlmConfigured(),
    aiProvider: 'FreeLLMAPI',
    smtpConfigured: isSmtpConfigured(),
    uddoktaPayConfigured: getUddoktaPayConfig().configured,
    uddoktaPayMode: getUddoktaPayConfig().mode,
  };

  res.json({ systemConfig, plans, legalDocs, integrationsStatus });
});

// ---------- AUTH ENDPOINTS ----------
app.post('/api/auth/register', authLimiter, async (req, res) => {
  const { email, password, fullName, acceptedLegalSlugs } = req.body as {
    email?: string;
    password?: string;
    fullName?: string;
    acceptedLegalSlugs?: string[];
  };

  const sysRow = db.prepare("SELECT value_json FROM admin_settings WHERE key = 'system_config'").get() as
    | { value_json: string }
    | undefined;
  const sysCfg = sysRow ? JSON.parse(sysRow.value_json) : {};
  if (sysCfg.registrationOpen === false) {
    res.status(403).json({ error: 'New registrations are currently paused by the administrator.' });
    return;
  }

  const normalizedEmail = (email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || !password || password.length < 8) {
    res.status(400).json({ error: 'Valid email and password (minimum 8 characters) are required.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const userId = uuid();
  const wsId = uuid();
  const starterPlan = db.prepare("SELECT id, trial_days FROM subscription_plans WHERE code = 'starter'").get() as
    | { id: string; trial_days: number }
    | undefined;
  const smtpReady = isSmtpConfigured();

  db.prepare(`
    INSERT INTO users (id, email, password_hash, full_name, business_name, email_verified, token_version)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `).run(
    userId,
    normalizedEmail,
    hashPassword(password),
    (fullName || '').trim(),
    (fullName || 'Creator Studio').trim(),
    smtpReady ? 0 : 1
  );

  db.prepare(`
    INSERT INTO workspaces (id, owner_id, name, default_currency)
    VALUES (?, ?, ?, 'BDT')
  `).run(wsId, userId, `${(fullName || 'Creator').trim()} Workspace`);

  db.prepare('INSERT INTO workspace_members (id, workspace_id, user_id, role) VALUES (?, ?, ?, ?)').run(
    uuid(),
    wsId,
    userId,
    'owner'
  );

  if (starterPlan) {
    db.prepare(`
      INSERT INTO subscriptions (id, workspace_id, plan_id, status, trial_ends_at)
      VALUES (?, ?, ?, 'trialing', datetime('now', '+' || ? || ' days'))
    `).run(uuid(), wsId, starterPlan.id, starterPlan.trial_days || 14);
  }

  createDefaultAutomationsForWorkspace(wsId);

  const slugs = Array.isArray(acceptedLegalSlugs) && acceptedLegalSlugs.length > 0
    ? acceptedLegalSlugs
    : ['terms-of-service', 'privacy-policy', 'compliance-disclaimer'];
  const consentStmt = db.prepare(
    'INSERT INTO legal_consents (id, user_id, document_slug, document_version, consent_type) VALUES (?, ?, ?, ?, ?)'
  );
  for (const slug of slugs) {
    const doc = db.prepare('SELECT version FROM legal_documents WHERE slug = ?').get(slug) as
      | { version: string }
      | undefined;
    consentStmt.run(uuid(), userId, slug, doc?.version || '1.0', 'registration');
  }

  if (smtpReady) {
    const rawVerifyToken = createAuthToken({ userId, tokenType: 'email_verify', ttlMinutes: 60 * 24 });
    const origin =
      process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
        ? process.env.APP_URL
        : `${req.protocol}://${req.get('host')}`;
    await sendTransactionalEmail({
      to: normalizedEmail,
      subject: 'Verify your Kordia creator account',
      text: `Welcome to Kordia! Verify your email address by visiting:\n${origin}/?verify_token=${encodeURIComponent(rawVerifyToken)}\n\nThis link expires in 24 hours.`,
    });
  }

  writeAuditLog({
    actorId: userId,
    actorType: 'creator',
    workspaceId: wsId,
    action: 'user_registered',
    targetType: 'user',
    targetId: userId,
    details: { email: normalizedEmail },
  });

  const token = signToken({ sub: userId, role: 'creator', workspaceId: wsId, tv: 1 });
  res.status(201).json({ token, workspaceId: wsId });
});

app.post('/api/auth/login', authLimiter, (req, res) => {
  const { email, password } = req.body as { email?: string; password?: string };
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }
  const normalizedEmail = email.trim().toLowerCase();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail) as any;
  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (user.status === 'suspended') {
    res.status(403).json({ error: 'This account has been suspended. Please contact support.' });
    return;
  }
  const membership = db
    .prepare('SELECT workspace_id FROM workspace_members WHERE user_id = ? LIMIT 1')
    .get(user.id) as { workspace_id: string } | undefined;
  if (!membership) {
    res.status(403).json({ error: 'No workspace assigned to this account.' });
    return;
  }
  const token = signToken({
    sub: user.id,
    role: 'creator',
    workspaceId: membership.workspace_id,
    tv: Number(user.token_version || 1),
  });
  res.json({ token, workspaceId: membership.workspace_id });
});

app.post('/api/auth/logout', requireCreator, (req: AuthedRequest, res) => {
  db.prepare('UPDATE users SET token_version = token_version + 1 WHERE id = ?').run(req.userId!);
  res.json({ ok: true });
});

app.post('/api/auth/verify-email', authLimiter, (req, res) => {
  const { token } = req.body as { token?: string };
  if (!token) {
    res.status(400).json({ error: 'Verification token is required.' });
    return;
  }
  const verified = consumeAuthToken(token, 'email_verify');
  if (!verified) {
    res.status(400).json({ error: 'This verification link is invalid or has expired.' });
    return;
  }
  db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').run(verified.userId);
  res.json({ ok: true, message: 'Email address verified successfully.' });
});

app.post('/api/auth/resend-verification', authLimiter, requireCreator, async (req: AuthedRequest, res) => {
  if (!isSmtpConfigured()) {
    res.status(503).json({
      error: 'Email delivery (SMTP) is not configured on this server. Configure SMTP_* environment variables to send verification emails.',
    });
    return;
  }
  const user = db.prepare('SELECT email, email_verified FROM users WHERE id = ?').get(req.userId!) as
    | { email: string; email_verified: number }
    | undefined;
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (user.email_verified) {
    res.json({ ok: true, message: 'Email is already verified.' });
    return;
  }
  const rawToken = createAuthToken({ userId: req.userId!, tokenType: 'email_verify', ttlMinutes: 60 * 24 });
  const origin =
    process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL
      : `${req.protocol}://${req.get('host')}`;
  const sent = await sendTransactionalEmail({
    to: user.email,
    subject: 'Verify your Kordia creator account',
    text: `Verify your Kordia email address:\n${origin}/?verify_token=${encodeURIComponent(rawToken)}\n\nExpires in 24 hours.`,
  });
  if (!sent.sent) {
    res.status(502).json({ error: sent.reason || 'Unable to send verification email.' });
    return;
  }
  res.json({ ok: true, message: 'Verification email sent.' });
});

app.post('/api/auth/forgot-password', authLimiter, async (req, res) => {
  const { email } = req.body as { email?: string };
  if (!email) {
    res.status(400).json({ error: 'Please provide your email address.' });
    return;
  }
  if (!isSmtpConfigured()) {
    res.status(503).json({
      error:
        'Password reset emails require SMTP email configuration on the server. Contact your administrator or sign in with your current password.',
    });
    return;
  }
  const normalizedEmail = email.trim().toLowerCase();
  const user = db.prepare('SELECT id, email, status FROM users WHERE email = ?').get(normalizedEmail) as
    | { id: string; email: string; status: string }
    | undefined;
  if (user && user.status !== 'suspended') {
    const rawResetToken = createAuthToken({ userId: user.id, tokenType: 'password_reset', ttlMinutes: 30 });
    const origin =
      process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
        ? process.env.APP_URL
        : `${req.protocol}://${req.get('host')}`;
    await sendTransactionalEmail({
      to: user.email,
      subject: 'Kordia password reset request',
      text: `Reset your Kordia password using this single-use link (expires in 30 minutes):\n${origin}/?reset_token=${encodeURIComponent(rawResetToken)}\n\nIf you did not request this, you can safely ignore this email.`,
    });
  }
  res.json({
    ok: true,
    message: 'If an account matches that email, a single-use password reset link has been sent.',
  });
});

app.post('/api/auth/reset-password', authLimiter, (req, res) => {
  const { token, newPassword } = req.body as { token?: string; newPassword?: string };
  if (!token || !newPassword || newPassword.length < 8) {
    res.status(400).json({ error: 'Valid reset token and new password (minimum 8 characters) are required.' });
    return;
  }
  const consumed = consumeAuthToken(token, 'password_reset');
  if (!consumed) {
    res.status(400).json({ error: 'This password reset link is invalid or has expired.' });
    return;
  }
  db.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?').run(
    hashPassword(newPassword),
    consumed.userId
  );
  writeAuditLog({
    actorId: consumed.userId,
    actorType: 'creator',
    action: 'password_reset_completed',
    targetType: 'user',
    targetId: consumed.userId,
  });
  res.json({ ok: true, message: 'Password updated. Sign in with your new password.' });
});

app.patch('/api/auth/password', requireCreator, (req: AuthedRequest, res) => {
  const { currentPassword, newPassword } = req.body as { currentPassword?: string; newPassword?: string };
  if (!currentPassword || !newPassword || newPassword.length < 8) {
    res.status(400).json({ error: 'Current password and new password (minimum 8 characters) are required.' });
    return;
  }
  const user = db.prepare('SELECT id, password_hash, token_version FROM users WHERE id = ?').get(req.userId!) as
    | { id: string; password_hash: string; token_version: number }
    | undefined;
  if (!user || !verifyPassword(currentPassword, user.password_hash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }
  const nextVersion = Number(user.token_version || 1) + 1;
  db.prepare('UPDATE users SET password_hash = ?, token_version = ? WHERE id = ?').run(
    hashPassword(newPassword),
    nextVersion,
    req.userId!
  );
  writeAuditLog({
    actorId: req.userId!,
    actorType: 'creator',
    workspaceId: req.workspaceId!,
    action: 'password_changed',
    targetType: 'user',
    targetId: req.userId!,
  });
  const token = signToken({
    sub: req.userId!,
    role: 'creator',
    workspaceId: req.workspaceId!,
    tv: nextVersion,
  });
  res.json({ ok: true, token, message: 'Password updated and other sessions invalidated.' });
});

app.get('/api/auth/me', requireCreator, (req: AuthedRequest, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId!) as any;
  const workspace = db.prepare('SELECT * FROM workspaces WHERE id = ?').get(req.workspaceId!) as any;
  const sub = db
    .prepare(
      `SELECT s.*, p.code as plan_code, p.name as plan_name FROM subscriptions s
       JOIN subscription_plans p ON p.id = s.plan_id
       WHERE s.workspace_id = ? ORDER BY s.created_at DESC LIMIT 1`
    )
    .get(req.workspaceId!) as any;

  res.json({
    user: {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      businessName: user.business_name,
      country: user.country,
      timezone: user.timezone,
      preferredLanguage: user.preferred_language,
      creatorType: user.creator_type,
      platforms: JSON.parse(user.platforms_json || '[]'),
      audienceSize: user.audience_size,
      businessGoals: JSON.parse(user.business_goals_json || '[]'),
      currencyPreference: user.currency_preference,
      onboardingCompleted: Boolean(user.onboarding_completed),
      emailVerified: Boolean(user.email_verified),
      status: user.status,
      createdAt: user.created_at,
    },
    workspace: {
      id: workspace.id,
      ownerId: workspace.owner_id,
      name: workspace.name,
      defaultCurrency: workspace.default_currency,
      businessAddress: workspace.business_address,
      taxId: workspace.tax_id,
      paymentInstructions: workspace.payment_instructions,
    },
    subscription: sub
      ? {
          id: sub.id,
          workspaceId: sub.workspace_id,
          planId: sub.plan_id,
          planCode: sub.plan_code,
          planName: sub.plan_name,
          status: sub.status,
          trialEndsAt: sub.trial_ends_at,
          currentPeriodEnd: sub.current_period_end,
        }
      : null,
  });
});

app.post('/api/onboarding', requireCreator, (req: AuthedRequest, res) => {
  const {
    fullName,
    businessName,
    country,
    timezone,
    preferredLanguage,
    creatorType,
    platforms,
    audienceSize,
    businessGoals,
    currencyPreference,
  } = req.body;

  db.prepare(`
    UPDATE users SET
      full_name = ?, business_name = ?, country = ?, timezone = ?, preferred_language = ?,
      creator_type = ?, platforms_json = ?, audience_size = ?, business_goals_json = ?,
      currency_preference = ?, onboarding_completed = 1
    WHERE id = ?
  `).run(
    fullName || '',
    businessName || '',
    country || 'Bangladesh',
    timezone || 'Asia/Dhaka',
    preferredLanguage === 'bn' ? 'bn' : 'en',
    creatorType || 'YouTuber',
    JSON.stringify(platforms || []),
    audienceSize || '',
    JSON.stringify(businessGoals || []),
    currencyPreference || 'BDT',
    req.userId!
  );

  db.prepare('UPDATE workspaces SET name = ?, default_currency = ? WHERE id = ?').run(
    businessName || `${fullName || 'Creator'} Workspace`,
    currencyPreference || 'BDT',
    req.workspaceId!
  );

  res.json({ ok: true });
});

app.patch('/api/settings', requireCreator, (req: AuthedRequest, res) => {
  const {
    fullName,
    businessName,
    preferredLanguage,
    currencyPreference,
    country,
    timezone,
    businessAddress,
    taxId,
    paymentInstructions,
  } = req.body;

  db.prepare(`
    UPDATE users SET
      full_name = COALESCE(?, full_name),
      business_name = COALESCE(?, business_name),
      preferred_language = COALESCE(?, preferred_language),
      currency_preference = COALESCE(?, currency_preference),
      country = COALESCE(?, country),
      timezone = COALESCE(?, timezone)
    WHERE id = ?
  `).run(
    fullName ?? null,
    businessName ?? null,
    preferredLanguage ?? null,
    currencyPreference ?? null,
    country ?? null,
    timezone ?? null,
    req.userId!
  );

  db.prepare(`
    UPDATE workspaces SET
      name = COALESCE(?, name),
      default_currency = COALESCE(?, default_currency),
      business_address = COALESCE(?, business_address),
      tax_id = COALESCE(?, tax_id),
      payment_instructions = COALESCE(?, payment_instructions)
    WHERE id = ?
  `).run(
    businessName ?? null,
    currencyPreference ?? null,
    businessAddress ?? null,
    taxId ?? null,
    paymentInstructions ?? null,
    req.workspaceId!
  );

  res.json({ ok: true });
});

// ---------- WORKSPACE AGGREGATE & SEARCH ----------
app.get('/api/workspace/state', requireCreator, (req: AuthedRequest, res) => {
  const wsId = req.workspaceId!;
  evaluateWorkspaceAutomations(wsId);

  const brandsRaw = db.prepare('SELECT * FROM brands WHERE workspace_id = ? ORDER BY created_at DESC').all(wsId) as any[];
  const contactsRaw = db.prepare('SELECT * FROM brand_contacts WHERE workspace_id = ?').all(wsId) as any[];
  const brands = brandsRaw.map((b) => ({
    id: b.id,
    workspaceId: b.workspace_id,
    name: b.name,
    website: b.website,
    industry: b.industry,
    notes: b.notes,
    contactHistory: JSON.parse(b.contact_history_json || '[]'),
    contacts: contactsRaw
      .filter((c) => c.brand_id === b.id)
      .map((c) => ({
        id: c.id,
        brandId: c.brand_id,
        name: c.name,
        role: c.role,
        email: c.email,
        phone: c.phone,
        isPrimary: Boolean(c.is_primary),
      })),
    createdAt: b.created_at,
  }));

  const brandNameMap = new Map(brands.map((b) => [b.id, b.name]));

  const deals = (
    db.prepare('SELECT * FROM deals WHERE workspace_id = ? ORDER BY updated_at DESC').all(wsId) as any[]
  ).map((d) => ({
    id: d.id,
    workspaceId: d.workspace_id,
    brandId: d.brand_id,
    brandName: d.brand_id ? brandNameMap.get(d.brand_id) || 'Brand' : 'Unassigned Brand',
    title: d.title,
    campaignName: d.campaign_name,
    platform: d.platform,
    stage: d.stage,
    compensation: d.compensation,
    currency: d.currency,
    deadline: d.deadline,
    paymentTerms: d.payment_terms,
    exclusivityTerms: d.exclusivity_terms,
    usageRightsSummary: d.usage_rights_summary,
    disclosureRequirements: d.disclosure_requirements,
    revisionLimit: d.revision_limit,
    notes: d.notes,
    source: d.source,
    archived: Boolean(d.archived),
    createdAt: d.created_at,
    updatedAt: d.updated_at,
  }));

  const dealActivities = (
    db.prepare('SELECT * FROM deal_activities WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 100').all(wsId) as any[]
  ).map((a) => ({
    id: a.id,
    dealId: a.deal_id,
    actionType: a.action_type,
    summary: a.summary,
    createdAt: a.created_at,
  }));

  const obligationsRaw = db.prepare('SELECT * FROM contract_obligations WHERE workspace_id = ?').all(wsId) as any[];
  const contracts = (
    db.prepare('SELECT * FROM contracts WHERE workspace_id = ? ORDER BY created_at DESC').all(wsId) as any[]
  ).map((c) => ({
    id: c.id,
    workspaceId: c.workspace_id,
    dealId: c.deal_id,
    title: c.title,
    fileName: c.file_name,
    rawText: c.raw_text,
    extractedTerms: JSON.parse(c.extracted_terms_json || '{}'),
    uncertainFields: JSON.parse(c.uncertain_fields_json || '[]'),
    reviewStatus: c.review_status,
    approvedAt: c.approved_at,
    obligations: obligationsRaw
      .filter((o) => o.contract_id === c.id)
      .map((o) => ({
        id: o.id,
        contractId: o.contract_id,
        dealId: o.deal_id,
        category: o.category,
        description: o.description,
        dueDate: o.due_date,
        isUncertain: Boolean(o.is_uncertain),
        status: o.status,
      })),
    createdAt: c.created_at,
  }));

  const deliverables = (
    db.prepare('SELECT * FROM deliverables WHERE workspace_id = ? ORDER BY due_date ASC').all(wsId) as any[]
  ).map((dl) => ({
    id: dl.id,
    workspaceId: dl.workspace_id,
    dealId: dl.deal_id,
    title: dl.title,
    deliverableType: dl.deliverable_type,
    platform: dl.platform,
    dueDate: dl.due_date,
    contentUrl: dl.content_url,
    submissionStatus: dl.submission_status,
    approvalStatus: dl.approval_status,
    revisionNotes: dl.revision_notes,
    createdAt: dl.created_at,
  }));

  const revisions = (
    db.prepare('SELECT * FROM revisions WHERE workspace_id = ? ORDER BY created_at DESC').all(wsId) as any[]
  ).map((r) => ({
    id: r.id,
    workspaceId: r.workspace_id,
    deliverableId: r.deliverable_id,
    dealId: r.deal_id,
    roundNumber: r.round_number,
    feedback: r.feedback,
    referenceUrl: r.reference_url,
    status: r.status,
    createdAt: r.created_at,
    completedAt: r.completed_at,
  }));

  const invoiceItemsRaw = db.prepare('SELECT * FROM invoice_items WHERE workspace_id = ?').all(wsId) as any[];
  const invoices = (
    db.prepare('SELECT * FROM invoices WHERE workspace_id = ? ORDER BY created_at DESC').all(wsId) as any[]
  ).map((inv) => ({
    id: inv.id,
    workspaceId: inv.workspace_id,
    dealId: inv.deal_id,
    brandId: inv.brand_id,
    invoiceNumber: inv.invoice_number,
    creatorBusinessName: inv.creator_business_name,
    creatorEmail: inv.creator_email,
    brandName: inv.brand_name,
    brandEmail: inv.brand_email,
    currency: inv.currency,
    subtotal: inv.subtotal,
    taxLabel: inv.tax_label,
    taxRate: inv.tax_rate,
    taxAmount: inv.tax_amount,
    totalAmount: inv.total_amount,
    dueDate: inv.due_date,
    paymentTerms: inv.payment_terms,
    notes: inv.notes,
    status: inv.status,
    items: invoiceItemsRaw
      .filter((it) => it.invoice_id === inv.id)
      .map((it) => ({
        id: it.id,
        description: it.description,
        quantity: it.quantity,
        unitPrice: it.unit_price,
        lineTotal: it.line_total,
      })),
    paidAt: inv.paid_at,
    createdAt: inv.created_at,
  }));

  const payments = (
    db.prepare('SELECT * FROM payments WHERE workspace_id = ? ORDER BY received_date DESC').all(wsId) as any[]
  ).map((p) => ({
    id: p.id,
    workspaceId: p.workspace_id,
    invoiceId: p.invoice_id,
    dealId: p.deal_id,
    amount: p.amount,
    currency: p.currency,
    paymentMethod: p.payment_method,
    transactionReference: p.transaction_reference,
    receivedDate: p.received_date,
    notes: p.notes,
    createdAt: p.created_at,
  }));

  const expenses = (
    db.prepare('SELECT * FROM expenses WHERE workspace_id = ? ORDER BY expense_date DESC').all(wsId) as any[]
  ).map((e) => ({
    id: e.id,
    workspaceId: e.workspace_id,
    dealId: e.deal_id,
    category: e.category,
    description: e.description,
    amount: e.amount,
    currency: e.currency,
    expenseDate: e.expense_date,
    source: e.source,
    createdAt: e.created_at,
  }));

  const rateCards = (db.prepare('SELECT * FROM rate_cards WHERE workspace_id = ?').all(wsId) as any[]).map((rc) => ({
    id: rc.id,
    workspaceId: rc.workspace_id,
    title: rc.title,
    platform: rc.platform,
    deliverableType: rc.deliverable_type,
    baseRate: rc.base_rate,
    currency: rc.currency,
    turnaroundDays: rc.turnaround_days,
    notes: rc.notes,
    isBundle: Boolean(rc.is_bundle),
  }));

  const complianceRules = (
    db.prepare('SELECT * FROM compliance_rules WHERE is_active = 1 ORDER BY region ASC').all() as any[]
  ).map((r) => ({
    id: r.id,
    region: r.region,
    title: r.title,
    category: r.category,
    description: r.description,
    requiredDisclosures: r.required_disclosures,
    applicability: r.applicability,
    sourceUrl: r.source_url,
    effectiveDate: r.effective_date,
    reviewDate: r.review_date,
    version: r.version,
    isActive: Boolean(r.is_active),
  }));

  const brandGuidelines = (
    db.prepare('SELECT * FROM brand_guidelines WHERE workspace_id = ? ORDER BY created_at DESC').all(wsId) as any[]
  ).map((g) => ({
    id: g.id,
    workspaceId: g.workspace_id,
    brandId: g.brand_id,
    title: g.title,
    rawText: g.raw_text,
    prohibitedWords: JSON.parse(g.prohibited_words_json || '[]'),
    requiredPhrases: JSON.parse(g.required_phrases_json || '[]'),
    mandatoryDisclosures: JSON.parse(g.mandatory_disclosures_json || '[]'),
    visualRequirements: g.visual_requirements,
    contentRestrictions: g.content_restrictions,
    createdAt: g.created_at,
  }));

  const complianceChecks = (
    db.prepare('SELECT * FROM compliance_checks WHERE workspace_id = ? ORDER BY created_at DESC').all(wsId) as any[]
  ).map((c) => ({
    id: c.id,
    workspaceId: c.workspace_id,
    dealId: c.deal_id,
    guidelineId: c.guideline_id,
    contentType: c.content_type,
    platform: c.platform,
    region: c.region,
    submittedText: c.submitted_text,
    aiDisclosureClassification: c.ai_disclosure_classification,
    findings: JSON.parse(c.findings_json || '[]'),
    reviewLabel: c.review_label,
    decisionNotes: c.decision_notes,
    reviewedAt: c.reviewed_at,
    createdAt: c.created_at,
  }));

  const usageRights = (db.prepare('SELECT * FROM usage_rights WHERE workspace_id = ?').all(wsId) as any[]).map((u) => ({
    id: u.id,
    workspaceId: u.workspace_id,
    dealId: u.deal_id,
    contentTitle: u.content_title,
    ownership: u.ownership,
    licenseStart: u.license_start,
    licenseEnd: u.license_end,
    territory: u.territory,
    platform: u.platform,
    organicRights: Boolean(u.organic_rights),
    paidAdRights: Boolean(u.paid_ad_rights),
    exclusivity: u.exclusivity,
    whitelistingPermitted: Boolean(u.whitelisting_permitted),
    renewalTerms: u.renewal_terms,
  }));

  const automations = (db.prepare('SELECT * FROM automations WHERE workspace_id = ?').all(wsId) as any[]).map((a) => ({
    id: a.id,
    workspaceId: a.workspace_id,
    ruleType: a.rule_type,
    label: a.label,
    enabled: Boolean(a.enabled),
    daysBefore: a.days_before,
    inAppEnabled: Boolean(a.in_app_enabled),
    emailEnabled: Boolean(a.email_enabled),
  }));

  const notifications = (
    db.prepare('SELECT * FROM notifications WHERE workspace_id = ? ORDER BY created_at DESC LIMIT 50').all(wsId) as any[]
  ).map((n) => ({
    id: n.id,
    workspaceId: n.workspace_id,
    dealId: n.deal_id,
    title: n.title,
    whyItMatters: n.why_it_matters,
    nextAction: n.next_action,
    linkModule: n.link_module,
    severity: n.severity,
    isRead: Boolean(n.is_read),
    createdAt: n.created_at,
  }));

  const documents = (
    db.prepare('SELECT * FROM uploaded_documents WHERE workspace_id = ? ORDER BY created_at DESC').all(wsId) as any[]
  ).map((doc) => ({
    id: doc.id,
    workspaceId: doc.workspace_id,
    dealId: doc.deal_id,
    brandId: doc.brand_id,
    fileName: doc.file_name,
    fileType: doc.file_type,
    fileSize: doc.file_size,
    category: doc.category,
    contentPreview: doc.content_preview,
    createdAt: doc.created_at,
  }));

  const transactions = (
    db.prepare('SELECT * FROM payment_transactions WHERE workspace_id = ? ORDER BY created_at DESC').all(wsId) as any[]
  ).map((tx) => ({
    id: tx.id,
    workspaceId: tx.workspace_id,
    subscriptionId: tx.subscription_id,
    planId: tx.plan_id,
    provider: tx.provider,
    referenceId: tx.reference_id,
    gatewayInvoiceId: tx.gateway_invoice_id,
    amount: tx.amount,
    currency: tx.currency,
    paymentMethod: tx.payment_method,
    status: tx.status,
    gatewayResponse: JSON.parse(tx.gateway_response_json || '{}'),
    verifiedAt: tx.verified_at,
    createdAt: tx.created_at,
  }));

  const tickets = (
    db.prepare('SELECT * FROM support_tickets WHERE workspace_id = ? ORDER BY created_at DESC').all(wsId) as any[]
  ).map((t) => ({
    id: t.id,
    workspaceId: t.workspace_id,
    subject: t.subject,
    message: t.message,
    status: t.status,
    adminReply: t.admin_reply,
    createdAt: t.created_at,
  }));

  res.json({
    brands,
    deals,
    dealActivities,
    contracts,
    deliverables,
    revisions,
    invoices,
    payments,
    expenses,
    rateCards,
    complianceRules,
    brandGuidelines,
    complianceChecks,
    usageRights,
    automations,
    notifications,
    documents,
    transactions,
    tickets,
  });
});

// Global Search across Brands, Deals, Contracts, Invoices, Deliverables, Documents
app.get('/api/search', requireCreator, (req: AuthedRequest, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) {
    res.json({ brands: [], deals: [], contracts: [], invoices: [], deliverables: [], documents: [] });
    return;
  }
  const like = `%${q}%`;
  const wsId = req.workspaceId!;
  res.json({
    brands: db
      .prepare('SELECT id, name, industry FROM brands WHERE workspace_id = ? AND (name LIKE ? OR industry LIKE ?) LIMIT 5')
      .all(wsId, like, like),
    deals: db
      .prepare('SELECT id, title, campaign_name, stage FROM deals WHERE workspace_id = ? AND (title LIKE ? OR campaign_name LIKE ?) LIMIT 5')
      .all(wsId, like, like),
    contracts: db
      .prepare('SELECT id, title, deal_id, review_status FROM contracts WHERE workspace_id = ? AND title LIKE ? LIMIT 5')
      .all(wsId, like),
    invoices: db
      .prepare('SELECT id, invoice_number, brand_name, status FROM invoices WHERE workspace_id = ? AND (invoice_number LIKE ? OR brand_name LIKE ?) LIMIT 5')
      .all(wsId, like, like),
    deliverables: db
      .prepare('SELECT id, title, deal_id, platform FROM deliverables WHERE workspace_id = ? AND title LIKE ? LIMIT 5')
      .all(wsId, like),
    documents: db
      .prepare('SELECT id, file_name, category FROM uploaded_documents WHERE workspace_id = ? AND file_name LIKE ? LIMIT 5')
      .all(wsId, like),
  });
});

// ---------- BRANDS ----------
app.post('/api/brands', requireCreator, (req: AuthedRequest, res) => {
  const { name, website, industry, notes, contactName, contactRole, contactEmail, contactPhone } = req.body;
  if (!name || !String(name).trim()) {
    res.status(400).json({ error: 'Brand name is required.' });
    return;
  }
  const brandId = uuid();
  db.prepare(
    'INSERT INTO brands (id, workspace_id, name, website, industry, notes, contact_history_json) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(
    brandId,
    req.workspaceId!,
    String(name).trim(),
    website || '',
    industry || '',
    notes || '',
    JSON.stringify([{ date: new Date().toISOString().slice(0, 10), summary: 'Brand profile created.' }])
  );

  if (contactName || contactEmail) {
    db.prepare(
      'INSERT INTO brand_contacts (id, workspace_id, brand_id, name, role, email, phone, is_primary) VALUES (?, ?, ?, ?, ?, ?, ?, 1)'
    ).run(
      uuid(),
      req.workspaceId!,
      brandId,
      contactName || 'Primary Contact',
      contactRole || '',
      contactEmail || '',
      contactPhone || ''
    );
  }
  res.status(201).json({ id: brandId });
});

app.post('/api/brands/:id/contacts', requireCreator, (req: AuthedRequest, res) => {
  const brand = db
    .prepare('SELECT id FROM brands WHERE id = ? AND workspace_id = ?')
    .get(req.params.id, req.workspaceId!);
  if (!brand) {
    res.status(404).json({ error: 'Brand not found.' });
    return;
  }
  const { name, role, email, phone } = req.body;
  if (!name) {
    res.status(400).json({ error: 'Contact name is required.' });
    return;
  }
  const id = uuid();
  db.prepare(
    'INSERT INTO brand_contacts (id, workspace_id, brand_id, name, role, email, phone, is_primary) VALUES (?, ?, ?, ?, ?, ?, ?, 0)'
  ).run(id, req.workspaceId!, req.params.id, name, role || '', email || '', phone || '');
  res.status(201).json({ id });
});

app.post('/api/brands/:id/history', requireCreator, (req: AuthedRequest, res) => {
  const brand = db
    .prepare('SELECT id, contact_history_json FROM brands WHERE id = ? AND workspace_id = ?')
    .get(req.params.id, req.workspaceId!) as { id: string; contact_history_json: string } | undefined;
  if (!brand) {
    res.status(404).json({ error: 'Brand not found.' });
    return;
  }
  const { summary } = req.body;
  if (!summary) {
    res.status(400).json({ error: 'Contact note summary is required.' });
    return;
  }
  const history = JSON.parse(brand.contact_history_json || '[]');
  history.unshift({ date: new Date().toISOString().slice(0, 10), summary });
  db.prepare('UPDATE brands SET contact_history_json = ? WHERE id = ? AND workspace_id = ?').run(
    JSON.stringify(history),
    req.params.id,
    req.workspaceId!
  );
  res.json({ ok: true });
});

app.delete('/api/brands/:id', requireCreator, (req: AuthedRequest, res) => {
  const info = db
    .prepare('DELETE FROM brands WHERE id = ? AND workspace_id = ?')
    .run(req.params.id, req.workspaceId!);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Brand not found.' });
    return;
  }
  res.json({ ok: true });
});

// ---------- DEALS ----------
app.post('/api/deals', requireCreator, (req: AuthedRequest, res) => {
  const {
    brandId,
    title,
    campaignName,
    platform,
    stage,
    compensation,
    currency,
    deadline,
    paymentTerms,
    exclusivityTerms,
    usageRightsSummary,
    disclosureRequirements,
    revisionLimit,
    notes,
    source,
    initialDeliverables,
    contractText,
  } = req.body;

  if (!title || !String(title).trim()) {
    res.status(400).json({ error: 'Deal title is required.' });
    return;
  }

  // Prevent accidental duplicate submission (same title + brand within 60 seconds)
  const dup = db
    .prepare(
      "SELECT id FROM deals WHERE workspace_id = ? AND lower(title) = lower(?) AND archived = 0 AND created_at > datetime('now', '-1 minute')"
    )
    .get(req.workspaceId!, String(title).trim());
  if (dup) {
    res.status(409).json({ error: 'A deal with this title was just created. Avoiding duplicate submission.' });
    return;
  }

  const dealId = uuid();
  db.prepare(`
    INSERT INTO deals
    (id, workspace_id, brand_id, title, campaign_name, platform, stage, compensation, currency, deadline, payment_terms, exclusivity_terms, usage_rights_summary, disclosure_requirements, revision_limit, notes, source)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    dealId,
    req.workspaceId!,
    brandId || null,
    String(title).trim(),
    campaignName || '',
    platform || 'YouTube',
    stage || 'Lead',
    Number(compensation) || 0,
    currency || 'BDT',
    deadline || '',
    paymentTerms || 'Net 15',
    exclusivityTerms || '',
    usageRightsSummary || '',
    disclosureRequirements || '',
    Number(revisionLimit) || 2,
    notes || '',
    source || 'manual'
  );

  db.prepare(
    'INSERT INTO deal_activities (id, workspace_id, deal_id, action_type, summary) VALUES (?, ?, ?, ?, ?)'
  ).run(uuid(), req.workspaceId!, dealId, 'created', `Deal created in stage ${stage || 'Lead'}.`);

  if (Array.isArray(initialDeliverables)) {
    const delivStmt = db.prepare(`
      INSERT INTO deliverables (id, workspace_id, deal_id, title, deliverable_type, platform, due_date)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const delivTitle of initialDeliverables) {
      if (String(delivTitle).trim()) {
        delivStmt.run(
          uuid(),
          req.workspaceId!,
          dealId,
          String(delivTitle).trim(),
          'Other',
          platform || 'YouTube',
          deadline || ''
        );
      }
    }
  }

  if (contractText && String(contractText).trim()) {
    db.prepare(`
      INSERT INTO contracts (id, workspace_id, deal_id, title, file_name, raw_text, review_status)
      VALUES (?, ?, ?, ?, 'uploaded-from-deal.txt', ?, 'pending_review')
    `).run(uuid(), req.workspaceId!, dealId, `${String(title).trim()} — Contract`, String(contractText).trim());
  }

  evaluateWorkspaceAutomations(req.workspaceId!);
  res.status(201).json({ id: dealId });
});

app.patch('/api/deals/:id', requireCreator, (req: AuthedRequest, res) => {
  const existing = db
    .prepare('SELECT * FROM deals WHERE id = ? AND workspace_id = ?')
    .get(req.params.id, req.workspaceId!) as any;
  if (!existing) {
    res.status(404).json({ error: 'Deal not found.' });
    return;
  }
  const { stage, title, campaignName, platform, compensation, currency, deadline, paymentTerms, notes, archived } =
    req.body;

  // Enforce: marking a deal Paid requires payment confirmation via /api/payments
  if (stage === 'Paid' && existing.stage !== 'Paid' && !req.body.paymentConfirmed) {
    res.status(400).json({
      error: 'Please enter payment confirmation details (amount, method, reference) before marking a deal Paid.',
    });
    return;
  }

  db.prepare(`
    UPDATE deals SET
      stage = COALESCE(?, stage),
      title = COALESCE(?, title),
      campaign_name = COALESCE(?, campaign_name),
      platform = COALESCE(?, platform),
      compensation = COALESCE(?, compensation),
      currency = COALESCE(?, currency),
      deadline = COALESCE(?, deadline),
      payment_terms = COALESCE(?, payment_terms),
      notes = COALESCE(?, notes),
      archived = COALESCE(?, archived),
      updated_at = datetime('now')
    WHERE id = ? AND workspace_id = ?
  `).run(
    stage ?? null,
    title ?? null,
    campaignName ?? null,
    platform ?? null,
    compensation !== undefined ? Number(compensation) : null,
    currency ?? null,
    deadline ?? null,
    paymentTerms ?? null,
    notes ?? null,
    archived !== undefined ? (archived ? 1 : 0) : null,
    req.params.id,
    req.workspaceId!
  );

  if (stage && stage !== existing.stage) {
    db.prepare(
      'INSERT INTO deal_activities (id, workspace_id, deal_id, action_type, summary) VALUES (?, ?, ?, ?, ?)'
    ).run(uuid(), req.workspaceId!, req.params.id, 'stage_changed', `Stage moved from ${existing.stage} to ${stage}.`);
  }

  res.json({ ok: true });
});

app.delete('/api/deals/:id', requireCreator, (req: AuthedRequest, res) => {
  const info = db
    .prepare('DELETE FROM deals WHERE id = ? AND workspace_id = ?')
    .run(req.params.id, req.workspaceId!);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Deal not found.' });
    return;
  }
  res.json({ ok: true });
});

// ---------- CONTRACTS & OBLIGATIONS ----------
app.post('/api/contracts', requireCreator, (req: AuthedRequest, res) => {
  const { dealId, title, fileName, rawText, extractedTerms, uncertainFields, obligations } = req.body;
  if (!title || !rawText) {
    res.status(400).json({ error: 'Contract title and document text are required.' });
    return;
  }
  const contractId = uuid();
  db.prepare(`
    INSERT INTO contracts (id, workspace_id, deal_id, title, file_name, raw_text, extracted_terms_json, uncertain_fields_json, review_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_review')
  `).run(
    contractId,
    req.workspaceId!,
    dealId || null,
    title,
    fileName || 'contract.txt',
    rawText,
    JSON.stringify(extractedTerms || {}),
    JSON.stringify(uncertainFields || [])
  );

  if (Array.isArray(obligations)) {
    const stmt = db.prepare(`
      INSERT INTO contract_obligations (id, workspace_id, contract_id, deal_id, category, description, due_date, is_uncertain)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const ob of obligations) {
      stmt.run(
        uuid(),
        req.workspaceId!,
        contractId,
        dealId || null,
        ob.category || 'General',
        ob.description || '',
        ob.dueDate || '',
        ob.isUncertain ? 1 : 0
      );
    }
  }

  db.prepare(
    'INSERT INTO uploaded_documents (id, workspace_id, deal_id, file_name, file_type, file_size, category, content_preview) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    uuid(),
    req.workspaceId!,
    dealId || null,
    fileName || `${title}.txt`,
    'text/plain',
    String(rawText).length,
    'contract',
    String(rawText).slice(0, 280)
  );

  res.status(201).json({ id: contractId });
});

app.patch('/api/contracts/:id/review', requireCreator, (req: AuthedRequest, res) => {
  const { reviewStatus, extractedTerms, obligations } = req.body;
  const contract = db
    .prepare('SELECT id, deal_id FROM contracts WHERE id = ? AND workspace_id = ?')
    .get(req.params.id, req.workspaceId!) as { id: string; deal_id: string | null } | undefined;
  if (!contract) {
    res.status(404).json({ error: 'Contract not found.' });
    return;
  }

  db.prepare(`
    UPDATE contracts SET
      review_status = COALESCE(?, review_status),
      extracted_terms_json = COALESCE(?, extracted_terms_json),
      approved_at = CASE WHEN ? = 'approved' THEN datetime('now') ELSE approved_at END
    WHERE id = ? AND workspace_id = ?
  `).run(
    reviewStatus ?? null,
    extractedTerms ? JSON.stringify(extractedTerms) : null,
    reviewStatus ?? null,
    req.params.id,
    req.workspaceId!
  );

  if (Array.isArray(obligations)) {
    db.prepare('DELETE FROM contract_obligations WHERE contract_id = ? AND workspace_id = ?').run(
      req.params.id,
      req.workspaceId!
    );
    const stmt = db.prepare(`
      INSERT INTO contract_obligations (id, workspace_id, contract_id, deal_id, category, description, due_date, is_uncertain, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const ob of obligations) {
      stmt.run(
        uuid(),
        req.workspaceId!,
        req.params.id,
        contract.deal_id,
        ob.category || 'Deliverable',
        ob.description || '',
        ob.dueDate || '',
        ob.isUncertain ? 1 : 0,
        ob.status || 'pending'
      );
    }
  }

  if (reviewStatus === 'approved' && contract.deal_id && extractedTerms) {
    db.prepare(`
      UPDATE deals SET
        usage_rights_summary = COALESCE(NULLIF(?, ''), usage_rights_summary),
        exclusivity_terms = COALESCE(NULLIF(?, ''), exclusivity_terms),
        payment_terms = COALESCE(NULLIF(?, ''), payment_terms),
        updated_at = datetime('now')
      WHERE id = ? AND workspace_id = ?
    `).run(
      extractedTerms.usageRights || '',
      extractedTerms.exclusivity || '',
      extractedTerms.paymentTerms || '',
      contract.deal_id,
      req.workspaceId!
    );
  }

  res.json({ ok: true });
});

// ---------- DELIVERABLES & REVISIONS ----------
app.post('/api/deliverables', requireCreator, (req: AuthedRequest, res) => {
  const { dealId, title, deliverableType, platform, dueDate, contentUrl } = req.body;
  if (!dealId || !title) {
    res.status(400).json({ error: 'Deal and deliverable title are required.' });
    return;
  }
  const deal = db.prepare('SELECT id FROM deals WHERE id = ? AND workspace_id = ?').get(dealId, req.workspaceId!);
  if (!deal) {
    res.status(404).json({ error: 'Associated deal not found in this workspace.' });
    return;
  }
  const id = uuid();
  db.prepare(`
    INSERT INTO deliverables (id, workspace_id, deal_id, title, deliverable_type, platform, due_date, content_url)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, req.workspaceId!, dealId, title, deliverableType || 'YouTube video', platform || 'YouTube', dueDate || '', contentUrl || '');
  res.status(201).json({ id });
});

app.patch('/api/deliverables/:id', requireCreator, (req: AuthedRequest, res) => {
  const existing = db
    .prepare('SELECT * FROM deliverables WHERE id = ? AND workspace_id = ?')
    .get(req.params.id, req.workspaceId!) as any;
  if (!existing) {
    res.status(404).json({ error: 'Deliverable not found.' });
    return;
  }
  const { contentUrl, submissionStatus, approvalStatus, revisionNotes, dueDate } = req.body;
  db.prepare(`
    UPDATE deliverables SET
      content_url = COALESCE(?, content_url),
      submission_status = COALESCE(?, submission_status),
      approval_status = COALESCE(?, approval_status),
      revision_notes = COALESCE(?, revision_notes),
      due_date = COALESCE(?, due_date)
    WHERE id = ? AND workspace_id = ?
  `).run(
    contentUrl ?? null,
    submissionStatus ?? null,
    approvalStatus ?? null,
    revisionNotes ?? null,
    dueDate ?? null,
    req.params.id,
    req.workspaceId!
  );

  // Sync deal stage cleanly on submission or final approval
  if (submissionStatus === 'submitted') {
    db.prepare("UPDATE deals SET stage = 'Submitted', updated_at = datetime('now') WHERE id = ? AND workspace_id = ?").run(
      existing.deal_id,
      req.workspaceId!
    );
  } else if (approvalStatus === 'approved') {
    db.prepare("UPDATE deals SET stage = 'Approved', updated_at = datetime('now') WHERE id = ? AND workspace_id = ?").run(
      existing.deal_id,
      req.workspaceId!
    );
  }
  res.json({ ok: true });
});

app.post('/api/revisions', requireCreator, (req: AuthedRequest, res) => {
  const { deliverableId, feedback, referenceUrl } = req.body;
  const deliv = db
    .prepare('SELECT id, deal_id FROM deliverables WHERE id = ? AND workspace_id = ?')
    .get(deliverableId, req.workspaceId!) as { id: string; deal_id: string } | undefined;
  if (!deliv) {
    res.status(404).json({ error: 'Deliverable not found.' });
    return;
  }
  if (!feedback) {
    res.status(400).json({ error: 'Revision feedback is required.' });
    return;
  }
  const countRow = db
    .prepare('SELECT COUNT(*) as c FROM revisions WHERE deliverable_id = ?')
    .get(deliverableId) as { c: number };
  const revId = uuid();
  db.prepare(`
    INSERT INTO revisions (id, workspace_id, deliverable_id, deal_id, round_number, feedback, reference_url, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'open')
  `).run(revId, req.workspaceId!, deliverableId, deliv.deal_id, countRow.c + 1, feedback, referenceUrl || '');

  db.prepare(
    "UPDATE deliverables SET submission_status = 'revision_requested', approval_status = 'changes_requested', revision_notes = ? WHERE id = ?"
  ).run(feedback, deliverableId);
  db.prepare("UPDATE deals SET stage = 'Revision Requested', updated_at = datetime('now') WHERE id = ?").run(deliv.deal_id);
  res.status(201).json({ id: revId });
});

app.patch('/api/revisions/:id', requireCreator, (req: AuthedRequest, res) => {
  const { status } = req.body;
  const rev = db
    .prepare('SELECT * FROM revisions WHERE id = ? AND workspace_id = ?')
    .get(req.params.id, req.workspaceId!) as any;
  if (!rev) {
    res.status(404).json({ error: 'Revision not found.' });
    return;
  }
  db.prepare(
    "UPDATE revisions SET status = ?, completed_at = CASE WHEN ? IN ('completed', 'approved') THEN datetime('now') ELSE completed_at END WHERE id = ?"
  ).run(status, status, req.params.id);

  if (status === 'approved') {
    db.prepare("UPDATE deliverables SET submission_status = 'approved', approval_status = 'approved' WHERE id = ?").run(
      rev.deliverable_id
    );
    db.prepare("UPDATE deals SET stage = 'Approved', updated_at = datetime('now') WHERE id = ?").run(rev.deal_id);
  }
  res.json({ ok: true });
});

// ---------- INVOICES & PAYMENTS ----------
app.post('/api/invoices', requireCreator, (req: AuthedRequest, res) => {
  const { dealId, brandId, creatorBusinessName, creatorEmail, brandName, brandEmail, currency, taxLabel, taxRate, dueDate, paymentTerms, notes, items, status } =
    req.body;
  if (!Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: 'At least one invoice line item is required.' });
    return;
  }
  // Prevent duplicate active invoice for same deal if user didn't force override
  if (dealId && !req.body.allowMultiple) {
    const existingInv = db
      .prepare("SELECT id, invoice_number FROM invoices WHERE workspace_id = ? AND deal_id = ? AND status != 'Cancelled'")
      .get(req.workspaceId!, dealId) as { id: string; invoice_number: string } | undefined;
    if (existingInv) {
      res.status(409).json({
        error: `An active invoice (${existingInv.invoice_number}) already exists for this deal.`,
      });
      return;
    }
  }

  const existingNumbers = (
    db.prepare('SELECT invoice_number FROM invoices WHERE workspace_id = ?').all(req.workspaceId!) as {
      invoice_number: string;
    }[]
  ).map((r) => r.invoice_number);

  const invoiceNumber = generateNextInvoiceNumber(existingNumbers, 2026);
  const { subtotal, taxAmount, totalAmount } = computeInvoiceTotals(items, Number(taxRate) || 0);
  const invoiceId = uuid();

  db.prepare(`
    INSERT INTO invoices
    (id, workspace_id, deal_id, brand_id, invoice_number, creator_business_name, creator_email, brand_name, brand_email, currency, subtotal, tax_label, tax_rate, tax_amount, total_amount, due_date, payment_terms, notes, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    invoiceId,
    req.workspaceId!,
    dealId || null,
    brandId || null,
    invoiceNumber,
    creatorBusinessName || '',
    creatorEmail || '',
    brandName || '',
    brandEmail || '',
    currency || 'BDT',
    subtotal,
    taxLabel || 'VAT/Tax',
    Number(taxRate) || 0,
    taxAmount,
    totalAmount,
    dueDate || '',
    paymentTerms || 'Net 15',
    notes || '',
    status || 'Draft'
  );

  const itemStmt = db.prepare(`
    INSERT INTO invoice_items (id, workspace_id, invoice_id, description, quantity, unit_price, line_total)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  for (const item of items) {
    const qty = Number(item.quantity) || 1;
    const price = Number(item.unitPrice) || 0;
    itemStmt.run(uuid(), req.workspaceId!, invoiceId, item.description || 'Campaign Deliverable', qty, price, qty * price);
  }

  if (dealId && (status === 'Sent' || status === 'Awaiting Payment')) {
    db.prepare("UPDATE deals SET stage = 'Invoiced', updated_at = datetime('now') WHERE id = ? AND workspace_id = ?").run(
      dealId,
      req.workspaceId!
    );
  }

  res.status(201).json({ id: invoiceId, invoiceNumber });
});

app.patch('/api/invoices/:id/status', requireCreator, (req: AuthedRequest, res) => {
  const { status } = req.body;
  if (status === 'Paid') {
    res.status(400).json({ error: 'Invoices cannot be marked Paid without a confirmed payment record.' });
    return;
  }
  const inv = db
    .prepare('SELECT id, deal_id FROM invoices WHERE id = ? AND workspace_id = ?')
    .get(req.params.id, req.workspaceId!) as { id: string; deal_id: string | null } | undefined;
  if (!inv) {
    res.status(404).json({ error: 'Invoice not found.' });
    return;
  }
  db.prepare('UPDATE invoices SET status = ? WHERE id = ? AND workspace_id = ?').run(
    status,
    req.params.id,
    req.workspaceId!
  );
  if (inv.deal_id && (status === 'Sent' || status === 'Awaiting Payment')) {
    db.prepare("UPDATE deals SET stage = 'Invoiced', updated_at = datetime('now') WHERE id = ?").run(inv.deal_id);
  }
  res.json({ ok: true });
});

app.post('/api/payments', requireCreator, (req: AuthedRequest, res) => {
  const { invoiceId, dealId, amount, currency, paymentMethod, transactionReference, receivedDate, notes } = req.body;
  if (!amount || Number(amount) <= 0 || !paymentMethod || !transactionReference || !receivedDate) {
    res.status(400).json({
      error: 'Valid payment amount, payment method, transaction reference, and received date are required.',
    });
    return;
  }

  // Prevent duplicate payment reference in same workspace
  const dup = db
    .prepare('SELECT id FROM payments WHERE workspace_id = ? AND transaction_reference = ?')
    .get(req.workspaceId!, String(transactionReference).trim());
  if (dup) {
    res.status(409).json({ error: 'A payment with this transaction reference has already been recorded.' });
    return;
  }

  const paymentId = uuid();
  db.prepare(`
    INSERT INTO payments (id, workspace_id, invoice_id, deal_id, amount, currency, payment_method, transaction_reference, received_date, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    paymentId,
    req.workspaceId!,
    invoiceId || null,
    dealId || null,
    Number(amount),
    currency || 'BDT',
    paymentMethod,
    String(transactionReference).trim(),
    receivedDate,
    notes || ''
  );

  if (invoiceId) {
    db.prepare("UPDATE invoices SET status = 'Paid', paid_at = ? WHERE id = ? AND workspace_id = ?").run(
      receivedDate,
      invoiceId,
      req.workspaceId!
    );
  }
  if (dealId) {
    db.prepare("UPDATE deals SET stage = 'Paid', updated_at = datetime('now') WHERE id = ? AND workspace_id = ?").run(
      dealId,
      req.workspaceId!
    );
    db.prepare(
      'INSERT INTO deal_activities (id, workspace_id, deal_id, action_type, summary) VALUES (?, ?, ?, ?, ?)'
    ).run(
      uuid(),
      req.workspaceId!,
      dealId,
      'payment_confirmed',
      `Confirmed payment (${currency || 'BDT'} ${amount}) via ${paymentMethod} [Ref: ${transactionReference}].`
    );
  }

  writeAuditLog({
    actorId: req.userId!,
    actorType: 'creator',
    workspaceId: req.workspaceId!,
    action: 'payment_recorded',
    targetType: 'payment',
    targetId: paymentId,
    details: { amount, currency, transactionReference },
  });

  res.status(201).json({ id: paymentId });
});

// ---------- EXPENSES & RATE CARDS ----------
app.post('/api/expenses', requireCreator, (req: AuthedRequest, res) => {
  const { dealId, category, description, amount, currency, expenseDate } = req.body;
  if (!category || !description || Number(amount) <= 0) {
    res.status(400).json({ error: 'Category, description, and positive amount are required.' });
    return;
  }
  const id = uuid();
  db.prepare(`
    INSERT INTO expenses (id, workspace_id, deal_id, category, description, amount, currency, expense_date, source)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'manual')
  `).run(
    id,
    req.workspaceId!,
    dealId || null,
    category,
    description,
    Number(amount),
    currency || 'BDT',
    expenseDate || new Date().toISOString().slice(0, 10)
  );
  res.status(201).json({ id });
});

app.delete('/api/expenses/:id', requireCreator, (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM expenses WHERE id = ? AND workspace_id = ?').run(req.params.id, req.workspaceId!);
  res.json({ ok: true });
});

app.post('/api/rate-cards', requireCreator, (req: AuthedRequest, res) => {
  const { title, platform, deliverableType, baseRate, currency, turnaroundDays, notes, isBundle } = req.body;
  if (!title || Number(baseRate) < 0) {
    res.status(400).json({ error: 'Rate card title and valid rate are required.' });
    return;
  }
  const id = uuid();
  db.prepare(`
    INSERT INTO rate_cards (id, workspace_id, title, platform, deliverable_type, base_rate, currency, turnaround_days, notes, is_bundle)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.workspaceId!,
    title,
    platform || 'YouTube',
    deliverableType || 'YouTube video',
    Number(baseRate),
    currency || 'BDT',
    Number(turnaroundDays) || 7,
    notes || '',
    isBundle ? 1 : 0
  );
  res.status(201).json({ id });
});

app.delete('/api/rate-cards/:id', requireCreator, (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM rate_cards WHERE id = ? AND workspace_id = ?').run(req.params.id, req.workspaceId!);
  res.json({ ok: true });
});

// ---------- COMPLIANCE, GUIDELINES, USAGE RIGHTS ----------
app.post('/api/brand-guidelines', requireCreator, (req: AuthedRequest, res) => {
  const { brandId, title, rawText, prohibitedWords, requiredPhrases, mandatoryDisclosures, visualRequirements, contentRestrictions } =
    req.body;
  if (!title) {
    res.status(400).json({ error: 'Guideline title is required.' });
    return;
  }
  const id = uuid();
  db.prepare(`
    INSERT INTO brand_guidelines
    (id, workspace_id, brand_id, title, raw_text, prohibited_words_json, required_phrases_json, mandatory_disclosures_json, visual_requirements, content_restrictions)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.workspaceId!,
    brandId || null,
    title,
    rawText || '',
    JSON.stringify(prohibitedWords || []),
    JSON.stringify(requiredPhrases || []),
    JSON.stringify(mandatoryDisclosures || []),
    visualRequirements || '',
    contentRestrictions || ''
  );
  res.status(201).json({ id });
});

app.post('/api/compliance/run', requireCreator, async (req: AuthedRequest, res) => {
  const { dealId, guidelineId, contentType, platform, region, submittedText, aiDisclosureClassification, runAi } = req.body;
  if (!submittedText || !String(submittedText).trim()) {
    res.status(400).json({ error: 'Please paste or enter your script, caption, or content description.' });
    return;
  }

  let guideline: any = null;
  if (guidelineId) {
    const gRow = db
      .prepare('SELECT * FROM brand_guidelines WHERE id = ? AND workspace_id = ?')
      .get(guidelineId, req.workspaceId!) as any;
    if (gRow) {
      guideline = {
        id: gRow.id,
        workspaceId: gRow.workspace_id,
        brandId: gRow.brand_id,
        title: gRow.title,
        rawText: gRow.raw_text,
        prohibitedWords: JSON.parse(gRow.prohibited_words_json || '[]'),
        requiredPhrases: JSON.parse(gRow.required_phrases_json || '[]'),
        mandatoryDisclosures: JSON.parse(gRow.mandatory_disclosures_json || '[]'),
        visualRequirements: gRow.visual_requirements,
        contentRestrictions: gRow.content_restrictions,
        createdAt: gRow.created_at,
      };
    }
  }

  const deterministicFindings = evaluateDeterministicCompliance(submittedText, platform || 'YouTube', region || 'Bangladesh', guideline);
  let allFindings = [...deterministicFindings];
  let finalAiClass = aiDisclosureClassification || 'ordinary_editing';
  let aiNotice = '';

  if (runAi) {
    try {
      const aiRes = await assessComplianceWithAI(req.workspaceId!, req.userId!, {
        submittedText,
        contentType: contentType || 'Video Script',
        platform: platform || 'YouTube',
        region: region || 'Bangladesh',
        guidelineSummary: guideline
          ? `Prohibited: ${guideline.prohibitedWords.join(', ')}. Required: ${guideline.requiredPhrases.join(', ')}.`
          : undefined,
      });
      if (aiRes.aiDisclosureClassification) {
        finalAiClass = aiRes.aiDisclosureClassification;
      }
      if (Array.isArray(aiRes.findings)) {
        const validSeverities = new Set([
          'Reviewed',
          'Needs Review',
          'Action Recommended',
          'Potential Issue',
        ]);
        const normalizedFindings = aiRes.findings.map((f) => ({
          category: String(f.category || 'AI Review'),
          severity: (validSeverities.has(f.severity) ? f.severity : 'Needs Review') as
            | 'Reviewed'
            | 'Needs Review'
            | 'Action Recommended'
            | 'Potential Issue',
          message: String(f.message || ''),
          suggestion: String(f.suggestion || ''),
        }));
        allFindings = [...allFindings, ...normalizedFindings];
      }
      aiNotice = aiRes.aiConfidenceNote || '';
    } catch (err: any) {
      aiNotice = err.message || 'AI assessment unavailable.';
    }
  }

  const reviewLabel =
    allFindings.some((f) => f.severity === 'Potential Issue')
      ? 'Potential Issue'
      : allFindings.some((f) => f.severity === 'Action Recommended')
        ? 'Action Recommended'
        : 'Needs Review';

  const id = uuid();
  db.prepare(`
    INSERT INTO compliance_checks
    (id, workspace_id, deal_id, guideline_id, content_type, platform, region, submitted_text, ai_disclosure_classification, findings_json, review_label)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.workspaceId!,
    dealId || null,
    guidelineId || null,
    contentType || 'Video Script',
    platform || 'YouTube',
    region || 'Bangladesh',
    submittedText,
    finalAiClass,
    JSON.stringify(allFindings),
    reviewLabel
  );

  res.status(201).json({ id, findings: allFindings, reviewLabel, aiDisclosureClassification: finalAiClass, aiNotice });
});

app.patch('/api/compliance/:id/decision', requireCreator, (req: AuthedRequest, res) => {
  const { reviewLabel, decisionNotes, aiDisclosureClassification } = req.body;
  const info = db
    .prepare(`
      UPDATE compliance_checks SET
        review_label = COALESCE(?, review_label),
        decision_notes = COALESCE(?, decision_notes),
        ai_disclosure_classification = COALESCE(?, ai_disclosure_classification),
        reviewed_at = datetime('now')
      WHERE id = ? AND workspace_id = ?
    `)
    .run(
      reviewLabel ?? null,
      decisionNotes ?? null,
      aiDisclosureClassification ?? null,
      req.params.id,
      req.workspaceId!
    );
  if (info.changes === 0) {
    res.status(404).json({ error: 'Compliance check not found.' });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/usage-rights', requireCreator, (req: AuthedRequest, res) => {
  const { dealId, contentTitle, ownership, licenseStart, licenseEnd, territory, platform, organicRights, paidAdRights, exclusivity, whitelistingPermitted, renewalTerms } =
    req.body;
  if (!contentTitle) {
    res.status(400).json({ error: 'Content title is required.' });
    return;
  }
  const id = uuid();
  db.prepare(`
    INSERT INTO usage_rights
    (id, workspace_id, deal_id, content_title, ownership, license_start, license_end, territory, platform, organic_rights, paid_ad_rights, exclusivity, whitelisting_permitted, renewal_terms)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.workspaceId!,
    dealId || null,
    contentTitle,
    ownership || 'Creator Retains Ownership',
    licenseStart || '',
    licenseEnd || '',
    territory || 'Worldwide',
    platform || 'All Platforms',
    organicRights ? 1 : 0,
    paidAdRights ? 1 : 0,
    exclusivity || 'None',
    whitelistingPermitted ? 1 : 0,
    renewalTerms || ''
  );
  res.status(201).json({ id });
});

// ---------- AI SERVER ROUTES (FreeLLMAPI) ----------
app.post('/api/ai/extract-deal', requireCreator, aiLimiter, async (req: AuthedRequest, res) => {
  const { rawText } = req.body as { rawText?: string };
  if (!rawText || !rawText.trim()) {
    res.status(400).json({ error: 'Please paste an email, brief, or contract text to extract.' });
    return;
  }
  try {
    const extracted = await extractDealFromText(req.workspaceId!, req.userId!, rawText);
    res.json({ extracted });
  } catch (err: any) {
    res.status(503).json({ error: err.message || 'AI extraction failed.' });
  }
});

app.post('/api/ai/extract-contract', requireCreator, aiLimiter, async (req: AuthedRequest, res) => {
  const { rawText } = req.body as { rawText?: string };
  if (!rawText || !rawText.trim()) {
    res.status(400).json({ error: 'Contract text is required for analysis.' });
    return;
  }
  try {
    const extracted = await extractContractTerms(req.workspaceId!, req.userId!, rawText);
    res.json({ extracted });
  } catch (err: any) {
    res.status(503).json({ error: err.message || 'Contract AI extraction failed.' });
  }
});

app.post('/api/ai/business-insights', requireCreator, aiLimiter, async (req: AuthedRequest, res) => {
  try {
    const deals = db
      .prepare('SELECT stage, compensation, currency, platform FROM deals WHERE workspace_id = ? AND archived = 0')
      .all(req.workspaceId!) as Array<{ stage: string; compensation: number; currency: string; platform: string }>;
    const invoices = db
      .prepare('SELECT status, total_amount, currency, due_date FROM invoices WHERE workspace_id = ?')
      .all(req.workspaceId!) as Array<{ status: string; total_amount: number; currency: string; due_date: string }>;
    const expenses = db
      .prepare('SELECT amount, currency, category FROM expenses WHERE workspace_id = ?')
      .all(req.workspaceId!) as Array<{ amount: number; currency: string; category: string }>;
    const deliverables = db
      .prepare('SELECT submission_status, approval_status FROM deliverables WHERE workspace_id = ?')
      .all(req.workspaceId!) as Array<{ submission_status: string; approval_status: string }>;

    const insights = await generateBusinessInsights(req.workspaceId!, req.userId!, {
      dealsCount: deals.length,
      dealsByStage: deals.reduce<Record<string, number>>((acc, d) => {
        acc[d.stage] = (acc[d.stage] || 0) + 1;
        return acc;
      }, {}),
      invoicesCount: invoices.length,
      unpaidInvoices: invoices.filter((i) => i.status === 'Awaiting Payment' || i.status === 'Overdue').length,
      paidInvoices: invoices.filter((i) => i.status === 'Paid').length,
      expensesCount: expenses.length,
      pendingDeliverables: deliverables.filter((d) => d.approval_status !== 'approved').length,
      sampleCurrencyBreakdown: deals.slice(0, 20),
    });
    res.json({ insights });
  } catch (err: any) {
    res.status(503).json({ error: err.message || 'Business insights unavailable.' });
  }
});

app.post('/api/ai/proposal-assist', requireCreator, aiLimiter, async (req: AuthedRequest, res) => {
  const { dealId, goal } = req.body as {
    dealId?: string;
    goal?: 'pitch' | 'follow_up' | 'invoice_nudge' | 'negotiate_rate';
  };
  if (!dealId) {
    res.status(400).json({ error: 'dealId is required.' });
    return;
  }
  const deal = db
    .prepare(
      `SELECT d.*, b.name as brand_name FROM deals d
       LEFT JOIN brands b ON b.id = d.brand_id
       WHERE d.id = ? AND d.workspace_id = ?`
    )
    .get(dealId, req.workspaceId!) as any;
  if (!deal) {
    res.status(404).json({ error: 'Deal not found.' });
    return;
  }
  const user = db.prepare('SELECT full_name, business_name FROM users WHERE id = ?').get(req.userId!) as any;
  const delivs = db
    .prepare('SELECT title, deliverable_type FROM deliverables WHERE deal_id = ? AND workspace_id = ?')
    .all(dealId, req.workspaceId!) as Array<{ title: string; deliverable_type: string }>;

  try {
    const assist = await generateProposalAssist(req.workspaceId!, req.userId!, {
      dealTitle: deal.title,
      brandName: deal.brand_name || 'Brand Partner',
      platform: deal.platform,
      stage: deal.stage,
      compensation: Number(deal.compensation || 0),
      currency: deal.currency || 'BDT',
      deliverablesSummary:
        delivs.map((d) => `${d.title} (${d.deliverable_type})`).join(', ') || 'No deliverables added yet',
      goal: goal || 'follow_up',
      creatorName: user?.business_name || user?.full_name || 'Creator',
    });
    res.json({ assist });
  } catch (err: any) {
    res.status(503).json({ error: err.message || 'Proposal assistant unavailable.' });
  }
});

app.post('/api/ai/workflow-assistant', requireCreator, aiLimiter, async (req: AuthedRequest, res) => {
  try {
    const snapshot = {
      activeDeals: (
        db.prepare("SELECT COUNT(*) as c FROM deals WHERE workspace_id = ? AND archived = 0 AND stage != 'Paid'").get(
          req.workspaceId!
        ) as { c: number }
      ).c,
      pendingContracts: (
        db.prepare("SELECT COUNT(*) as c FROM contracts WHERE workspace_id = ? AND review_status = 'pending_review'").get(
          req.workspaceId!
        ) as { c: number }
      ).c,
      pendingDeliverables: (
        db.prepare("SELECT COUNT(*) as c FROM deliverables WHERE workspace_id = ? AND approval_status != 'approved'").get(
          req.workspaceId!
        ) as { c: number }
      ).c,
      unpaidInvoices: (
        db.prepare(
          "SELECT COUNT(*) as c FROM invoices WHERE workspace_id = ? AND status IN ('Awaiting Payment', 'Overdue')"
        ).get(req.workspaceId!) as { c: number }
      ).c,
      complianceActionItems: (
        db.prepare(
          "SELECT COUNT(*) as c FROM compliance_checks WHERE workspace_id = ? AND review_label != 'Approved by Creator'"
        ).get(req.workspaceId!) as { c: number }
      ).c,
    };
    const workflow = await generateWorkflowRecommendations(req.workspaceId!, req.userId!, snapshot);
    res.json({ workflow });
  } catch (err: any) {
    res.status(503).json({ error: err.message || 'Workflow recommendations unavailable.' });
  }
});

// ---------- AUTOMATIONS, NOTIFICATIONS, DOCUMENTS, SUPPORT ----------
app.patch('/api/automations/:id', requireCreator, (req: AuthedRequest, res) => {
  const { enabled, daysBefore, inAppEnabled, emailEnabled } = req.body;
  db.prepare(`
    UPDATE automations SET
      enabled = COALESCE(?, enabled),
      days_before = COALESCE(?, days_before),
      in_app_enabled = COALESCE(?, in_app_enabled),
      email_enabled = COALESCE(?, email_enabled)
    WHERE id = ? AND workspace_id = ?
  `).run(
    enabled !== undefined ? (enabled ? 1 : 0) : null,
    daysBefore !== undefined ? Number(daysBefore) : null,
    inAppEnabled !== undefined ? (inAppEnabled ? 1 : 0) : null,
    emailEnabled !== undefined ? (emailEnabled ? 1 : 0) : null,
    req.params.id,
    req.workspaceId!
  );
  res.json({ ok: true });
});

app.patch('/api/notifications/:id/read', requireCreator, (req: AuthedRequest, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND workspace_id = ?').run(
    req.params.id,
    req.workspaceId!
  );
  res.json({ ok: true });
});

app.post('/api/documents', requireCreator, (req: AuthedRequest, res) => {
  const { dealId, brandId, fileName, fileType, fileSize, category, contentPreview } = req.body;
  if (!fileName) {
    res.status(400).json({ error: 'File name is required.' });
    return;
  }
  const id = uuid();
  db.prepare(`
    INSERT INTO uploaded_documents (id, workspace_id, deal_id, brand_id, file_name, file_type, file_size, category, content_preview)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.workspaceId!,
    dealId || null,
    brandId || null,
    fileName,
    fileType || 'application/octet-stream',
    Number(fileSize) || 0,
    category || 'general',
    String(contentPreview || '').slice(0, 500)
  );
  res.status(201).json({ id });
});

app.delete('/api/documents/:id', requireCreator, (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM uploaded_documents WHERE id = ? AND workspace_id = ?').run(req.params.id, req.workspaceId!);
  res.json({ ok: true });
});

app.post('/api/tickets', requireCreator, (req: AuthedRequest, res) => {
  const { subject, message } = req.body;
  if (!subject || !message) {
    res.status(400).json({ error: 'Subject and message are required.' });
    return;
  }
  const id = uuid();
  db.prepare('INSERT INTO support_tickets (id, workspace_id, user_id, subject, message) VALUES (?, ?, ?, ?, ?)').run(
    id,
    req.workspaceId!,
    req.userId!,
    subject,
    message
  );
  res.status(201).json({ id });
});

// ---------- SUBSCRIPTIONS & UDDOKTAPAY ----------
app.post('/api/billing/checkout', requireCreator, async (req: AuthedRequest, res) => {
  const { planId } = req.body as { planId?: string };
  if (!planId) {
    res.status(400).json({ error: 'planId is required.' });
    return;
  }
  const plan = db.prepare('SELECT * FROM subscription_plans WHERE id = ? AND is_active = 1').get(planId) as any;
  if (!plan) {
    res.status(404).json({ error: 'Selected plan not found.' });
    return;
  }
  const user = db.prepare('SELECT full_name, email FROM users WHERE id = ?').get(req.userId!) as {
    full_name: string;
    email: string;
  };

  if (plan.price_bdt <= 0) {
    // Free plan switch
    db.prepare('DELETE FROM subscriptions WHERE workspace_id = ?').run(req.workspaceId!);
    const subId = uuid();
    db.prepare("INSERT INTO subscriptions (id, workspace_id, plan_id, status) VALUES (?, ?, ?, 'active')").run(
      subId,
      req.workspaceId!,
      plan.id
    );
    res.json({ mode: 'free_activated', subscriptionId: subId });
    return;
  }

  if (!getUddoktaPayConfig().configured) {
    res.status(503).json({
      error:
        'Live UddoktaPay checkout is not configured yet (UDDOKTAPAY_API_KEY missing on server). Ask the administrator to configure UddoktaPay credentials.',
    });
    return;
  }

  const subId = uuid();
  const txId = uuid();
  const referenceId = `KRD-SUB-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  db.prepare("INSERT INTO subscriptions (id, workspace_id, plan_id, status) VALUES (?, ?, ?, 'pending_payment')").run(
    subId,
    req.workspaceId!,
    plan.id
  );

  db.prepare(`
    INSERT INTO payment_transactions (id, workspace_id, subscription_id, plan_id, provider, reference_id, amount, currency, status)
    VALUES (?, ?, ?, ?, 'uddoktapay', ?, ?, 'BDT', 'pending')
  `).run(txId, req.workspaceId!, subId, plan.id, referenceId, plan.price_bdt);

  const origin = process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
    ? process.env.APP_URL
    : `${req.protocol}://${req.get('host')}`;

  try {
    const checkout = await initiateUddoktaPayCheckout({
      fullName: user.full_name || 'Creator',
      email: user.email,
      amount: plan.price_bdt,
      metadata: {
        workspace_id: req.workspaceId!,
        subscription_id: subId,
        reference_id: referenceId,
        plan_code: plan.code,
      },
      redirectUrl: `${origin}/?billing_ref=${referenceId}`,
      cancelUrl: `${origin}/?billing_cancelled=${referenceId}`,
      webhookUrl: `${origin}/api/webhooks/uddoktapay`,
    });

    db.prepare(
      'UPDATE payment_transactions SET gateway_invoice_id = ?, gateway_response_json = ? WHERE id = ?'
    ).run(checkout.gatewayInvoiceId || null, JSON.stringify(checkout.rawResponse), txId);

    res.json({
      mode: checkout.mode,
      transactionId: txId,
      referenceId,
      paymentUrl: checkout.paymentUrl,
      amount: plan.price_bdt,
      currency: 'BDT',
    });
  } catch (err: any) {
    db.prepare("UPDATE payment_transactions SET status = 'failed', gateway_response_json = ? WHERE id = ?").run(
      JSON.stringify({ error: err.message }),
      txId
    );
    res.status(502).json({ error: err.message || 'Unable to initiate UddoktaPay checkout.' });
  }
});

app.post('/api/billing/verify', requireCreator, async (req: AuthedRequest, res) => {
  const { referenceId, gatewayInvoiceId } = req.body as {
    referenceId?: string;
    gatewayInvoiceId?: string;
  };
  if (!referenceId) {
    res.status(400).json({ error: 'referenceId is required.' });
    return;
  }
  const tx = db
    .prepare('SELECT * FROM payment_transactions WHERE reference_id = ? AND workspace_id = ?')
    .get(referenceId, req.workspaceId!) as any;
  if (!tx) {
    res.status(404).json({ error: 'Transaction record not found.' });
    return;
  }
  if (tx.status === 'completed') {
    res.json({ ok: true, status: 'completed', alreadyProcessed: true });
    return;
  }

  const cfg = getUddoktaPayConfig();
  if (!cfg.configured) {
    res.status(503).json({
      error: 'UddoktaPay payment verification is unavailable because UDDOKTAPAY_API_KEY is not configured.',
    });
    return;
  }

  try {
    const verification = await verifyUddoktaPayInvoice(gatewayInvoiceId || tx.gateway_invoice_id);
    if (verification.verified) {
      db.prepare(`
        UPDATE payment_transactions
        SET status = 'completed', payment_method = ?, verified_at = datetime('now'), gateway_response_json = ?
        WHERE id = ?
      `).run(verification.paymentMethod, JSON.stringify(verification.rawResponse), tx.id);

      db.prepare("UPDATE subscriptions SET status = 'cancelled' WHERE workspace_id = ? AND id != ?").run(
        req.workspaceId!,
        tx.subscription_id
      );
      db.prepare(
        "UPDATE subscriptions SET status = 'active', current_period_end = datetime('now', '+30 days') WHERE id = ?"
      ).run(tx.subscription_id);

      res.json({ ok: true, status: 'completed' });
    } else {
      db.prepare('UPDATE payment_transactions SET status = ?, gateway_response_json = ? WHERE id = ?').run(
        verification.status === 'PENDING' ? 'pending' : 'failed',
        JSON.stringify(verification.rawResponse),
        tx.id
      );
      res.status(400).json({ ok: false, status: verification.status });
    }
  } catch (err: any) {
    res.status(502).json({ error: err.message || 'Verification failed.' });
  }
});

app.post('/api/webhooks/uddoktapay', (req, res) => {
  const headerKey = req.header('RT-UDDOKTAPAY-API-KEY');
  if (!verifyWebhookSignatureHeader(headerKey)) {
    res.status(401).json({ error: 'Invalid UddoktaPay webhook API key.' });
    return;
  }
  const { metadata, status, invoice_id, payment_method } = req.body as any;
  const referenceId = metadata?.reference_id;
  if (!referenceId) {
    res.status(400).json({ error: 'Missing transaction reference.' });
    return;
  }
  const tx = db.prepare('SELECT * FROM payment_transactions WHERE reference_id = ?').get(referenceId) as any;
  if (!tx) {
    res.status(404).json({ error: 'Transaction not found.' });
    return;
  }
  // Idempotent guard
  if (tx.status === 'completed') {
    res.json({ ok: true, duplicateIgnored: true });
    return;
  }
  if (String(status).toUpperCase() === 'COMPLETED') {
    db.prepare(`
      UPDATE payment_transactions
      SET status = 'completed', gateway_invoice_id = COALESCE(?, gateway_invoice_id),
          payment_method = ?, verified_at = datetime('now'), gateway_response_json = ?
      WHERE id = ?
    `).run(invoice_id || null, payment_method || 'UddoktaPay', JSON.stringify(req.body), tx.id);

    db.prepare("UPDATE subscriptions SET status = 'cancelled' WHERE workspace_id = ? AND id != ?").run(
      tx.workspace_id,
      tx.subscription_id
    );
    db.prepare(
      "UPDATE subscriptions SET status = 'active', current_period_end = datetime('now', '+30 days') WHERE id = ?"
    ).run(tx.subscription_id);
  }
  res.json({ ok: true });
});

// ---------- SUPER ADMIN CONTROL CENTER (/control-center) ----------
app.get('/api/admin/auth-status', (_req, res) => {
  const envPass = (process.env.ADMIN_PASSCODE || '').trim();
  const claimedRow = db.prepare("SELECT value_json FROM admin_settings WHERE key = 'admin_credential_hash'").get() as
    | { value_json: string }
    | undefined;
  res.json({
    configuredViaEnv: envPass.length > 0,
    claimed: envPass.length > 0 || Boolean(claimedRow),
  });
});

app.post('/api/admin/bootstrap', adminAuthLimiter, (req, res) => {
  const envPass = (process.env.ADMIN_PASSCODE || '').trim();
  if (envPass.length > 0) {
    res.status(403).json({ error: 'Admin passcode is already managed via server environment.' });
    return;
  }
  const existing = db.prepare("SELECT value_json FROM admin_settings WHERE key = 'admin_credential_hash'").get();
  if (existing) {
    res.status(409).json({ error: 'Super Admin credential has already been claimed.' });
    return;
  }
  const { passcode, adminEmail } = req.body as { passcode?: string; adminEmail?: string };
  if (!passcode || passcode.length < 8) {
    res.status(400).json({ error: 'Passcode must be at least 8 characters.' });
    return;
  }
  const email = (adminEmail || 'admin@kordia.app').trim().toLowerCase();
  db.prepare('INSERT INTO admin_settings (key, value_json) VALUES (?, ?)').run(
    'admin_credential_hash',
    JSON.stringify({ email, hash: hashPassword(passcode) })
  );
  writeAuditLog({
    actorId: email,
    actorType: 'admin',
    action: 'admin_claimed_bootstrap',
    targetType: 'admin_settings',
    targetId: 'admin_credential_hash',
  });
  const token = signToken({ sub: email, role: 'admin' });
  res.status(201).json({ token, adminEmail: email });
});

app.post('/api/admin/login', adminAuthLimiter, (req, res) => {
  const { passcode } = req.body as { passcode?: string };
  if (!passcode) {
    res.status(400).json({ error: 'Passcode is required.' });
    return;
  }
  const envPass = (process.env.ADMIN_PASSCODE || '').trim();
  if (envPass.length > 0) {
    const a = Buffer.from(passcode);
    const b = Buffer.from(envPass);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(401).json({ error: 'Invalid Super Admin passcode.' });
      return;
    }
    const adminEmail = 'superadmin@kordia.app';
    writeAuditLog({ actorId: adminEmail, actorType: 'admin', action: 'admin_login', targetType: 'session' });
    res.json({ token: signToken({ sub: adminEmail, role: 'admin' }), adminEmail });
    return;
  }

  const row = db.prepare("SELECT value_json FROM admin_settings WHERE key = 'admin_credential_hash'").get() as
    | { value_json: string }
    | undefined;
  if (!row) {
    res.status(400).json({ error: 'Admin access has not been initialized yet.' });
    return;
  }
  const parsed = JSON.parse(row.value_json) as { email: string; hash: string };
  if (!verifyPassword(passcode, parsed.hash)) {
    res.status(401).json({ error: 'Invalid Super Admin passcode.' });
    return;
  }
  writeAuditLog({ actorId: parsed.email, actorType: 'admin', action: 'admin_login', targetType: 'session' });
  res.json({ token: signToken({ sub: parsed.email, role: 'admin' }), adminEmail: parsed.email });
});

app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  const users = db
    .prepare(
      `SELECT u.id, u.email, u.full_name, u.business_name, u.country, u.creator_type, u.status, u.created_at,
              w.id as workspace_id, w.name as workspace_name,
              s.id as subscription_id, s.status as sub_status, s.trial_ends_at, s.current_period_end,
              p.id as plan_id, p.code as plan_code, p.name as plan_name, p.price_bdt,
              (SELECT COUNT(*) FROM deals d WHERE d.workspace_id = w.id) as deals_count,
              (SELECT COUNT(*) FROM brands b WHERE b.workspace_id = w.id) as brands_count,
              (SELECT COUNT(*) FROM invoices i WHERE i.workspace_id = w.id) as invoices_count,
              (SELECT COUNT(*) FROM contracts c WHERE c.workspace_id = w.id) as contracts_count,
              (SELECT COUNT(*) FROM uploaded_documents ud WHERE ud.workspace_id = w.id) as docs_count,
              (SELECT COALESCE(SUM(ud.file_size), 0) FROM uploaded_documents ud WHERE ud.workspace_id = w.id) as storage_bytes
       FROM users u
       LEFT JOIN workspaces w ON w.owner_id = u.id
       LEFT JOIN subscriptions s ON s.id = (SELECT id FROM subscriptions WHERE workspace_id = w.id ORDER BY created_at DESC LIMIT 1)
       LEFT JOIN subscription_plans p ON p.id = s.plan_id
       ORDER BY u.created_at DESC`
    )
    .all() as any[];

  const plans = db.prepare('SELECT * FROM subscription_plans ORDER BY sort_order ASC').all().map((p: any) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    targetAudience: p.target_audience,
    description: p.description,
    priceBdt: p.price_bdt,
    priceUsd: p.price_usd,
    billingInterval: p.billing_interval,
    trialDays: p.trial_days,
    features: JSON.parse(p.features_json),
    usageLimits: JSON.parse(p.usage_limits_json),
    promoBadge: p.promo_badge,
    isActive: Boolean(p.is_active),
  }));

  const transactions = db
    .prepare(
      `SELECT pt.*, w.name as workspace_name, sp.name as plan_name
       FROM payment_transactions pt
       LEFT JOIN workspaces w ON w.id = pt.workspace_id
       LEFT JOIN subscription_plans sp ON sp.id = pt.plan_id
       ORDER BY pt.created_at DESC LIMIT 200`
    )
    .all()
    .map((tx: any) => ({
      id: tx.id,
      workspaceId: tx.workspace_id,
      workspaceName: tx.workspace_name || '',
      planId: tx.plan_id,
      planName: tx.plan_name || '',
      referenceId: tx.reference_id,
      gatewayInvoiceId: tx.gateway_invoice_id,
      amount: tx.amount,
      currency: tx.currency,
      paymentMethod: tx.payment_method,
      status: tx.status,
      gatewayResponse: JSON.parse(tx.gateway_response_json || '{}'),
      verifiedAt: tx.verified_at,
      createdAt: tx.created_at,
    }));

  const consentCounts = db
    .prepare('SELECT document_slug, COUNT(*) as c FROM legal_consents GROUP BY document_slug')
    .all() as { document_slug: string; c: number }[];
  const consentMap = new Map(consentCounts.map((row) => [row.document_slug, row.c]));

  const legalDocs = db.prepare('SELECT * FROM legal_documents ORDER BY title ASC').all().map((d: any) => ({
    id: d.id,
    slug: d.slug,
    title: d.title,
    version: d.version,
    effectiveDate: d.effective_date,
    content: d.content,
    requiresConsent: Boolean(d.requires_consent),
    consentCount: consentMap.get(d.slug) || 0,
  }));

  const complianceRules = db.prepare('SELECT * FROM compliance_rules ORDER BY region ASC').all().map((r: any) => ({
    id: r.id,
    region: r.region,
    title: r.title,
    category: r.category,
    description: r.description,
    requiredDisclosures: r.required_disclosures,
    applicability: r.applicability,
    sourceUrl: r.source_url,
    effectiveDate: r.effective_date,
    reviewDate: r.review_date,
    version: r.version,
    isActive: Boolean(r.is_active),
  }));

  const tickets = db
    .prepare(
      `SELECT t.*, u.email as user_email FROM support_tickets t
       JOIN users u ON u.id = t.user_id ORDER BY t.created_at DESC`
    )
    .all()
    .map((t: any) => ({
      id: t.id,
      workspaceId: t.workspace_id,
      userEmail: t.user_email,
      subject: t.subject,
      message: t.message,
      status: t.status,
      adminReply: t.admin_reply,
      createdAt: t.created_at,
    }));

  const auditLogs = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 150').all().map((a: any) => ({
    id: a.id,
    actorId: a.actor_id,
    actorType: a.actor_type,
    action: a.action,
    targetType: a.target_type,
    targetId: a.target_id,
    details: JSON.parse(a.details_json || '{}'),
    createdAt: a.created_at,
  }));

  const aiLogs = db
    .prepare(
      `SELECT l.*, u.email as user_email
       FROM ai_usage_logs l
       LEFT JOIN users u ON u.id = l.user_id
       ORDER BY l.created_at DESC LIMIT 200`
    )
    .all()
    .map((l: any) => ({
      id: l.id,
      requestId: l.request_id || l.id,
      workspaceId: l.workspace_id,
      userId: l.user_id || '',
      userEmail: l.user_email || '',
      feature: l.feature,
      model: l.model,
      routedVia: l.routed_via || '',
      keySlot: Number(l.key_slot || 0),
      inputTokens: Number(l.input_tokens || 0),
      outputTokens: Number(l.output_tokens || 0),
      totalTokens: Number(l.total_tokens || l.estimated_tokens || 0),
      latencyMs: Number(l.latency_ms || 0),
      status: l.status,
      errorMessage: l.error_message || '',
      createdAt: l.created_at,
    }));

  const aiByFeature = db
    .prepare(
      `SELECT feature, COUNT(*) as calls,
              COALESCE(SUM(CASE WHEN total_tokens > 0 THEN total_tokens ELSE estimated_tokens END), 0) as tokens,
              COALESCE(SUM(input_tokens), 0) as inputTokens,
              COALESCE(SUM(output_tokens), 0) as outputTokens,
              SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as successes,
              SUM(CASE WHEN status != 'success' THEN 1 ELSE 0 END) as failures
       FROM ai_usage_logs GROUP BY feature ORDER BY calls DESC`
    )
    .all();

  const aiByUser = db
    .prepare(
      `SELECT COALESCE(u.email, 'System / Admin') as userEmail,
              COUNT(*) as calls,
              COALESCE(SUM(CASE WHEN l.total_tokens > 0 THEN l.total_tokens ELSE l.estimated_tokens END), 0) as totalTokens,
              SUM(CASE WHEN l.status != 'success' THEN 1 ELSE 0 END) as failures,
              MAX(l.created_at) as lastUsedAt
       FROM ai_usage_logs l
       LEFT JOIN users u ON u.id = l.user_id
       GROUP BY COALESCE(u.email, 'System / Admin')
       ORDER BY calls DESC LIMIT 50`
    )
    .all();

  const aiTimeline = db
    .prepare(
      `SELECT substr(created_at, 1, 10) as day,
              COUNT(*) as calls,
              COALESCE(SUM(CASE WHEN total_tokens > 0 THEN total_tokens ELSE estimated_tokens END), 0) as tokens,
              SUM(CASE WHEN status != 'success' THEN 1 ELSE 0 END) as failures
       FROM ai_usage_logs
       WHERE created_at >= datetime('now', '-14 days')
       GROUP BY substr(created_at, 1, 10)
       ORDER BY day ASC`
    )
    .all();

  const aiAggregate = db
    .prepare(
      `SELECT COUNT(*) as totalCalls,
              COALESCE(SUM(input_tokens), 0) as inputTokens,
              COALESCE(SUM(output_tokens), 0) as outputTokens,
              COALESCE(SUM(CASE WHEN total_tokens > 0 THEN total_tokens ELSE estimated_tokens END), 0) as totalTokens,
              SUM(CASE WHEN status != 'success' THEN 1 ELSE 0 END) as failedCalls
       FROM ai_usage_logs`
    )
    .get() as { totalCalls: number; inputTokens: number; outputTokens: number; totalTokens: number; failedCalls: number };

  const sysRow = db.prepare("SELECT value_json FROM admin_settings WHERE key = 'system_config'").get() as any;

  const totalTx = transactions.length;
  const completedTxList = transactions.filter((t) => t.status === 'completed');
  const completedTx = completedTxList.length;
  const failedTx = transactions.filter((t) => t.status === 'failed').length;
  const pendingTx = transactions.filter((t) => t.status === 'pending').length;
  const activeSubs = users.filter((u) => u.sub_status === 'active');
  const mrrBdt = activeSubs.reduce((sum, u) => sum + (Number(u.price_bdt) || 0), 0);
  const totalCollectedBdt = completedTxList.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

  const totalDeals = users.reduce((s, u) => s + (Number(u.deals_count) || 0), 0);
  const totalInvoices = users.reduce((s, u) => s + (Number(u.invoices_count) || 0), 0);
  const totalDocuments = users.reduce((s, u) => s + (Number(u.docs_count) || 0), 0);
  const totalStorageBytes = users.reduce((s, u) => s + (Number(u.storage_bytes) || 0), 0);

  const newUsers30d = (
    db.prepare("SELECT COUNT(*) as c FROM users WHERE created_at >= datetime('now', '-30 days')").get() as { c: number }
  ).c;

  const planDistribution = plans.map((pl) => {
    const planUsers = users.filter((u) => u.plan_id === pl.id);
    const activeCount = planUsers.filter((u) => u.sub_status === 'active').length;
    const trialCount = planUsers.filter((u) => u.sub_status === 'trialing').length;
    return {
      name: pl.name,
      subscribers: planUsers.length,
      activeCount,
      trialCount,
      mrrBdt: activeCount * (Number(pl.priceBdt) || 0),
    };
  });

  res.json({
    metrics: {
      totalUsers: users.length,
      activeUsers: users.filter((u) => u.status === 'active').length,
      suspendedUsers: users.filter((u) => u.status === 'suspended').length,
      newUsers30d,
      activeSubscribers: activeSubs.length,
      trialUsers: users.filter((u) => u.sub_status === 'trialing').length,
      cancelledSubscriptions: users.filter((u) => u.sub_status === 'cancelled').length,
      mrrBdt,
      totalCollectedBdt,
      paymentSuccessRate: totalTx > 0 ? Math.round((completedTx / totalTx) * 100) : 100,
      completedTransactions: completedTx,
      pendingTransactions: pendingTx,
      failedTransactions: failedTx,
      aiCallsCount: Number(aiAggregate.totalCalls || 0),
      aiTokensObserved: Number(aiAggregate.totalTokens || 0),
      aiInputTokens: Number(aiAggregate.inputTokens || 0),
      aiOutputTokens: Number(aiAggregate.outputTokens || 0),
      aiFailedCount: Number(aiAggregate.failedCalls || 0),
      totalDeals,
      totalInvoices,
      totalDocuments,
      totalStorageBytes,
      openTicketsCount: tickets.filter((t) => t.status === 'open' || t.status === 'in_progress').length,
    },
    planDistribution,
    aiByFeature,
    aiByUser,
    aiTimeline,
    users,
    plans,
    transactions,
    legalDocs,
    complianceRules,
    tickets,
    auditLogs,
    aiLogs,
    systemConfig: sysRow ? JSON.parse(sysRow.value_json) : {},
    aiConfig: getPublicAiConfig(),
  });
});

app.patch('/api/admin/users/:id', requireAdmin, (req: AuthedRequest, res) => {
  const { status, planId, extendTrialDays } = req.body;
  const user = db.prepare('SELECT id, email FROM users WHERE id = ?').get(req.params.id) as any;
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (status) {
    db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, req.params.id);
    writeAuditLog({
      actorId: req.adminEmail!,
      actorType: 'admin',
      action: status === 'suspended' ? 'user_suspended' : 'user_restored',
      targetType: 'user',
      targetId: req.params.id,
      details: { email: user.email },
    });
  }
  const ws = db.prepare('SELECT id FROM workspaces WHERE owner_id = ?').get(req.params.id) as { id: string } | undefined;
  if (ws && (planId || extendTrialDays)) {
    if (planId) {
      db.prepare("UPDATE subscriptions SET status = 'cancelled' WHERE workspace_id = ?").run(ws.id);
      db.prepare(
        "INSERT INTO subscriptions (id, workspace_id, plan_id, status, current_period_end) VALUES (?, ?, ?, 'active', datetime('now', '+30 days'))"
      ).run(uuid(), ws.id, planId);
    }
    if (extendTrialDays) {
      db.prepare(
        "UPDATE subscriptions SET trial_ends_at = datetime('now', '+' || ? || ' days'), status = 'trialing' WHERE workspace_id = ?"
      ).run(Number(extendTrialDays), ws.id);
    }
    writeAuditLog({
      actorId: req.adminEmail!,
      actorType: 'admin',
      workspaceId: ws.id,
      action: 'subscription_modified_by_admin',
      targetType: 'subscription',
      targetId: ws.id,
      details: { planId, extendTrialDays },
    });
  }
  res.json({ ok: true });
});

app.put('/api/admin/plans/:id', requireAdmin, (req: AuthedRequest, res) => {
  const {
    name,
    targetAudience,
    description,
    priceBdt,
    priceUsd,
    billingInterval,
    trialDays,
    features,
    usageLimits,
    promoBadge,
    isActive,
  } = req.body;
  db.prepare(`
    UPDATE subscription_plans SET
      name = ?, target_audience = ?, description = ?, price_bdt = ?, price_usd = ?,
      billing_interval = ?, trial_days = ?, features_json = ?, usage_limits_json = COALESCE(?, usage_limits_json), promo_badge = ?, is_active = ?
    WHERE id = ?
  `).run(
    name,
    targetAudience || '',
    description || '',
    Number(priceBdt) || 0,
    Number(priceUsd) || 0,
    billingInterval || 'monthly',
    Number(trialDays) || 14,
    JSON.stringify(features || []),
    usageLimits ? JSON.stringify(usageLimits) : null,
    promoBadge || '',
    isActive ? 1 : 0,
    req.params.id
  );
  writeAuditLog({
    actorId: req.adminEmail!,
    actorType: 'admin',
    action: 'plan_updated',
    targetType: 'subscription_plan',
    targetId: req.params.id,
    details: { name, priceBdt, priceUsd },
  });
  res.json({ ok: true });
});

app.put('/api/admin/legal/:id', requireAdmin, (req: AuthedRequest, res) => {
  const { title, version, effectiveDate, content, requiresConsent } = req.body;
  db.prepare(`
    UPDATE legal_documents SET
      title = ?, version = ?, effective_date = ?, content = ?, requires_consent = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(title, version, effectiveDate, content, requiresConsent ? 1 : 0, req.params.id);
  writeAuditLog({
    actorId: req.adminEmail!,
    actorType: 'admin',
    action: 'legal_document_published',
    targetType: 'legal_document',
    targetId: req.params.id,
    details: { title, version },
  });
  res.json({ ok: true });
});

app.post('/api/admin/compliance-rules', requireAdmin, (req: AuthedRequest, res) => {
  const { region, title, category, description, requiredDisclosures, applicability, sourceUrl } = req.body;
  if (!region || !title) {
    res.status(400).json({ error: 'Region and title are required.' });
    return;
  }
  const id = uuid();
  db.prepare(`
    INSERT INTO compliance_rules (id, region, title, category, description, required_disclosures, applicability, source_url, effective_date, review_date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, date('now'), date('now', '+180 days'))
  `).run(id, region, title, category || 'Sponsored Content', description || '', requiredDisclosures || '', applicability || '', sourceUrl || '');
  writeAuditLog({
    actorId: req.adminEmail!,
    actorType: 'admin',
    action: 'compliance_rule_added',
    targetType: 'compliance_rule',
    targetId: id,
    details: { region, title },
  });
  res.status(201).json({ id });
});

app.patch('/api/admin/compliance-rules/:id', requireAdmin, (req: AuthedRequest, res) => {
  const { isActive, title, category, description, requiredDisclosures, region, version } = req.body;
  db.prepare(`
    UPDATE compliance_rules SET
      is_active = COALESCE(?, is_active),
      title = COALESCE(?, title),
      category = COALESCE(?, category),
      description = COALESCE(?, description),
      required_disclosures = COALESCE(?, required_disclosures),
      region = COALESCE(?, region),
      version = COALESCE(?, version)
    WHERE id = ?
  `).run(
    typeof isActive === 'boolean' ? (isActive ? 1 : 0) : null,
    title ?? null,
    category ?? null,
    description ?? null,
    requiredDisclosures ?? null,
    region ?? null,
    version ?? null,
    req.params.id
  );
  writeAuditLog({
    actorId: req.adminEmail!,
    actorType: 'admin',
    action: 'compliance_rule_updated',
    targetType: 'compliance_rule',
    targetId: req.params.id,
    details: { isActive, title },
  });
  res.json({ ok: true });
});

app.delete('/api/admin/compliance-rules/:id', requireAdmin, (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM compliance_rules WHERE id = ?').run(req.params.id);
  writeAuditLog({
    actorId: req.adminEmail!,
    actorType: 'admin',
    action: 'compliance_rule_deleted',
    targetType: 'compliance_rule',
    targetId: req.params.id,
  });
  res.json({ ok: true });
});

app.get('/api/admin/ai-status', requireAdmin, (_req, res) => {
  res.json({ aiConfig: getPublicAiConfig() });
});

app.put('/api/admin/ai-config', requireAdmin, (req: AuthedRequest, res) => {
  try {
    const updated = updateAdminAiSettings(req.body || {});
    writeAuditLog({
      actorId: req.adminEmail!,
      actorType: 'admin',
      action: 'freellmapi_settings_updated',
      targetType: 'admin_settings',
      details: {
        baseUrl: updated.baseUrl,
        model: updated.model,
        key1Configured: updated.key1Configured,
        key1Enabled: updated.key1Enabled,
        key2Configured: updated.key2Configured,
        key2Enabled: updated.key2Enabled,
      },
    });
    res.json({ ok: true, aiConfig: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Invalid AI configuration.' });
  }
});

app.post('/api/admin/ai-test', requireAdmin, async (req: AuthedRequest, res) => {
  const result = await testFreeLlmConnection();
  writeAuditLog({
    actorId: req.adminEmail!,
    actorType: 'admin',
    action: 'freellmapi_connection_tested',
    targetType: 'admin_settings',
    details: { ok: result.ok, status: result.config.lastConnectionStatus },
  });
  res.json(result);
});

app.put('/api/admin/settings', requireAdmin, (req: AuthedRequest, res) => {
  const { systemConfig, aiConfig } = req.body;
  if (systemConfig) {
    db.prepare("INSERT OR REPLACE INTO admin_settings (key, value_json, updated_at) VALUES ('system_config', ?, datetime('now'))").run(
      JSON.stringify(systemConfig)
    );
  }
  if (aiConfig) {
    updateAdminAiSettings(aiConfig);
  }
  writeAuditLog({
    actorId: req.adminEmail!,
    actorType: 'admin',
    action: 'system_settings_updated',
    targetType: 'admin_settings',
  });
  res.json({ ok: true });
});

app.patch('/api/admin/tickets/:id', requireAdmin, (req: AuthedRequest, res) => {
  const { status, adminReply } = req.body;
  db.prepare('UPDATE support_tickets SET status = COALESCE(?, status), admin_reply = COALESCE(?, admin_reply) WHERE id = ?').run(
    status ?? null,
    adminReply ?? null,
    req.params.id
  );
  writeAuditLog({
    actorId: req.adminEmail!,
    actorType: 'admin',
    action: 'support_ticket_updated',
    targetType: 'support_ticket',
    targetId: req.params.id,
    details: { status },
  });
  res.json({ ok: true });
});

// ---------- SERVER SETUP (VITE IN DEV, DIST IN PROD) ----------
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kordia server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
