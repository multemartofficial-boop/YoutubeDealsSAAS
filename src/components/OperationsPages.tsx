import { useState, type FormEvent } from 'react';
import {
  Upload,
  Trash2,
  CheckCircle2,
  AlertCircle,
  LifeBuoy,
  Search,
  FolderOpen,
  HardDrive,
  Link2,
  Bell,
  Zap,
  PauseCircle,
  Plug,
  Globe,
  Wallet,
  Lock,
  MailCheck,
  Loader2,
} from 'lucide-react';
import type {
  AppNotification,
  AutomationRule,
  CurrencyCode,
  Deal,
  IntegrationsStatus,
  Language,
  SupportTicket,
  UploadedDocument,
  UserProfile,
  Workspace,
} from '../types';
import { apiRequest, setCreatorToken } from '../utils/api';
import {
  AnimatedNumber,
  EmptyState,
  MetricCard,
  PageHeader,
  PanelCard,
  StatusChip,
  ToastBanner,
} from './ui/DesignSystem';

// ---------- DOCUMENTS REPOSITORY ----------
export function DocumentsPage({
  documents,
  deals,
  onRefresh,
}: {
  documents: UploadedDocument[];
  deals: Deal[];
  onRefresh: () => Promise<void>;
}) {
  const [dealId, setDealId] = useState('');
  const [category, setCategory] = useState('contract');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [toast, setToast] = useState('');

  const dealMap = new Map(deals.map((d) => [d.id, d]));

  async function handleFileUpload(file: File | undefined) {
    if (!file) return;
    let preview = '';
    try {
      preview = (await file.text()).slice(0, 400);
    } catch {
      preview = 'Binary attachment';
    }
    await apiRequest('/api/documents', {
      method: 'POST',
      body: JSON.stringify({
        dealId: dealId || null,
        fileName: file.name,
        fileType: file.type || 'application/octet-stream',
        fileSize: file.size,
        category,
        contentPreview: preview,
      }),
    });
    setToast(`Uploaded ${file.name} to Documents Vault.`);
    await onRefresh();
  }

  const totalBytes = documents.reduce((s, d) => s + (d.fileSize || 0), 0);
  const linkedCount = documents.filter((d) => Boolean(d.dealId)).length;

  const filtered = documents.filter((doc) => {
    if (categoryFilter !== 'ALL' && doc.category !== categoryFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return doc.fileName.toLowerCase().includes(q) || (doc.contentPreview || '').toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={['Operations', 'Documents']}
        title="Documents Vault"
        description="Store brand briefs, signed contracts, tax receipts, and campaign references linked to your deals."
        actions={
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select value={dealId} onChange={(e) => setDealId(e.target.value)} className="rounded-xl border border-[#E4EAE5] bg-white px-3 py-2">
              <option value="">Link to Deal (Optional)</option>
              {deals.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-xl border border-[#E4EAE5] bg-white px-3 py-2">
              <option value="contract">Contract</option>
              <option value="brief">Brand Brief</option>
              <option value="invoice">Receipt / Tax</option>
              <option value="general">General</option>
            </select>
            <label className="btn-tactile inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#06382D] px-4 py-2 font-semibold text-white whitespace-nowrap">
              <Upload className="h-3.5 w-3.5" />
              <span>Upload File</span>
              <input type="file" className="hidden" onChange={(e) => handleFileUpload(e.target.files?.[0])} />
            </label>
          </div>
        }
      />

      {toast && <ToastBanner message={toast} onDismiss={() => setToast('')} />}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard
          variant="emerald"
          label="Total Files Stored"
          value={<AnimatedNumber value={documents.length} />}
          subtext="Encrypted workspace document records"
          icon={<FolderOpen className="h-4 w-4" />}
        />
        <MetricCard
          label="Storage Used"
          value={`${(totalBytes / 1024).toFixed(1)} KB`}
          subtext="Indexed previews & attachments"
          icon={<HardDrive className="h-4 w-4" />}
        />
        <MetricCard
          label="Linked to Deals"
          value={<AnimatedNumber value={linkedCount} />}
          subtext="Cross-referenced in Deal Workspace"
          icon={<Link2 className="h-4 w-4" />}
        />
      </div>

      <PanelCard className="p-3.5">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#69756F]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search file names or document previews..."
              className="w-full rounded-lg border border-[#E4EAE5] bg-[#FAFBF9] py-2 pl-8 pr-3 focus:border-[#06382D] focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter documents by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-2"
          >
            <option value="ALL">All Categories</option>
            <option value="contract">Contract</option>
            <option value="brief">Brand Brief</option>
            <option value="invoice">Receipt / Tax</option>
            <option value="general">General</option>
          </select>
        </div>
      </PanelCard>

      {documents.length === 0 ? (
        <EmptyState
          icon={<FolderOpen className="h-5 w-5" />}
          title="No documents uploaded yet"
          description="Use the Upload File button above to store campaign briefs, contracts, and receipts."
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching documents"
          description="Clear your search or category filter to view stored files."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((doc) => {
            const linkedDeal = doc.dealId ? dealMap.get(doc.dealId) : null;
            return (
              <PanelCard key={doc.id} className="p-4 text-xs flex flex-col justify-between gap-2">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#12241E] truncate">{doc.fileName}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <StatusChip label={doc.category} tone="emerald" />
                        <span className="font-mono-nums text-[#69756F]">{(doc.fileSize / 1024).toFixed(1)} KB</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete ${doc.fileName}`}
                      onClick={async () => {
                        await apiRequest(`/api/documents/${doc.id}`, { method: 'DELETE' });
                        setToast(`Removed ${doc.fileName}.`);
                        await onRefresh();
                      }}
                      className="rounded-lg p-1 text-[#69756F] hover:bg-[#FAFBF9] hover:text-[#DC5C5C]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {linkedDeal && (
                    <p className="mt-2 text-[11px] font-medium text-[#06382D]">Deal: {linkedDeal.title}</p>
                  )}
                  {doc.contentPreview && (
                    <p className="mt-2 line-clamp-3 rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-2.5 text-[11px] text-[#69756F]">
                      {doc.contentPreview}
                    </p>
                  )}
                </div>
              </PanelCard>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------- AUTOMATIONS PAGE ----------
export function AutomationsPage({
  automations,
  notifications = [],
  onRefresh,
}: {
  automations: AutomationRule[];
  notifications?: AppNotification[];
  onRefresh: () => Promise<void>;
}) {
  const [toast, setToast] = useState('');

  async function updateRule(rule: AutomationRule, patch: Partial<AutomationRule>) {
    await apiRequest(`/api/automations/${rule.id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    setToast(`Updated "${rule.label}" automation setting.`);
    await onRefresh();
  }

  const enabledCount = automations.filter((a) => a.enabled).length;
  const pausedCount = automations.length - enabledCount;
  const unreadNotifs = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={['Operations', 'Automations']}
        title="Automations & Reminder Rules"
        description="Connected directly to real deal deadlines, invoice due dates, contract reviews, and usage-rights expirations."
      />

      {toast && <ToastBanner message={toast} onDismiss={() => setToast('')} />}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard
          variant="emerald"
          label="Active Automation Rules"
          value={<AnimatedNumber value={enabledCount} />}
          subtext="Monitoring workspace deadlines"
          icon={<Zap className="h-4 w-4" />}
        />
        <MetricCard
          label="Paused Rules"
          value={<AnimatedNumber value={pausedCount} />}
          subtext="Temporarily disabled by creator"
          icon={<PauseCircle className="h-4 w-4" />}
        />
        <MetricCard
          label="Triggered Alerts"
          value={<AnimatedNumber value={notifications.length} />}
          accentColor={unreadNotifs > 0 ? 'amber' : 'default'}
          subtext={`${unreadNotifs} unread in notification center`}
          icon={<Bell className="h-4 w-4" />}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.25fr_0.9fr]">
        <div className="space-y-3">
          {automations.map((rule) => (
            <PanelCard
              key={rule.id}
              className="flex flex-col gap-3 p-5 text-xs sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-display text-sm font-bold text-[#12241E]">{rule.label}</p>
                  <StatusChip label={rule.enabled ? 'Active' : 'Paused'} tone={rule.enabled ? 'success' : 'neutral'} />
                </div>
                <p className="mt-1 text-[#69756F]">
                  Trigger window: {rule.daysBefore > 0 ? `${rule.daysBefore} days before event` : 'Immediate on event'}
                </p>
              </div>
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
                {rule.daysBefore > 0 && (
                  <select
                    aria-label={`Reminder timing for ${rule.label}`}
                    value={rule.daysBefore}
                    onChange={(e) => updateRule(rule, { daysBefore: Number(e.target.value) })}
                    className="rounded-lg border border-[#E4EAE5] bg-white px-2.5 py-1.5"
                  >
                    <option value={1}>1 day before</option>
                    <option value={3}>3 days before</option>
                    <option value={5}>5 days before</option>
                    <option value={7}>7 days before</option>
                    <option value={14}>14 days before</option>
                  </select>
                )}
                <label className="flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={rule.inAppEnabled}
                    onChange={(e) => updateRule(rule, { inAppEnabled: e.target.checked })}
                  />
                  <span>In-app</span>
                </label>
                <button
                  type="button"
                  onClick={() => updateRule(rule, { enabled: !rule.enabled })}
                  className={`btn-tactile rounded-xl px-3.5 py-1.5 font-semibold whitespace-nowrap ${
                    rule.enabled ? 'bg-[#A5E52D] text-[#042D24]' : 'border border-[#E4EAE5] bg-white text-[#69756F]'
                  }`}
                >
                  {rule.enabled ? 'Enabled' : 'Paused'}
                </button>
              </div>
            </PanelCard>
          ))}
        </div>

        <PanelCard className="p-5 self-start">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-bold text-[#12241E]">Triggered Reminder Log</h3>
            <span className="text-[11px] text-[#69756F]">Live workspace events</span>
          </div>
          {notifications.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#69756F]">
              No triggered reminders yet. Upcoming deal deadlines and invoice due dates will appear here.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto text-xs pr-1">
              {notifications.slice(0, 12).map((n) => (
                <div key={n.id} className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#12241E]">{n.title}</span>
                    <StatusChip
                      label={n.severity}
                      tone={n.severity === 'urgent' ? 'danger' : n.severity === 'warning' ? 'warning' : 'emerald'}
                    />
                  </div>
                  <p className="text-[#69756F]">{n.whyItMatters}</p>
                  <p className="text-[11px] font-medium text-[#06382D]">Next: {n.nextAction}</p>
                </div>
              ))}
            </div>
          )}
        </PanelCard>
      </div>
    </div>
  );
}

// ---------- INTEGRATIONS STATUS CENTER (HONEST) ----------
export function IntegrationsPage({
  integrationsStatus,
}: {
  integrationsStatus: IntegrationsStatus;
}) {
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  const coreServices = [
    {
      name: 'FreeLLMAPI AI Gateway (Server-Side)',
      configured: integrationsStatus.aiConfigured,
      detail: integrationsStatus.aiConfigured
        ? 'Active with encrypted server-side FreeLLMAPI key(s) powering Deal Inbox, Contracts, Compliance, Insights, and Proposal Assist.'
        : 'Not configured yet. An administrator must add FreeLLMAPI Key 1 or Key 2 in the Super Admin Control Center.',
    },
    {
      name: 'UddoktaPay Bangladesh Gateway',
      configured: integrationsStatus.uddoktaPayConfigured,
      detail: integrationsStatus.uddoktaPayConfigured
        ? `Configured in ${integrationsStatus.uddoktaPayMode} mode with server-side verification.`
        : 'Not configured. Requires UDDOKTAPAY_API_KEY in server environment variables before accepting live plan checkouts.',
    },
    {
      name: 'Transactional Email (SMTP)',
      configured: integrationsStatus.smtpConfigured,
      detail: integrationsStatus.smtpConfigured
        ? 'Active via server SMTP credentials for account verification and password reset emails.'
        : 'Not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS on the server to enable outgoing emails.',
    },
    {
      name: 'Database Engine',
      configured: true,
      detail: integrationsStatus.supabaseConfigured
        ? 'Supabase PostgreSQL configuration detected alongside local SQLite persistence.'
        : 'Running on local persistent SQLite relational engine (data/kordia.db).',
    },
  ];

  const externalConnectors = [
    { name: 'Gmail', category: 'Email Sync', desc: 'Forward brand briefs manually to AI Deal Inbox or configure Workspace OAuth.' },
    { name: 'Google Calendar', category: 'Deadlines', desc: 'Sync campaign deliverables once Google OAuth client credentials are added.' },
    { name: 'YouTube', category: 'Analytics & Links', desc: 'Track YouTube deliverables and video URLs inside Deal Workspace.' },
    { name: 'Instagram', category: 'Social Deliverables', desc: 'Track Reels & Stories approval rounds and paid ad whitelisting rights.' },
    { name: 'TikTok', category: 'Social Deliverables', desc: 'Manage TikTok sponsorship deliverables and regional disclosure checks.' },
    { name: 'Google Drive', category: 'Storage', desc: 'Store external Drive links inside Deals, Deliverables, and Documents.' },
    { name: 'Dropbox', category: 'Storage', desc: 'Attach Dropbox draft review links to deliverables and revisions.' },
  ];

  const configuredCount = coreServices.filter((s) => s.configured).length;
  const setupCount = coreServices.length - configuredCount + externalConnectors.length;
  const categories = Array.from(new Set(externalConnectors.map((c) => c.category)));

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={['Operations', 'Integrations']}
        title="Integrations & Service Status"
        description="Transparent server-side configuration status. External connectors never display as live until real credentials are configured."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard
          variant="emerald"
          label="Configured Core Engines"
          value={`${configuredCount} / ${coreServices.length}`}
          subtext="Server-side services active"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <MetricCard
          label="Connectors Requiring Setup"
          value={<AnimatedNumber value={setupCount} />}
          subtext="Pending credentials or OAuth setup"
          icon={<Plug className="h-4 w-4" />}
        />
        <MetricCard
          label="Payment Gateway Mode"
          value={integrationsStatus.uddoktaPayConfigured ? integrationsStatus.uddoktaPayMode : 'Not Configured'}
          subtext="UddoktaPay server verification"
          icon={<Wallet className="h-4 w-4" />}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {coreServices.map((svc) => (
          <PanelCard key={svc.name} className="p-5 text-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-sm font-bold text-[#12241E]">{svc.name}</span>
              {svc.configured ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#36A86C]" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 text-[#E6A83A]" />
              )}
            </div>
            <div>
              <StatusChip label={svc.configured ? 'Configured' : 'Setup Required'} tone={svc.configured ? 'success' : 'warning'} />
            </div>
            <p className="leading-relaxed text-[#69756F]">{svc.detail}</p>
          </PanelCard>
        ))}
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4EAE5] bg-white px-4 py-2.5 text-xs">
          <span className="font-semibold text-[#12241E]">External Channel & Storage Connectors</span>
          <select
            aria-label="Filter external connectors by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-1.5"
          >
            <option value="ALL">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {externalConnectors
            .filter((c) => categoryFilter === 'ALL' || c.category === categoryFilter)
            .map((c) => (
              <PanelCard key={c.name} className="p-5 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold text-[#12241E]">{c.name}</span>
                  <StatusChip label="Requires Setup" tone="neutral" />
                </div>
                <p className="font-medium text-[#06382D]">{c.category}</p>
                <p className="text-[#69756F]">{c.desc}</p>
              </PanelCard>
            ))}
        </div>
      </div>
    </div>
  );
}

// ---------- SETTINGS & SUPPORT TICKETS ----------
export function SettingsPage({
  user,
  workspace,
  tickets,
  smtpConfigured = false,
  onRefresh,
}: {
  user: UserProfile;
  workspace: Workspace;
  tickets: SupportTicket[];
  smtpConfigured?: boolean;
  onRefresh: () => Promise<void>;
}) {
  const [fullName, setFullName] = useState(user.fullName);
  const [businessName, setBusinessName] = useState(user.businessName || workspace.name);
  const [language, setLanguage] = useState<Language>(user.preferredLanguage);
  const [currency, setCurrency] = useState<CurrencyCode>(user.currencyPreference);
  const [businessAddress, setBusinessAddress] = useState(workspace.businessAddress);
  const [paymentInstructions, setPaymentInstructions] = useState(workspace.paymentInstructions);
  const [savedMsg, setSavedMsg] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwLoading, setPwLoading] = useState(false);
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');
  const [verifyMsg, setVerifyMsg] = useState('');

  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [ticketSent, setTicketSent] = useState('');

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setSavedMsg('');
    await apiRequest('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        fullName,
        businessName,
        preferredLanguage: language,
        currencyPreference: currency,
        businessAddress,
        paymentInstructions,
      }),
    });
    setSavedMsg('Workspace settings saved and applied across invoices and analytics.');
    await onRefresh();
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPwLoading(true);
    setPwMsg('');
    setPwErr('');
    try {
      const res = await apiRequest<{ ok: boolean; token: string; message: string }>('/api/auth/password', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (res.token) setCreatorToken(res.token);
      setCurrentPassword('');
      setNewPassword('');
      setPwMsg(res.message);
    } catch (err: any) {
      setPwErr(err.message || 'Unable to update password.');
    } finally {
      setPwLoading(false);
    }
  }

  async function handleResendVerification() {
    setVerifyMsg('');
    setPwErr('');
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/resend-verification', {
        method: 'POST',
      });
      setVerifyMsg(res.message);
    } catch (err: any) {
      setPwErr(err.message || 'Unable to send verification email.');
    }
  }

  async function handleCreateTicket(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/api/tickets', {
      method: 'POST',
      body: JSON.stringify({ subject, message }),
    });
    setSubject('');
    setMessage('');
    setTicketSent('Support ticket submitted to Super Admin desk.');
    await onRefresh();
  }

  const openTickets = tickets.filter((t) => t.status === 'open' || t.status === 'in_progress').length;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={['Operations', 'Settings & Support']}
        title="Workspace Settings & Support Desk"
        description="Manage your studio profile, invoice defaults, language preference, and direct Super Admin support tickets."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard
          variant="emerald"
          label="Default Currency"
          value={currency}
          subtext="Used for invoices & analytics"
          icon={<Wallet className="h-4 w-4" />}
        />
        <MetricCard
          label="Interface Language"
          value={language === 'bn' ? 'বাংলা (BN)' : 'English (EN)'}
          subtext="Switch anytime without data loss"
          icon={<Globe className="h-4 w-4" />}
        />
        <MetricCard
          label="Support Tickets"
          value={<AnimatedNumber value={tickets.length} />}
          subtext={`${openTickets} open / in progress`}
          icon={<LifeBuoy className="h-4 w-4" />}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <PanelCard className="p-6">
          <form onSubmit={handleSaveSettings} className="space-y-4 text-xs">
            <h3 className="font-display text-base font-bold text-[#12241E]">Account & Invoice Profile</h3>
            {savedMsg && <ToastBanner message={savedMsg} onDismiss={() => setSavedMsg('')} />}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold">Full Name</label>
                <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Business / Studio Name</label>
                <input type="text" value={businessName} onChange={(e) => setBusinessName(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Language</label>
                <select value={language} onChange={(e) => setLanguage(e.target.value as Language)} className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2">
                  <option value="en">English</option>
                  <option value="bn">বাংলা (Bengali)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Default Currency</label>
                <select value={currency} onChange={(e) => setCurrency(e.target.value as CurrencyCode)} className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2">
                  <option value="BDT">BDT (৳)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block font-semibold">Business Address (for Invoices)</label>
              <input type="text" value={businessAddress} onChange={(e) => setBusinessAddress(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Default Payout Instructions (Bank / bKash / Wise)</label>
              <textarea rows={3} value={paymentInstructions} onChange={(e) => setPaymentInstructions(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] p-2.5" />
            </div>
            <button type="submit" className="btn-tactile rounded-xl bg-[#06382D] px-5 py-2.5 font-semibold text-white hover:bg-[#042D24]">
              Save Changes
            </button>
          </form>
        </PanelCard>

        <PanelCard className="p-6 space-y-4 text-xs">
          <h3 className="flex items-center gap-2 font-display text-base font-bold text-[#12241E]">
            <LifeBuoy className="h-5 w-5 text-[#06382D]" /> Support Desk
          </h3>
          {ticketSent && <ToastBanner message={ticketSent} onDismiss={() => setTicketSent('')} />}
          <form onSubmit={handleCreateTicket} className="space-y-3">
            <input type="text" required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Ticket subject" className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
            <textarea rows={3} required value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Describe your question or billing issue..." className="w-full rounded-lg border border-[#E4EAE5] p-3" />
            <button type="submit" className="btn-tactile rounded-xl bg-[#A5E52D] px-4 py-2 font-semibold text-[#042D24]">
              Submit Ticket
            </button>
          </form>

          {tickets.length > 0 && (
            <div className="space-y-2 border-t border-[#E4EAE5] pt-3">
              <p className="font-semibold text-[#12241E]">Your Tickets ({tickets.length})</p>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {tickets.map((tk) => (
                  <div key={tk.id} className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#12241E]">{tk.subject}</span>
                      <StatusChip
                        label={tk.status}
                        tone={tk.status === 'resolved' || tk.status === 'closed' ? 'success' : 'warning'}
                      />
                    </div>
                    <p className="text-[#69756F]">{tk.message}</p>
                    {tk.adminReply && (
                      <p className="rounded-lg border border-[#E4EAE5] bg-white p-2 text-[#06382D]">
                        <strong>Admin Reply:</strong> {tk.adminReply}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </PanelCard>
      </div>

      {/* Account Security, Email Verification & Password */}
      <PanelCard className="p-6 text-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-[#12241E]">
              <Lock className="h-4 w-4 text-[#06382D]" /> Security & Password
            </h3>
            <p className="mt-0.5 text-[#69756F]">
              Signed in as <strong>{user.email}</strong> · Email verification:{' '}
              <strong>{user.emailVerified ? 'Verified' : 'Pending Verification'}</strong>
            </p>
          </div>
          {!user.emailVerified && (
            <button
              type="button"
              onClick={handleResendVerification}
              disabled={!smtpConfigured}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[#06382D] bg-white px-3.5 py-2 font-semibold text-[#06382D] disabled:opacity-50"
            >
              <MailCheck className="h-3.5 w-3.5" />
              <span>{smtpConfigured ? 'Resend Verification Email' : 'SMTP Required for Email Verification'}</span>
            </button>
          )}
        </div>

        {pwMsg && <ToastBanner message={pwMsg} onDismiss={() => setPwMsg('')} />}
        {verifyMsg && <ToastBanner message={verifyMsg} onDismiss={() => setVerifyMsg('')} />}
        {pwErr && (
          <div className="rounded-xl border border-[#DC5C5C]/40 bg-[#DC5C5C]/10 p-3 text-[#9C2B2B]">{pwErr}</div>
        )}

        <form onSubmit={handleChangePassword} className="grid grid-cols-1 gap-3 sm:grid-cols-3 items-end">
          <div>
            <label className="mb-1 block font-semibold">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold">New Password (min 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2"
            />
          </div>
          <div>
            <button
              type="submit"
              disabled={pwLoading}
              className="btn-tactile inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#06382D] px-4 py-2 font-semibold text-white hover:bg-[#042D24] disabled:opacity-60"
            >
              {pwLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Update Password</span>
            </button>
          </div>
        </form>
      </PanelCard>
    </div>
  );
}
