export type Language = 'en' | 'bn';

export type CurrencyCode = 'BDT' | 'USD' | 'EUR' | 'GBP';

export type DealStage =
  | 'Lead'
  | 'Negotiation'
  | 'Confirmed'
  | 'In Production'
  | 'Submitted'
  | 'Revision Requested'
  | 'Approved'
  | 'Invoiced'
  | 'Paid'
  | 'Cancelled';

export const DEAL_STAGES: DealStage[] = [
  'Lead',
  'Negotiation',
  'Confirmed',
  'In Production',
  'Submitted',
  'Revision Requested',
  'Approved',
  'Invoiced',
  'Paid',
  'Cancelled',
];

export type CreatorType =
  | 'YouTuber'
  | 'Instagram Creator'
  | 'TikTok Creator'
  | 'UGC Creator'
  | 'Podcaster'
  | 'Influencer'
  | 'Educator'
  | 'Creator Agency'
  | 'Other';

export type DeliverableType =
  | 'YouTube video'
  | 'YouTube Short'
  | 'Instagram Reel'
  | 'Instagram Story'
  | 'TikTok video'
  | 'Podcast integration'
  | 'Blog post'
  | 'Other';

export type InvoiceStatus =
  | 'Draft'
  | 'Sent'
  | 'Awaiting Payment'
  | 'Overdue'
  | 'Paid'
  | 'Cancelled';

export type ComplianceReviewLabel =
  | 'Needs Review'
  | 'Potential Issue'
  | 'Action Recommended'
  | 'Reviewed';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  businessName: string;
  country: string;
  timezone: string;
  preferredLanguage: Language;
  creatorType: CreatorType;
  platforms: string[];
  audienceSize: string;
  businessGoals: string[];
  currencyPreference: CurrencyCode;
  onboardingCompleted: boolean;
  emailVerified: boolean;
  status: 'active' | 'suspended';
  createdAt: string;
}

export interface Workspace {
  id: string;
  ownerId: string;
  name: string;
  defaultCurrency: CurrencyCode;
  businessAddress: string;
  taxId: string;
  paymentInstructions: string;
}

export interface BrandContact {
  id: string;
  brandId: string;
  name: string;
  role: string;
  email: string;
  phone: string;
  isPrimary: boolean;
}

export interface Brand {
  id: string;
  workspaceId: string;
  name: string;
  website: string;
  industry: string;
  notes: string;
  contactHistory: { date: string; summary: string }[];
  contacts: BrandContact[];
  createdAt: string;
}

