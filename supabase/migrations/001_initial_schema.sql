-- Kordia Creator Business Operating System
-- Complete Supabase PostgreSQL Schema & Row Level Security (RLS) Policies
-- Run in Supabase SQL Editor or via `supabase db push`

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Profiles & Workspaces
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL DEFAULT '',
  business_name TEXT DEFAULT '',
  country TEXT DEFAULT 'Bangladesh',
  timezone TEXT DEFAULT 'Asia/Dhaka',
  preferred_language TEXT DEFAULT 'en' CHECK (preferred_language IN ('en', 'bn')),
  creator_type TEXT DEFAULT 'YouTuber',
  platforms JSONB DEFAULT '[]'::jsonb,
  audience_size TEXT DEFAULT '',
  business_goals JSONB DEFAULT '[]'::jsonb,
  currency_preference TEXT DEFAULT 'BDT',
  onboarding_completed BOOLEAN DEFAULT FALSE,
  email_verified BOOLEAN DEFAULT FALSE,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS creator_workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT UNIQUE,
  default_currency TEXT DEFAULT 'BDT',
  business_address TEXT DEFAULT '',
  tax_id TEXT DEFAULT '',
  payment_instructions TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workspace_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'admin', 'editor', 'viewer')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(workspace_id, user_id)
);

-- 2. Subscription Plans & Billing
CREATE TABLE IF NOT EXISTS subscription_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  target_audience TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  price_bdt NUMERIC(12,2) NOT NULL DEFAULT 0,
  price_usd NUMERIC(12,2) NOT NULL DEFAULT 0,
  billing_interval TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_interval IN ('monthly', 'annual')),
  trial_days INTEGER NOT NULL DEFAULT 14,
  features JSONB NOT NULL DEFAULT '[]'::jsonb,
  usage_limits JSONB NOT NULL DEFAULT '{}'::jsonb,
  promo_badge TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES subscription_plans(id),
  status TEXT NOT NULL DEFAULT 'trialing' CHECK (status IN ('trialing', 'pending_payment', 'active', 'past_due', 'cancelled', 'expired')),
  trial_ends_at TIMESTAMPTZ,
  current_period_start TIMESTAMPTZ DEFAULT NOW(),
  current_period_end TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payment_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  subscription_id UUID REFERENCES subscriptions(id) ON DELETE SET NULL,
  plan_id UUID REFERENCES subscription_plans(id) ON DELETE SET NULL,
  provider TEXT NOT NULL DEFAULT 'uddoktapay',
  reference_id TEXT UNIQUE NOT NULL,
  gateway_invoice_id TEXT,
  amount NUMERIC(12,2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'BDT',
  payment_method TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed', 'cancelled', 'refunded')),
  gateway_response JSONB DEFAULT '{}'::jsonb,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Brands & Contacts
CREATE TABLE IF NOT EXISTS brands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  website TEXT DEFAULT '',
  industry TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  contact_history JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS brand_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  brand_id UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT DEFAULT '',
  email TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  is_primary BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Deals & Activities
CREATE TABLE IF NOT EXISTS deals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  brand_id UUID REFERENCES brands(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  campaign_name TEXT DEFAULT '',
  platform TEXT DEFAULT 'YouTube',
  stage TEXT NOT NULL DEFAULT 'Lead' CHECK (stage IN (
    'Lead', 'Negotiation', 'Confirmed', 'In Production',
    'Submitted', 'Revision Requested', 'Approved', 'Invoiced', 'Paid', 'Cancelled'
  )),
  compensation NUMERIC(12,2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'BDT',
  deadline DATE,
  payment_terms TEXT DEFAULT 'Net 15',
  exclusivity_terms TEXT DEFAULT '',
  usage_rights_summary TEXT DEFAULT '',
  disclosure_requirements TEXT DEFAULT '',
  revision_limit INTEGER DEFAULT 2,
  notes TEXT DEFAULT '',
  source TEXT DEFAULT 'manual',
  archived BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS deal_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  deal_id UUID NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  action_type TEXT NOT NULL,
  summary TEXT NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Contracts & Obligations
CREATE TABLE IF NOT EXISTS contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  deal_id UUID REFERENCES deals(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  file_name TEXT DEFAULT '',
  file_url TEXT DEFAULT '',
  raw_text TEXT DEFAULT '',
  extracted_terms JSONB DEFAULT '{}'::jsonb,
  uncertain_fields JSONB DEFAULT '[]'::jsonb,
  review_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (review_status IN ('pending_review', 'approved', 'needs_clarification')),
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS contract_obligations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  contract_id UUID NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  deal_id UUID REFERENCES deals(id) ON DELETE SET NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  due_date DATE,
  is_uncertain BOOLEAN DEFAULT FALSE,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'waived')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. Deliverables & Revisions
CREATE TABLE IF NOT EXISTS deliverables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  deal_id UUID NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  deliverable_type TEXT NOT NULL DEFAULT 'YouTube video',
  platform TEXT NOT NULL DEFAULT 'YouTube',
  due_date DATE,
  content_url TEXT DEFAULT '',
  submission_status TEXT NOT NULL DEFAULT 'planned' CHECK (submission_status IN ('planned', 'in_progress', 'submitted', 'revision_requested', 'approved')),
  approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'changes_requested')),
  revision_notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS revisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  deliverable_id UUID NOT NULL REFERENCES deliverables(id) ON DELETE CASCADE,
  deal_id UUID NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL DEFAULT 1,
  feedback TEXT NOT NULL,
  reference_url TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'completed', 'approved')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- 7. Invoices, Payments, Expenses, Rate Cards
