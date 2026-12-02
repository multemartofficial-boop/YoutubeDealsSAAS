import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'kordia.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function uuid(): string {
  return crypto.randomUUID();
}

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL DEFAULT '',
      business_name TEXT NOT NULL DEFAULT '',
      country TEXT NOT NULL DEFAULT 'Bangladesh',
      timezone TEXT NOT NULL DEFAULT 'Asia/Dhaka',
      preferred_language TEXT NOT NULL DEFAULT 'en',
      creator_type TEXT NOT NULL DEFAULT 'YouTuber',
      platforms_json TEXT NOT NULL DEFAULT '[]',
      audience_size TEXT NOT NULL DEFAULT '',
      business_goals_json TEXT NOT NULL DEFAULT '[]',
      currency_preference TEXT NOT NULL DEFAULT 'BDT',
      onboarding_completed INTEGER NOT NULL DEFAULT 0,
      email_verified INTEGER NOT NULL DEFAULT 1,
      token_version INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      default_currency TEXT NOT NULL DEFAULT 'BDT',
      business_address TEXT NOT NULL DEFAULT '',
      tax_id TEXT NOT NULL DEFAULT '',
      payment_instructions TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS workspace_members (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL DEFAULT 'owner',
      UNIQUE(workspace_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS subscription_plans (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      target_audience TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      price_bdt REAL NOT NULL DEFAULT 0,
      price_usd REAL NOT NULL DEFAULT 0,
      billing_interval TEXT NOT NULL DEFAULT 'monthly',
      trial_days INTEGER NOT NULL DEFAULT 14,
      features_json TEXT NOT NULL DEFAULT '[]',
      usage_limits_json TEXT NOT NULL DEFAULT '{}',
      promo_badge TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      plan_id TEXT NOT NULL REFERENCES subscription_plans(id),
      status TEXT NOT NULL DEFAULT 'trialing',
      trial_ends_at TEXT,
      current_period_end TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payment_transactions (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      subscription_id TEXT,
      plan_id TEXT,
      provider TEXT NOT NULL DEFAULT 'uddoktapay',
      reference_id TEXT UNIQUE NOT NULL,
      gateway_invoice_id TEXT,
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'BDT',
      payment_method TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      gateway_response_json TEXT NOT NULL DEFAULT '{}',
      verified_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS brands (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      website TEXT NOT NULL DEFAULT '',
      industry TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      contact_history_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS brand_contacts (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      brand_id TEXT NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      is_primary INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS deals (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      brand_id TEXT REFERENCES brands(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      campaign_name TEXT NOT NULL DEFAULT '',
      platform TEXT NOT NULL DEFAULT 'YouTube',
      stage TEXT NOT NULL DEFAULT 'Lead',
      compensation REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'BDT',
      deadline TEXT NOT NULL DEFAULT '',
      payment_terms TEXT NOT NULL DEFAULT 'Net 15',
      exclusivity_terms TEXT NOT NULL DEFAULT '',
      usage_rights_summary TEXT NOT NULL DEFAULT '',
      disclosure_requirements TEXT NOT NULL DEFAULT '',
      revision_limit INTEGER NOT NULL DEFAULT 2,
      notes TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'manual',
      archived INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS deal_activities (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
      action_type TEXT NOT NULL,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contracts (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      deal_id TEXT REFERENCES deals(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      file_name TEXT NOT NULL DEFAULT '',
      raw_text TEXT NOT NULL DEFAULT '',
      extracted_terms_json TEXT NOT NULL DEFAULT '{}',
      uncertain_fields_json TEXT NOT NULL DEFAULT '[]',
      review_status TEXT NOT NULL DEFAULT 'pending_review',
      approved_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contract_obligations (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      contract_id TEXT NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
      deal_id TEXT REFERENCES deals(id) ON DELETE SET NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      due_date TEXT NOT NULL DEFAULT '',
      is_uncertain INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending'
    );

    CREATE TABLE IF NOT EXISTS deliverables (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      deliverable_type TEXT NOT NULL DEFAULT 'YouTube video',
      platform TEXT NOT NULL DEFAULT 'YouTube',
      due_date TEXT NOT NULL DEFAULT '',
      content_url TEXT NOT NULL DEFAULT '',
      submission_status TEXT NOT NULL DEFAULT 'planned',
      approval_status TEXT NOT NULL DEFAULT 'pending',
      revision_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS revisions (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      deliverable_id TEXT NOT NULL REFERENCES deliverables(id) ON DELETE CASCADE,
      deal_id TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
      round_number INTEGER NOT NULL DEFAULT 1,
      feedback TEXT NOT NULL,
      reference_url TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      deal_id TEXT REFERENCES deals(id) ON DELETE SET NULL,
      brand_id TEXT REFERENCES brands(id) ON DELETE SET NULL,
      invoice_number TEXT NOT NULL,
      creator_business_name TEXT NOT NULL DEFAULT '',
      creator_email TEXT NOT NULL DEFAULT '',
      brand_name TEXT NOT NULL DEFAULT '',
      brand_email TEXT NOT NULL DEFAULT '',
      currency TEXT NOT NULL DEFAULT 'BDT',
      subtotal REAL NOT NULL DEFAULT 0,
      tax_label TEXT NOT NULL DEFAULT 'VAT/Tax',
      tax_rate REAL NOT NULL DEFAULT 0,
      tax_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      due_date TEXT NOT NULL DEFAULT '',
      payment_terms TEXT NOT NULL DEFAULT 'Net 15',
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Draft',
      paid_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(workspace_id, invoice_number)
    );

    CREATE TABLE IF NOT EXISTS invoice_items (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      description TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 1,
      unit_price REAL NOT NULL DEFAULT 0,
      line_total REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      invoice_id TEXT REFERENCES invoices(id) ON DELETE SET NULL,
      deal_id TEXT REFERENCES deals(id) ON DELETE SET NULL,
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'BDT',
      payment_method TEXT NOT NULL,
      transaction_reference TEXT NOT NULL,
      received_date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      deal_id TEXT REFERENCES deals(id) ON DELETE SET NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'BDT',
      expense_date TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'manual',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS rate_cards (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      platform TEXT NOT NULL,
      deliverable_type TEXT NOT NULL,
      base_rate REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'BDT',
      turnaround_days INTEGER NOT NULL DEFAULT 7,
      notes TEXT NOT NULL DEFAULT '',
      is_bundle INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS compliance_rules (
      id TEXT PRIMARY KEY,
      region TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      required_disclosures TEXT NOT NULL,
      applicability TEXT NOT NULL,
      source_url TEXT NOT NULL DEFAULT '',
      effective_date TEXT NOT NULL DEFAULT '',
      review_date TEXT NOT NULL DEFAULT '',
      version TEXT NOT NULL DEFAULT '1.0',
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS brand_guidelines (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      brand_id TEXT REFERENCES brands(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      raw_text TEXT NOT NULL DEFAULT '',
      prohibited_words_json TEXT NOT NULL DEFAULT '[]',
      required_phrases_json TEXT NOT NULL DEFAULT '[]',
      mandatory_disclosures_json TEXT NOT NULL DEFAULT '[]',
      visual_requirements TEXT NOT NULL DEFAULT '',
      content_restrictions TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS compliance_checks (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      deal_id TEXT REFERENCES deals(id) ON DELETE SET NULL,
      guideline_id TEXT REFERENCES brand_guidelines(id) ON DELETE SET NULL,
      content_type TEXT NOT NULL,
      platform TEXT NOT NULL,
      region TEXT NOT NULL,
      submitted_text TEXT NOT NULL DEFAULT '',
      ai_disclosure_classification TEXT NOT NULL DEFAULT 'ordinary_editing',
      findings_json TEXT NOT NULL DEFAULT '[]',
      review_label TEXT NOT NULL DEFAULT 'Needs Review',
      decision_notes TEXT NOT NULL DEFAULT '',
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS usage_rights (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      deal_id TEXT REFERENCES deals(id) ON DELETE CASCADE,
      content_title TEXT NOT NULL,
      ownership TEXT NOT NULL DEFAULT 'Creator Retains Ownership',
      license_start TEXT NOT NULL DEFAULT '',
      license_end TEXT NOT NULL DEFAULT '',
      territory TEXT NOT NULL DEFAULT 'Worldwide',
      platform TEXT NOT NULL DEFAULT 'All Platforms',
      organic_rights INTEGER NOT NULL DEFAULT 1,
      paid_ad_rights INTEGER NOT NULL DEFAULT 0,
      exclusivity TEXT NOT NULL DEFAULT 'None',
      whitelisting_permitted INTEGER NOT NULL DEFAULT 0,
      renewal_terms TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS automations (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      rule_type TEXT NOT NULL,
      label TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      days_before INTEGER NOT NULL DEFAULT 3,
      in_app_enabled INTEGER NOT NULL DEFAULT 1,
      email_enabled INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      deal_id TEXT REFERENCES deals(id) ON DELETE SET NULL,
      dedupe_key TEXT,
      title TEXT NOT NULL,
      why_it_matters TEXT NOT NULL,
      next_action TEXT NOT NULL,
      link_module TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'info',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(workspace_id, dedupe_key)
    );

    CREATE TABLE IF NOT EXISTS uploaded_documents (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      deal_id TEXT REFERENCES deals(id) ON DELETE SET NULL,
      brand_id TEXT REFERENCES brands(id) ON DELETE SET NULL,
      file_name TEXT NOT NULL,
      file_type TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      category TEXT NOT NULL DEFAULT 'general',
      content_preview TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS legal_documents (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      version TEXT NOT NULL DEFAULT '1.0',
      effective_date TEXT NOT NULL DEFAULT '2026-01-01',
      content TEXT NOT NULL,
      requires_consent INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS legal_consents (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      document_slug TEXT NOT NULL,
      document_version TEXT NOT NULL,
      consent_type TEXT NOT NULL DEFAULT 'registration',
      accepted_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_usage_logs (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL DEFAULT '',
      workspace_id TEXT,
      user_id TEXT,
      feature TEXT NOT NULL,
      model TEXT NOT NULL,
      routed_via TEXT NOT NULL DEFAULT '',
      key_slot INTEGER NOT NULL DEFAULT 0,
      input_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      total_tokens INTEGER NOT NULL DEFAULT 0,
      estimated_tokens INTEGER NOT NULL DEFAULT 0,
      latency_ms INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      error_message TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS auth_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL,
      token_type TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_auth_tokens_hash ON auth_tokens(token_hash);

    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      admin_reply TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL,
      actor_type TEXT NOT NULL,
      workspace_id TEXT,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL DEFAULT '',
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const ensureColumn = (table: string, column: string, definition: string) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  };

  ensureColumn('users', 'token_version', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('ai_usage_logs', 'request_id', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('ai_usage_logs', 'user_id', 'TEXT');
  ensureColumn('ai_usage_logs', 'routed_via', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('ai_usage_logs', 'key_slot', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('ai_usage_logs', 'input_tokens', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('ai_usage_logs', 'output_tokens', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('ai_usage_logs', 'total_tokens', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('ai_usage_logs', 'latency_ms', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('ai_usage_logs', 'error_message', "TEXT NOT NULL DEFAULT ''");
}

export function seedDefaults(): void {
  const plansCount = (db.prepare('SELECT COUNT(*) as c FROM subscription_plans').get() as { c: number }).c;
  if (plansCount === 0) {
    const insertPlan = db.prepare(`
      INSERT INTO subscription_plans
      (id, code, name, target_audience, description, price_bdt, price_usd, billing_interval, trial_days, features_json, usage_limits_json, promo_badge, is_active, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);
    insertPlan.run(
      uuid(),
      'starter',
      'Starter',
      'For emerging creators',
      'Essential brand deal pipeline, CRM, and invoicing to organize your first sponsorships.',
      0,
      0,
      'monthly',
      14,
      JSON.stringify([
        'Up to 5 active brand deals',
        'Brand CRM & contact directory',
        'Deliverable & deadline tracker',
        'Invoice builder with PDF export',
      ]),
      JSON.stringify({ max_active_deals: 5, ai_extractions_per_month: 3, team_seats: 1 }),
      '',
      1
    );
    insertPlan.run(
      uuid(),
      'pro',
      'Pro',
      'For full-time independent creators',
      'Complete Brand Deal Operations, AI Deal & Contract extraction, Compliance Center, and Revenue Analytics.',
      1490,
      14,
      'monthly',
      14,
      JSON.stringify([
        'Unlimited active brand deals',
        'AI Deal Inbox & Contract Term Extraction',
        'Compliance & Sponsored Disclosure Center',
        'Usage Rights & Expiry Alerts',
        'Payment Tracking & Profit Analytics',
      ]),
      JSON.stringify({ max_active_deals: 999, ai_extractions_per_month: 100, team_seats: 2 }),
      'Most Popular',
      2
    );
    insertPlan.run(
      uuid(),
      'studio',
      'Studio',
      'For creator teams & talent agencies',
      'Multi-workspace agency operations, advanced reporting, custom rate cards, and priority support.',
      4490,
      39,
      'monthly',
      14,
      JSON.stringify([
        'Multiple workspaces & up to 10 team members',
        'Unlimited AI contract & compliance reviews',
        'Multi-currency BDT/USD/EUR/GBP reporting',
        'Dedicated rate card & PDF business reports',
        'Priority support ticket SLA',
      ]),
      JSON.stringify({ max_active_deals: 9999, ai_extractions_per_month: 500, team_seats: 10 }),
      'Agency Ready',
      3
    );
  }

  const rulesCount = (db.prepare('SELECT COUNT(*) as c FROM compliance_rules').get() as { c: number }).c;
  if (rulesCount === 0) {
    const insertRule = db.prepare(`
      INSERT INTO compliance_rules
      (id, region, title, category, description, required_disclosures, applicability, source_url, effective_date, review_date, version, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '1.0', 1)
    `);
    insertRule.run(
      uuid(),
      'Bangladesh',
      'Bangladesh Digital Advertising & Consumer Transparency Checklist',
      'Sponsored Content',
      'Creators promoting paid products, endorsements, or affiliate offers to audiences in Bangladesh should state the commercial relationship clearly in plain English or Bengali.',
      'Include clear labels such as "Paid Partnership", "#Sponsored", or "বিজ্ঞাপন / স্পন্সরড" at the start of captions and verbally in video.',
      'Paid collaborations, gifted products, and affiliate links targeting Bangladesh audiences.',
      'https://dncrp.gov.bd/',
      '2025-01-01',
      '2026-12-01'
    );
    insertRule.run(
      uuid(),
      'United States',
      'FTC Endorsement Guides — Material Connection Disclosure',
      'Sponsored Content',
      'Requires clear and conspicuous disclosure whenever there is a financial, employment, personal, or gifted-product connection between an endorser and a brand.',
      'Use unambiguous language like "#Ad", "#Sponsored", or "Paid partnership with [Brand]" before the "more" fold.',
      'Creators targeting US consumers across YouTube, Instagram, TikTok, podcasts, and blogs.',
      'https://www.ftc.gov/business-guidance/resources/disclosures-101-social-media-influencers',
      '2023-06-29',
      '2026-10-01'
    );
    insertRule.run(
      uuid(),
      'United Kingdom',
      'ASA / CMA Influencer Marketing Disclosure Guidance',
      'Sponsored Content',
      'Paid ads and gifted items where the brand has editorial control must be immediately recognizable as marketing communications.',
      'Place "Ad" prominently at the beginning of the title, thumbnail, or first line of caption.',
      'UK audiences and UK-registered brand campaigns.',
      'https://www.asa.org.uk/resource/influencers-guide.html',
      '2023-03-01',
      '2026-09-15'
    );
    insertRule.run(
      uuid(),
      'European Union',
      'EU Unfair Commercial Practices & Digital Services Transparency',
      'AI & Sponsored Content',
      'Requires clear commercial intent labeling and transparency around synthetic or manipulated audiovisual media on major platforms.',
      'Enable platform native paid-partnership toggles and label realistic AI-generated/synthetic scenes where platform rules require.',
      'EU member state audiences.',
      'https://digital-strategy.ec.europa.eu/',
      '2024-08-01',
      '2026-11-01'
    );
  }

  const legalCount = (db.prepare('SELECT COUNT(*) as c FROM legal_documents').get() as { c: number }).c;
  if (legalCount === 0) {
    const legalSeed: [string, string, number, string][] = [
      [
        'terms-of-service',
        'Terms of Service',
        1,
        `IMPORTANT NOTICE: This template requires formal review by qualified legal counsel prior to public commercial launch.\n\n1. Software Service Scope\nKordia provides a cloud software workspace for organizing brand sponsorships, contracts, deliverables, invoices, and informational compliance checklists. Kordia is a software service and is not a law firm, accounting firm, tax advisor, or payment escrow bank.\n\n2. Account & Workspace Responsibilities\nYou are responsible for maintaining the confidentiality of your login credentials, ensuring accurate brand and tax fields on invoices you issue, and reviewing all extracted data before relying on it.\n\n3. Subscriptions, Billing & Cancellation\nPaid plans renew according to the selected billing interval unless cancelled prior to the renewal date. Subscriptions activate only after server-side payment verification.\n\n4. Limitation of Liability\nTo the maximum extent permitted by applicable law, Kordia is provided "as is" without warranties of legal compliance or uninterrupted availability.`
      ],
      [
        'privacy-policy',
        'Privacy Policy',
        1,
        `IMPORTANT NOTICE: Requires qualified legal review before commercial launch.\n\n1. Data We Collect\nWe store the account profile, workspace configuration, brand records, deals, contracts, deliverables, invoices, and payment logs you enter into the workspace.\n\n2. Workspace Isolation\nYour workspace data is isolated per authorized workspace member. Payment credentials are processed exclusively server-side through configured payment gateways such as UddoktaPay.\n\n3. Data Retention & Deletion\nYou may export or request deletion of your workspace data through Settings or support channels.`
      ],
      [
        'refund-policy',
        'Refund and Cancellation Policy',
        0,
        `IMPORTANT NOTICE: Requires qualified legal review before commercial launch.\n\nCreators may cancel recurring subscriptions at any time from Billing Settings. Verified duplicate charges or technical billing errors may be reviewed for refund via Support within 14 days of transaction confirmation.`
      ],
      [
        'cookie-policy',
        'Cookie Policy',
        0,
        `IMPORTANT NOTICE: Requires qualified legal review before commercial launch.\n\nKordia uses minimal session state strictly required for authentication continuity and user language preference (English / Bengali). No third-party ad-tracking cookies are injected.`
      ],
      [
        'acceptable-use-policy',
        'Acceptable Use Policy',
        0,
        `IMPORTANT NOTICE: Requires qualified legal review before commercial launch.\n\nUsers may not upload unlawful content, attempt unauthorized cross-workspace access, abuse AI extraction endpoints, or forge payment confirmations.`
      ],
      [
        'ai-usage-policy',
        'AI Usage and Limitations Policy',
        0,
        `IMPORTANT NOTICE: Requires qualified legal review before commercial launch.\n\nAI features (Deal Inbox extraction, Contract term identification, and Compliance assessment) use server-side language models solely as drafting and review aids. AI outputs may omit clauses or misinterpret context. Users must manually review and approve all extracted terms before saving or acting on them.`
      ],
      [
        'compliance-disclaimer',
        'Compliance Disclaimer',
        1,
        `IMPORTANT NOTICE: Compliance checks are informational tools and do not constitute legal advice or guarantee compliance with any law or platform policy.\n\nCreators remain solely responsible for verifying disclosure rules, tax obligations, and contractual terms with qualified legal or financial professionals in their jurisdiction.`
      ],
      [
        'data-processing',
        'Data Processing Information',
        0,
        `IMPORTANT NOTICE: Requires qualified legal review before commercial launch.\n\nUploaded contracts and brand guidelines are stored within your workspace scope and transmitted over encrypted connections solely when you explicitly trigger server-side AI extraction.`
      ],
      [
        'intellectual-property',
        'Intellectual Property Policy',
        0,
        `IMPORTANT NOTICE: Requires qualified legal review before commercial launch.\n\nCreators retain full ownership of all uploaded scripts, contracts, rate cards, and deliverable metadata. Kordia claims no ownership over creator commercial assets.`
      ],
      [
        'security-information',
        'Security Information',
        0,
        `IMPORTANT NOTICE: Do not interpret this summary as a third-party certification (such as SOC 2 or ISO 27001).\n\nKordia enforces server-side password hashing (scrypt), parameterized database queries, workspace-scoped authorization checks, and server-side API key isolation for AI and payment gateway calls.`
      ],
    ];
    const stmt = db.prepare(`
      INSERT INTO legal_documents (id, slug, title, version, effective_date, content, requires_consent)
      VALUES (?, ?, ?, '1.0', '2026-12-01', ?, ?)
    `);
    for (const [slug, title, reqConsent, content] of legalSeed) {
      stmt.run(uuid(), slug, title, content, reqConsent);
    }
  }

  const sysCount = (db.prepare('SELECT COUNT(*) as c FROM admin_settings').get() as { c: number }).c;
  if (sysCount === 0) {
    const defaultSystemConfig = {
      brandName: 'Kordia',
      tagline: 'Run Your Creator Business. Not Just Your Content.',
      primaryColor: '#06382D',
      accentColor: '#A5E52D',
      supportEmail: 'support@kordia.app',
      defaultLanguage: 'en',
      maintenanceMode: false,
      registrationOpen: true,
      announcementBanner: '',
      heroHeadline: 'Your Creator Business. Under Control.',
      heroSubheadline: 'Manage brand partnerships, contracts, compliance, deliverables and revenue — all from one intelligent workspace.',
      primaryCtaLabel: 'Start Free',
      secondaryCtaLabel: 'Explore Platform',
      faqs: [
        {
          question: 'What is Kordia?',
          answer: 'Kordia is a unified Creator Business Operating System combining Brand Deal Operations, Compliance Intelligence, and Creator Business Intelligence in one workspace.',
        },
        {
          question: 'Who should use it?',
          answer: 'Independent YouTubers, Instagram & TikTok creators, UGC creators, podcasters, educators, and creator talent agencies who want organized sponsorships and reliable payment tracking.',
        },
        {
          question: 'Is it suitable for small or new creators?',
          answer: 'Yes. The Starter plan is free and adapts the dashboard to guide you step by step—from adding your first brand to sending your first invoice.',
        },
        {
          question: 'How does AI deal extraction work?',
          answer: 'Paste a sponsorship email or contract text into the AI Deal Inbox. Kordia extracts brand name, compensation, deliverables, and deadlines into an editable review screen—nothing is saved until you approve it.',
        },
        {
          question: 'Does Kordia provide legal advice?',
          answer: 'No. Contract term extraction and Compliance Center checks are informational tools only and do not constitute legal advice or guarantee compliance with any law or platform policy.',
        },
        {
          question: 'How does compliance checking work?',
          answer: 'Select a deal, platform, and target country (including Bangladesh, US, UK, or EU), then check your script or caption against sponsored disclosure checklists, AI-content rules, and brand guidelines.',
        },
        {
          question: 'Can I manage multiple brands and currencies?',
          answer: 'Yes. Reuse brand profiles across campaigns, store multiple contacts per brand, and track deals in BDT, USD, EUR, or GBP.',
        },
        {
          question: 'How do payments and Bangladeshi subscriptions work?',
          answer: 'Subscriptions support Bangladesh payment methods via UddoktaPay with server-side transaction verification. For brand payouts, Kordia tracks invoices and records confirmed payments.',
        },
        {
          question: 'Can I cancel my subscription?',
          answer: 'Yes, you can cancel or switch plans anytime from Billing Settings.',
        },
        {
          question: 'Is my data secure?',
          answer: 'Workspaces are strictly isolated per authorized user, passwords are salted and hashed with scrypt, and API keys for AI and payments stay exclusively on the server.',
        },
      ],
    };
    db.prepare('INSERT INTO admin_settings (key, value_json) VALUES (?, ?)').run(
      'system_config',
      JSON.stringify(defaultSystemConfig)
    );
    db.prepare('INSERT INTO admin_settings (key, value_json) VALUES (?, ?)').run(
      'ai_config',
      JSON.stringify({
        provider: 'FreeLLMAPI',
        baseUrl: (process.env.FREELMAPI_BASE_URL || 'https://freellmapi.com/v1').replace(/\/+$/, ''),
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
      })
    );
  } else {
    const existingAi = db.prepare("SELECT value_json FROM admin_settings WHERE key = 'ai_config'").get() as
      | { value_json: string }
      | undefined;
    if (existingAi) {
      try {
        const parsedAi = JSON.parse(existingAi.value_json);
        if (parsedAi.provider !== 'FreeLLMAPI') {
          db.prepare("UPDATE admin_settings SET value_json = ?, updated_at = datetime('now') WHERE key = 'ai_config'").run(
            JSON.stringify({
              provider: 'FreeLLMAPI',
              baseUrl: (process.env.FREELMAPI_BASE_URL || 'https://freellmapi.com/v1').replace(/\/+$/, ''),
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
              extractionEnabled: parsedAi.extractionEnabled !== false,
              complianceEnabled: parsedAi.complianceEnabled !== false,
              assistantEnabled: true,
              extractionInstructions:
                parsedAi.extractionInstructions ||
                'Extract sponsorship terms conservatively and list missing or ambiguous items in uncertainFields.',
              complianceInstructions:
                parsedAi.complianceInstructions ||
                'Assess disclosure clarity objectively without claiming guaranteed legal compliance.',
              lastConnectionStatus: 'unconfigured',
              lastConnectionAt: null,
              lastConnectionMessage: 'No FreeLLMAPI key configured yet.',
              discoveredModels: ['auto', 'auto:smart', 'auto:fast', 'auto:reliable', 'auto:balanced'],
              lastModelsSyncAt: null,
              providerUsageSnapshot: null,
              providerUsageSupported: null,
              lastUsageSyncAt: null,
            })
          );
        }
      } catch {
        // Ignore invalid JSON
      }
    }
  }

  cleanupSeededDemoData();
}

export function cleanupSeededDemoData(): void {
  const demoUser = db.prepare("SELECT id FROM users WHERE email = 'demo@kordia.app'").get() as
    | { id: string }
    | undefined;
  if (demoUser) {
    db.prepare('DELETE FROM users WHERE id = ?').run(demoUser.id);
  }
}

export function createDefaultAutomationsForWorkspace(workspaceId: string): void {
  const autoSeed: [string, string, number][] = [
    ['deadline_approaching', 'Deliverable or deal deadline approaching', 5],
    ['invoice_overdue', 'Invoice overdue or payment due soon', 3],
    ['usage_rights_expiring', 'Content usage license expiring soon', 14],
    ['revision_requested', 'Brand requested deliverable revision', 0],
    ['contract_awaiting_review', 'Contract uploaded and awaiting review', 0],
  ];
  const stmt = db.prepare(`
    INSERT INTO automations (id, workspace_id, rule_type, label, enabled, days_before, in_app_enabled, email_enabled)
    VALUES (?, ?, ?, ?, 1, ?, 1, 0)
  `);
  for (const [rt, lbl, days] of autoSeed) {
    stmt.run(uuid(), workspaceId, rt, lbl, days);
  }
}

export function writeAuditLog(params: {
  actorId: string;
  actorType: 'creator' | 'admin' | 'system';
  workspaceId?: string | null;
  action: string;
  targetType: string;
  targetId?: string;
  details?: Record<string, unknown>;
}): void {
  db.prepare(`
    INSERT INTO audit_logs (id, actor_id, actor_type, workspace_id, action, target_type, target_id, details_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    uuid(),
    params.actorId,
    params.actorType,
    params.workspaceId ?? null,
    params.action,
    params.targetType,
    params.targetId ?? '',
    JSON.stringify(params.details ?? {})
  );
}