export interface Deal {
  id: string;
  workspaceId: string;
  brandId: string | null;
  brandName?: string;
  title: string;
  campaignName: string;
  platform: string;
  stage: DealStage;
  compensation: number;
  currency: CurrencyCode;
  deadline: string;
  paymentTerms: string;
  exclusivityTerms: string;
  usageRightsSummary: string;
  disclosureRequirements: string;
  revisionLimit: number;
  notes: string;
  source: 'manual' | 'ai_inbox' | 'sample';
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DealActivity {
  id: string;
  dealId: string;
  actionType: string;
  summary: string;
  createdAt: string;
}

export interface ContractObligation {
  id: string;
  contractId: string;
  dealId: string | null;
  category: string;
  description: string;
  dueDate: string;
  isUncertain: boolean;
  status: 'pending' | 'completed' | 'waived';
}

export interface Contract {
  id: string;
  workspaceId: string;
  dealId: string | null;
  title: string;
  fileName: string;
  rawText: string;
  extractedTerms: {
    compensation?: string;
    paymentTerms?: string;
    deliverables?: string[];
    deadlines?: string[];
    usageRights?: string;
    exclusivity?: string;
    revisionLimit?: string;
    termination?: string;
  };
  uncertainFields: string[];
  reviewStatus: 'pending_review' | 'approved' | 'needs_clarification';
  approvedAt: string | null;
  obligations: ContractObligation[];
  createdAt: string;
}

export interface Deliverable {
  id: string;
  workspaceId: string;
  dealId: string;
  title: string;
  deliverableType: DeliverableType;
  platform: string;
  dueDate: string;
  contentUrl: string;
  submissionStatus: 'planned' | 'in_progress' | 'submitted' | 'revision_requested' | 'approved';
  approvalStatus: 'pending' | 'approved' | 'changes_requested';
  revisionNotes: string;
  createdAt: string;
}

export interface Revision {
  id: string;
  workspaceId: string;
  deliverableId: string;
  dealId: string;
  roundNumber: number;
  feedback: string;
  referenceUrl: string;
  status: 'open' | 'completed' | 'approved';
  createdAt: string;
  completedAt: string | null;
}

export interface InvoiceItem {
  id?: string;
  description: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Invoice {
  id: string;
  workspaceId: string;
  dealId: string | null;
  brandId: string | null;
  invoiceNumber: string;
  creatorBusinessName: string;
  creatorEmail: string;
  brandName: string;
  brandEmail: string;
  currency: CurrencyCode;
  subtotal: number;
  taxLabel: string;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  dueDate: string;
  paymentTerms: string;
  notes: string;
  status: InvoiceStatus;
  items: InvoiceItem[];
  paidAt: string | null;
  createdAt: string;
}

export interface Payment {
  id: string;
  workspaceId: string;
  invoiceId: string | null;
  dealId: string | null;
  amount: number;
  currency: CurrencyCode;
  paymentMethod: string;
  transactionReference: string;
  receivedDate: string;
  notes: string;
  createdAt: string;
}

export interface Expense {
  id: string;
  workspaceId: string;
  dealId: string | null;
  category: string;
  description: string;
  amount: number;
  currency: CurrencyCode;
  expenseDate: string;
  source: 'manual' | 'imported';
  createdAt: string;
}

export interface RateCard {
  id: string;
  workspaceId: string;
  title: string;
  platform: string;
  deliverableType: DeliverableType;
  baseRate: number;
  currency: CurrencyCode;
  turnaroundDays: number;
  notes: string;
  isBundle: boolean;
}

export interface ComplianceRule {
  id: string;
  region: string;
  title: string;
  category: string;
  description: string;
  requiredDisclosures: string;
  applicability: string;
  sourceUrl: string;
  effectiveDate: string;
  reviewDate: string;
  version: string;
  isActive: boolean;
}

export interface BrandGuideline {
  id: string;
  workspaceId: string;
  brandId: string | null;
  title: string;
  rawText: string;
  prohibitedWords: string[];
  requiredPhrases: string[];
  mandatoryDisclosures: string[];
  visualRequirements: string;
  contentRestrictions: string;
  createdAt: string;
}

export interface ComplianceFinding {
  category: string;
  severity: ComplianceReviewLabel;
  message: string;
  suggestion: string;
  ruleReference?: string;
}

export interface ComplianceCheck {
  id: string;
  workspaceId: string;
  dealId: string | null;
  guidelineId: string | null;
  contentType: string;
  platform: string;
  region: string;
  submittedText: string;
  aiDisclosureClassification: 'ordinary_editing' | 'ai_assisted' | 'ai_generated' | 'synthetic_media';
  findings: ComplianceFinding[];
  reviewLabel: ComplianceReviewLabel;
  decisionNotes: string;
  reviewedAt: string | null;
  createdAt: string;
}

export interface UsageRight {
  id: string;
  workspaceId: string;
  dealId: string | null;
  contentTitle: string;
  ownership: string;
  licenseStart: string;
  licenseEnd: string;
  territory: string;
  platform: string;
  organicRights: boolean;
  paidAdRights: boolean;
  exclusivity: string;
  whitelistingPermitted: boolean;
  renewalTerms: string;
}

export interface AutomationRule {
  id: string;
  workspaceId: string;
  ruleType: string;
  label: string;
  enabled: boolean;
  daysBefore: number;
  inAppEnabled: boolean;
  emailEnabled: boolean;
}

export interface AppNotification {
  id: string;
  workspaceId: string;
  dealId: string | null;
  title: string;
  whyItMatters: string;
  nextAction: string;
  linkModule: string;
  severity: 'info' | 'warning' | 'urgent';
  isRead: boolean;
  createdAt: string;
}

export interface UploadedDocument {
  id: string;
  workspaceId: string;
  dealId: string | null;
  brandId: string | null;
  fileName: string;
  fileType: string;
  fileSize: number;
  category: string;
  contentPreview: string;
  createdAt: string;
}

export interface SubscriptionPlan {
  id: string;
  code: string;
  name: string;
  targetAudience: string;
  description: string;
  priceBdt: number;
  priceUsd: number;
  billingInterval: 'monthly' | 'annual';
  trialDays: number;
  features: string[];
  usageLimits: Record<string, number | string>;
  promoBadge: string;
  isActive: boolean;
}

export interface Subscription {
  id: string;
  workspaceId: string;
  planId: string;
  planCode?: string;
  planName?: string;
  status: 'trialing' | 'pending_payment' | 'active' | 'past_due' | 'cancelled' | 'expired';
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
}

export interface PaymentTransaction {
  id: string;
  workspaceId: string;
  subscriptionId: string | null;
  planId: string | null;
  provider: string;
  referenceId: string;
  gatewayInvoiceId: string | null;
  amount: number;
  currency: string;
  paymentMethod: string;
  status: 'pending' | 'completed' | 'failed' | 'cancelled' | 'refunded';
  gatewayResponse: Record<string, unknown>;
  verifiedAt: string | null;
  createdAt: string;
}

export interface LegalDocument {
  id: string;
  slug: string;
  title: string;
  version: string;
  effectiveDate: string;
  content: string;
  requiresConsent: boolean;
}

export interface SystemConfig {
  brandName: string;
  tagline: string;
  primaryColor: string;
  accentColor: string;
  supportEmail: string;
  defaultLanguage: Language;
  maintenanceMode: boolean;
  registrationOpen: boolean;
  announcementBanner: string;
  heroHeadline: string;
  heroSubheadline: string;
  primaryCtaLabel: string;
  secondaryCtaLabel: string;
  faqs: { question: string; answer: string }[];
}

export interface SupportTicket {
  id: string;
  workspaceId: string;
  userEmail?: string;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  adminReply: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorType: 'creator' | 'admin' | 'system';
  action: string;
  targetType: string;
  targetId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export type DashboardModule =
  | 'overview'
  | 'deals'
  | 'brands'
  | 'contracts'
  | 'deliverables'
  | 'compliance'
  | 'invoices'
  | 'payments'
  | 'analytics'
  | 'rate-cards'
  | 'documents'
  | 'automations'
  | 'integrations'
  | 'settings';

export type KeySlotStatus = 'unconfigured' | 'valid' | 'invalid' | 'rate_limited' | 'error';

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

export interface AdminAiLog {
  id: string;
  requestId: string;
  workspaceId: string | null;
  userId: string;
  userEmail: string;
  feature: string;
  model: string;
  routedVia: string;
  keySlot: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  latencyMs: number;
  status: string;
  errorMessage: string;
  createdAt: string;
}

export interface AdminAiUserUsage {
  userEmail: string;
  calls: number;
  totalTokens: number;
  failures: number;
  lastUsedAt: string;
}

export interface AdminAiTimelinePoint {
  day: string;
  calls: number;
  tokens: number;
  failures: number;
}

export interface IntegrationsStatus {
  supabaseConfigured: boolean;
  aiConfigured: boolean;
  aiProvider: string;
  smtpConfigured: boolean;
  uddoktaPayConfigured: boolean;
  uddoktaPayMode: string;
}