CREATE TABLE IF NOT EXISTS invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  deal_id UUID REFERENCES deals(id) ON DELETE SET NULL,
  brand_id UUID REFERENCES brands(id) ON DELETE SET NULL,
  invoice_number TEXT NOT NULL,
  creator_business_name TEXT NOT NULL DEFAULT '',
  creator_email TEXT NOT NULL DEFAULT '',
  brand_name TEXT NOT NULL DEFAULT '',
  brand_email TEXT NOT NULL DEFAULT '',
  currency TEXT NOT NULL DEFAULT 'BDT',
  subtotal NUMERIC(12,2) NOT NULL DEFAULT 0,
  tax_label TEXT DEFAULT 'VAT/Tax',
  tax_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  due_date DATE,
  payment_terms TEXT DEFAULT 'Net 15',
  notes TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Sent', 'Awaiting Payment', 'Overdue', 'Paid', 'Cancelled')),
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(workspace_id, invoice_number)
);

CREATE TABLE IF NOT EXISTS invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  quantity NUMERIC(10,2) NOT NULL DEFAULT 1,
  unit_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  line_total NUMERIC(12,2) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  invoice_id UUID REFERENCES invoices(id) ON DELETE SET NULL,
  deal_id UUID REFERENCES deals(id) ON DELETE SET NULL,
  amount NUMERIC(12,2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'BDT',
  payment_method TEXT NOT NULL,
  transaction_reference TEXT NOT NULL,
  received_date DATE NOT NULL,
  notes TEXT DEFAULT '',
  confirmed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  deal_id UUID REFERENCES deals(id) ON DELETE SET NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'BDT',
  expense_date DATE NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rate_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  platform TEXT NOT NULL,
  deliverable_type TEXT NOT NULL,
  base_rate NUMERIC(12,2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'BDT',
  turnaround_days INTEGER DEFAULT 7,
  notes TEXT DEFAULT '',
  is_bundle BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. Compliance Intelligence
CREATE TABLE IF NOT EXISTS compliance_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  region TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  required_disclosures TEXT NOT NULL,
  applicability TEXT NOT NULL,
  source_url TEXT DEFAULT '',
  effective_date DATE,
  review_date DATE,
  version TEXT DEFAULT '1.0',
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS brand_guidelines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  brand_id UUID REFERENCES brands(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  raw_text TEXT DEFAULT '',
  prohibited_words JSONB DEFAULT '[]'::jsonb,
  required_phrases JSONB DEFAULT '[]'::jsonb,
  mandatory_disclosures JSONB DEFAULT '[]'::jsonb,
  visual_requirements TEXT DEFAULT '',
  content_restrictions TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS compliance_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  deal_id UUID REFERENCES deals(id) ON DELETE SET NULL,
  guideline_id UUID REFERENCES brand_guidelines(id) ON DELETE SET NULL,
  content_type TEXT NOT NULL,
  platform TEXT NOT NULL,
  region TEXT NOT NULL,
  submitted_text TEXT DEFAULT '',
  ai_disclosure_classification TEXT DEFAULT 'ordinary_editing',
  findings JSONB DEFAULT '[]'::jsonb,
  review_label TEXT NOT NULL DEFAULT 'Needs Review' CHECK (review_label IN ('Needs Review', 'Potential Issue', 'Action Recommended', 'Reviewed')),
  decision_notes TEXT DEFAULT '',
  reviewed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS usage_rights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  deal_id UUID REFERENCES deals(id) ON DELETE CASCADE,
  content_title TEXT NOT NULL,
  ownership TEXT NOT NULL DEFAULT 'Creator Retains Ownership',
  license_start DATE,
  license_end DATE,
  territory TEXT DEFAULT 'Worldwide',
  platform TEXT DEFAULT 'All Platforms',
  organic_rights BOOLEAN DEFAULT TRUE,
  paid_ad_rights BOOLEAN DEFAULT FALSE,
  exclusivity TEXT DEFAULT 'None',
  whitelisting_permitted BOOLEAN DEFAULT FALSE,
  renewal_terms TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 9. Automations, Notifications, Documents, Integrations
CREATE TABLE IF NOT EXISTS automations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  rule_type TEXT NOT NULL,
  label TEXT NOT NULL,
  enabled BOOLEAN DEFAULT TRUE,
  days_before INTEGER DEFAULT 3,
  in_app_enabled BOOLEAN DEFAULT TRUE,
  email_enabled BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  deal_id UUID REFERENCES deals(id) ON DELETE SET NULL,
  dedupe_key TEXT,
  title TEXT NOT NULL,
  why_it_matters TEXT NOT NULL,
  next_action TEXT NOT NULL,
  link_module TEXT NOT NULL,
  severity TEXT DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'urgent')),
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(workspace_id, dedupe_key)
);

CREATE TABLE IF NOT EXISTS uploaded_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  deal_id UUID REFERENCES deals(id) ON DELETE SET NULL,
  brand_id UUID REFERENCES brands(id) ON DELETE SET NULL,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL,
  file_size INTEGER DEFAULT 0,
  category TEXT DEFAULT 'general',
  storage_path TEXT DEFAULT '',
  content_preview TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'setup_required',
  account_label TEXT DEFAULT '',
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(workspace_id, provider)
);

-- 10. Governance, Legal, AI Logs, Support, Admin
CREATE TABLE IF NOT EXISTS legal_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  version TEXT NOT NULL DEFAULT '1.0',
  effective_date DATE NOT NULL DEFAULT CURRENT_DATE,
  content TEXT NOT NULL,
  requires_consent BOOLEAN DEFAULT FALSE,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS legal_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  document_slug TEXT NOT NULL,
  document_version TEXT NOT NULL,
  consent_type TEXT NOT NULL DEFAULT 'registration',
  accepted_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID REFERENCES creator_workspaces(id) ON DELETE SET NULL,
  feature TEXT NOT NULL,
  model TEXT NOT NULL,
  status TEXT NOT NULL,
  estimated_tokens INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES creator_workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  assigned_to TEXT DEFAULT '',
  admin_reply TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL DEFAULT 'super_admin',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id TEXT NOT NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('creator', 'admin', 'system')),
  workspace_id UUID REFERENCES creator_workspaces(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT DEFAULT '',
  details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_deals_workspace_stage ON deals(workspace_id, stage);
CREATE INDEX IF NOT EXISTS idx_deliverables_workspace_due ON deliverables(workspace_id, due_date);
CREATE INDEX IF NOT EXISTS idx_invoices_workspace_status ON invoices(workspace_id, status);
CREATE INDEX IF NOT EXISTS idx_payments_workspace ON payments(workspace_id);
CREATE INDEX IF NOT EXISTS idx_notifications_workspace_read ON notifications(workspace_id, is_read);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);

-- Helper Function for Workspace Isolation RLS
CREATE OR REPLACE FUNCTION is_workspace_member(ws_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM workspace_members
    WHERE workspace_id = ws_id AND user_id = auth.uid()
  );
$$;

-- Enable RLS on all sensitive tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE creator_workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE brand_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE deals ENABLE ROW LEVEL SECURITY;
ALTER TABLE deal_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE contract_obligations ENABLE ROW LEVEL SECURITY;
ALTER TABLE deliverables ENABLE ROW LEVEL SECURITY;
ALTER TABLE revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE brand_guidelines ENABLE ROW LEVEL SECURITY;
ALTER TABLE compliance_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_rights ENABLE ROW LEVEL SECURITY;
ALTER TABLE automations ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE uploaded_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE legal_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_settings ENABLE ROW LEVEL SECURITY;

-- Workspace-Scoped RLS Policies
CREATE POLICY "profiles_self" ON profiles FOR ALL USING (id = auth.uid());
CREATE POLICY "workspaces_member" ON creator_workspaces FOR ALL USING (is_workspace_member(id));
CREATE POLICY "workspace_members_self" ON workspace_members FOR SELECT USING (user_id = auth.uid() OR is_workspace_member(workspace_id));
CREATE POLICY "subscriptions_ws" ON subscriptions FOR ALL USING (is_workspace_member(workspace_id));
CREATE POLICY "tx_ws" ON payment_transactions FOR SELECT USING (is_workspace_member(workspace_id));
CREATE POLICY "brands_ws" ON brands FOR ALL USING (is_workspace_member(workspace_id));
CREATE POLICY "brand_contacts_ws" ON brand_contacts FOR ALL USING (is_workspace_member(workspace_id));
CREATE POLICY "deals_ws" ON deals FOR ALL USING (is_workspace_member(workspace_id));
CREATE POLICY "deal_activities_ws" ON deal_activities FOR ALL USING (is_workspace_member(workspace_id));
CREATE POLICY "contracts_ws" ON contracts FOR ALL USING (is_workspace_member(workspace_id));
CREATE POLICY "obligations_ws" ON contract_obligations FOR ALL USING (is_workspace_member(workspace_id));
CREATE POLICY "deliverables_ws" ON deliverables FOR ALL USING (is_workspace_member(workspace_id));
CREATE POLICY "revisions_ws" ON revisions FOR ALL USING (is_workspace_member(workspace_id));
CREATE POLICY "invoices_ws" ON invoices FOR ALL USING (is_workspace_member(workspace_id));
CREATE POLICY "invoice_items_ws" ON invoice_items FOR ALL USING (is_workspace_member(workspace_id));
CREATE POLICY "payments_ws" ON payments FOR ALL USING (is_workspace_member(workspace_id));
CREATE POLICY "expenses_ws" ON expenses FOR ALL USING (is_workspace_member(workspace_id));
CREATE POLICY "rate_cards_ws" ON rate_cards FOR ALL USING (is_workspace_member(workspace_id));
CREATE POLICY "guidelines_ws" ON brand_guidelines FOR ALL USING (is_workspace_member(workspace_id));
CREATE POLICY "compliance_ws" ON compliance_checks FOR ALL USING (is_workspace_member(workspace_id));
CREATE POLICY "usage_rights_ws" ON usage_rights FOR ALL USING (is_workspace_member(workspace_id));
CREATE POLICY "automations_ws" ON automations FOR ALL USING (is_workspace_member(workspace_id));
CREATE POLICY "notifications_ws" ON notifications FOR ALL USING (is_workspace_member(workspace_id));
CREATE POLICY "documents_ws" ON uploaded_documents FOR ALL USING (is_workspace_member(workspace_id));
CREATE POLICY "integrations_ws" ON integrations FOR ALL USING (is_workspace_member(workspace_id));
CREATE POLICY "consents_self" ON legal_consents FOR ALL USING (user_id = auth.uid());
CREATE POLICY "tickets_ws" ON support_tickets FOR ALL USING (is_workspace_member(workspace_id));
CREATE POLICY "audit_ws_read" ON audit_logs FOR SELECT USING (is_workspace_member(workspace_id));
