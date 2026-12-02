import { useState, useEffect, type FormEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Shield,
  Users,
  CreditCard,
  Layers,
  Cpu,
  Globe,
  FileText,
  Settings,
  LifeBuoy,
  ScrollText,
  LogOut,
  ArrowLeft,
  Download,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Edit3,
  Eye,
  Database,
  Activity,
  KeyRound,
  Loader2,
  PlugZap,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { BrandMark } from './BrandMark';
import { AdminAnalyticsCharts } from './AdminAnalyticsCharts';
import { apiRequest, getAdminToken, setAdminToken } from '../utils/api';
import { downloadCsv } from '../utils/pdf';
import {
  AnimatedDrawer,
  AnimatedModal,
  AnimatedNumber,
  EmptyState,
  MetricCard,
  PageHeader,
  PaginationBar,
  PanelCard,
  SegmentedTabs,
  StatusChip,
  ToastBanner,
} from './ui/DesignSystem';

type AdminTab =
  | 'overview'
  | 'users'
  | 'plans'
  | 'transactions'
  | 'ai'
  | 'cms'
  | 'legal'
  | 'rules'
  | 'settings'
  | 'tickets'
  | 'audit';

interface ControlCenterProps {
  onExit: () => void;
  onPublicDataUpdated: () => Promise<void>;
}

const ADMIN_GROUPS: { group: string; items: { id: AdminTab; label: string; icon: any }[] }[] = [
  {
    group: 'Platform',
    items: [
      { id: 'overview', label: 'Overview', icon: Shield },
      { id: 'users', label: 'Users & Subscriptions', icon: Users },
    ],
  },
  {
    group: 'Monetization',
    items: [
      { id: 'plans', label: 'Plans & Pricing', icon: Layers },
      { id: 'transactions', label: 'Payment Logs', icon: CreditCard },
      { id: 'ai', label: 'AI Monitoring', icon: Cpu },
    ],
  },
  {
    group: 'Governance',
    items: [
      { id: 'cms', label: 'Landing CMS & FAQs', icon: Globe },
      { id: 'legal', label: 'Legal Documents', icon: FileText },
      { id: 'rules', label: 'Compliance Rules', icon: Shield },
    ],
  },
  {
    group: 'Operations',
    items: [
      { id: 'tickets', label: 'Support Tickets', icon: LifeBuoy },
      { id: 'settings', label: 'System Settings', icon: Settings },
      { id: 'audit', label: 'Audit Logs', icon: ScrollText },
    ],
  },
];

const TAB_TITLES: Record<AdminTab, string> = {
  overview: 'Platform Operations Overview',
  users: 'Users & Subscription Management',
  plans: 'Configurable Subscription Plans',
  transactions: 'UddoktaPay Transaction Ledger',
  ai: 'AI Model & Token Governance',
  cms: 'Landing Page CMS & FAQ Manager',
  legal: 'Legal Policies & Consent Registry',
  rules: 'Regional Compliance Rules',
  tickets: 'Customer Support Desk',
  settings: 'System Configuration',
  audit: 'Administrative & Security Audit Logs',
};

export function ControlCenter({ onExit, onPublicDataUpdated }: ControlCenterProps) {
  const [authed, setAuthed] = useState(Boolean(getAdminToken()));
  const [authStatus, setAuthStatus] = useState<{ configuredViaEnv: boolean; claimed: boolean } | null>(null);
  const [passcode, setPasscode] = useState('');
  const [adminEmail, setAdminEmail] = useState('admin@kordia.app');
  const [authError, setAuthError] = useState('');

  const [tab, setTab] = useState<AdminTab>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [data, setData] = useState<any | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  // Users state
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState('ALL');
  const [userPlanFilter, setUserPlanFilter] = useState('ALL');
  const [userSort, setUserSort] = useState<'newest' | 'deals' | 'name'>('newest');
  const [userPage, setUserPage] = useState(1);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [activeUserDrawer, setActiveUserDrawer] = useState<any | null>(null);

  // Plans state
  const [editingPlan, setEditingPlan] = useState<any | null>(null);
  const [planFeaturesText, setPlanFeaturesText] = useState('');
  const [planLimitsText, setPlanLimitsText] = useState('');

  // Transactions state
  const [txFilter, setTxFilter] = useState('ALL');
  const [txSearch, setTxSearch] = useState('');
  const [txPage, setTxPage] = useState(1);
  const [activeTxDrawer, setActiveTxDrawer] = useState<any | null>(null);

  // Legal state
  const [editingDoc, setEditingDoc] = useState<any | null>(null);
  const [legalViewMode, setLegalViewMode] = useState<'edit' | 'preview'>('edit');

  // Rules state
  const [ruleSearch, setRuleSearch] = useState('');
  const [ruleRegionFilter, setRuleRegionFilter] = useState('ALL');
  const [newRuleRegion, setNewRuleRegion] = useState('Bangladesh');
  const [newRuleTitle, setNewRuleTitle] = useState('');
  const [newRuleDisclosures, setNewRuleDisclosures] = useState('');
  const [editingRule, setEditingRule] = useState<any | null>(null);

  // Tickets state
  const [ticketFilter, setTicketFilter] = useState('ALL');
  const [ticketReplyDrafts, setTicketReplyDrafts] = useState<Record<string, string>>({});

  // Audit state
  const [auditSearch, setAuditSearch] = useState('');
  const [auditActorFilter, setAuditActorFilter] = useState('ALL');
  const [auditPage, setAuditPage] = useState(1);
  const [inspectAudit, setInspectAudit] = useState<any | null>(null);

  // Config forms
  const [sysForm, setSysForm] = useState<any | null>(null);
  const [aiForm, setAiForm] = useState<any | null>(null);
  const [key1Input, setKey1Input] = useState('');
  const [key2Input, setKey2Input] = useState('');
  const [clearKey1, setClearKey1] = useState(false);
  const [clearKey2, setClearKey2] = useState(false);
  const [aiSaving, setAiSaving] = useState(false);
  const [aiTesting, setAiTesting] = useState(false);
  const [aiFormError, setAiFormError] = useState('');
  const [aiTestResult, setAiTestResult] = useState<{
    ok: boolean;
    testedSlots: Array<{ slot: 1 | 2; status: string; latencyMs: number; model?: string; message: string }>;
  } | null>(null);
  const [newFaqQ, setNewFaqQ] = useState('');
  const [newFaqA, setNewFaqA] = useState('');

  async function loadAdminData() {
    setRefreshing(true);
    try {
      const res = await apiRequest('/api/admin/overview', { authMode: 'admin' });
      setData(res);
      setSysForm(res.systemConfig);
      setAiForm(res.aiConfig);
      if (res.legalDocs?.length && !editingDoc) {
        setEditingDoc({ ...res.legalDocs[0] });
      }
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    apiRequest('/api/admin/auth-status', { authMode: 'none' }).then(setAuthStatus).catch(() => {});
    if (getAdminToken()) {
      loadAdminData().catch(() => {
        setAdminToken(null);
        setAuthed(false);
      });
    }
  }, []);

  async function handleAdminAuth(e: FormEvent) {
    e.preventDefault();
    setAuthError('');
    try {
      const endpoint = authStatus && !authStatus.claimed ? '/api/admin/bootstrap' : '/api/admin/login';
      const res = await apiRequest<{ token: string }>(endpoint, {
        method: 'POST',
        authMode: 'none',
        body: JSON.stringify({ passcode, adminEmail }),
      });
      setAdminToken(res.token);
      setAuthed(true);
      await loadAdminData();
    } catch (err: any) {
      setAuthError(err.message);
    }
  }

  if (!authed) {
    return (
      <div className="min-h-screen bg-[#05271F] flex flex-col justify-center px-4 py-12 text-white">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="mx-auto w-full max-w-md rounded-2xl border border-white/15 bg-[#042D24] p-7 shadow-2xl"
        >
          <div className="mb-5">
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 text-xs text-white/70 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Return to Public Site
            </button>
          </div>
          <BrandMark brandName="Kordia Control Center" variant="dark" />
          <h1 className="mt-4 font-display text-xl font-bold">
            {authStatus && !authStatus.claimed ? 'Initialize Super Admin Access' : 'Super Admin Control Center'}
          </h1>
          <p className="mt-1 text-xs text-white/75">
            {authStatus && !authStatus.claimed
              ? 'First-run setup: claim your Super Admin passcode (minimum 8 characters) to lock this administrative portal.'
              : 'Restricted administrative system. Verified server-side authorization required.'}
          </p>

          {authError && <p className="mt-3 rounded-lg bg-[#DC5C5C]/20 p-2.5 text-xs text-[#FFB8B8]">{authError}</p>}

          <form onSubmit={handleAdminAuth} className="mt-5 space-y-3 text-xs">
            {authStatus && !authStatus.claimed && (
              <div>
                <label className="mb-1 block font-semibold text-white/85">Administrator Email</label>
                <input
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#05271F] px-3 py-2.5 text-white"
                />
              </div>
            )}
            <div>
              <label className="mb-1 block font-semibold text-white/85">Super Admin Passcode</label>
              <input
                type="password"
                required
                minLength={8}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter passcode"
                className="w-full rounded-lg border border-white/15 bg-[#05271F] px-3 py-2.5 text-white"
              />
            </div>
            <button
              type="submit"
              className="btn-tactile w-full rounded-xl bg-[#A5E52D] py-2.5 font-semibold text-[#042D24] hover:bg-[#8FCB20]"
            >
              {authStatus && !authStatus.claimed ? 'Claim Admin & Enter' : 'Authenticate'}
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  // Filter helpers
  const usersList: any[] = data?.users || [];
  const filteredUsers = usersList
    .filter((u) => {
      if (userStatusFilter !== 'ALL' && u.status !== userStatusFilter) return false;
      if (userPlanFilter !== 'ALL' && (u.plan_id || 'none') !== userPlanFilter) return false;
      if (userSearch.trim()) {
        const q = userSearch.toLowerCase();
        return (
          (u.email || '').toLowerCase().includes(q) ||
          (u.full_name || '').toLowerCase().includes(q) ||
          (u.workspace_name || '').toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => {
      if (userSort === 'deals') return (b.deals_count || 0) - (a.deals_count || 0);
      if (userSort === 'name') return (a.full_name || a.email).localeCompare(b.full_name || b.email);
      return (b.created_at || '').localeCompare(a.created_at || '');
    });

  const userTotalPages = Math.max(1, Math.ceil(filteredUsers.length / 10));
  const pagedUsers = filteredUsers.slice((Math.min(userPage, userTotalPages) - 1) * 10, Math.min(userPage, userTotalPages) * 10);

  const txList: any[] = data?.transactions || [];
  const filteredTx = txList.filter((t) => {
    if (txFilter !== 'ALL' && t.status !== txFilter) return false;
    if (txSearch.trim()) {
      const q = txSearch.toLowerCase();
      return (
        (t.referenceId || '').toLowerCase().includes(q) ||
        (t.workspaceName || '').toLowerCase().includes(q) ||
        (t.paymentMethod || '').toLowerCase().includes(q)
      );
    }
    return true;
  });
  const txTotalPages = Math.max(1, Math.ceil(filteredTx.length / 10));
  const pagedTx = filteredTx.slice((Math.min(txPage, txTotalPages) - 1) * 10, Math.min(txPage, txTotalPages) * 10);

  const auditList: any[] = data?.auditLogs || [];
  const filteredAudit = auditList.filter((a) => {
    if (auditActorFilter !== 'ALL' && a.actorType !== auditActorFilter) return false;
    if (auditSearch.trim()) {
      const q = auditSearch.toLowerCase();
      return (
        (a.action || '').toLowerCase().includes(q) ||
        (a.actorId || '').toLowerCase().includes(q) ||
        (a.targetType || '').toLowerCase().includes(q)
      );
    }
    return true;
  });
  const auditTotalPages = Math.max(1, Math.ceil(filteredAudit.length / 15));
  const pagedAudit = filteredAudit.slice((Math.min(auditPage, auditTotalPages) - 1) * 15, Math.min(auditPage, auditTotalPages) * 15);

  async function handleBulkUserAction(action: 'trial14' | 'suspend' | 'restore') {
    if (selectedUserIds.length === 0) return;
    await Promise.all(
      selectedUserIds.map((uid) =>
        apiRequest(`/api/admin/users/${uid}`, {
          method: 'PATCH',
          authMode: 'admin',
          body: JSON.stringify(
            action === 'trial14'
              ? { extendTrialDays: 14 }
              : { status: action === 'suspend' ? 'suspended' : 'active' }
          ),
        })
      )
    );
    setStatusMsg(`Applied ${action} to ${selectedUserIds.length} selected accounts.`);
    setSelectedUserIds([]);
    await loadAdminData();
  }

  function renderSidebarContent(isMobile = false) {
    const compact = !isMobile && sidebarCollapsed;
    return (
      <div className="flex h-full flex-col justify-between">
        <div>
          <div className="mb-5 flex items-center justify-between px-2">
            {!compact && <BrandMark brandName="Control Center" variant="dark" size="sm" />}
            {!isMobile && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed((c) => !c)}
                aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
                className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white"
              >
                {compact ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
              </button>
            )}
          </div>
          <nav className="space-y-4 text-xs">
            {ADMIN_GROUPS.map((grp) => (
              <div key={grp.group}>
                {!compact && (
                  <p className="mb-1 px-3 text-[10px] font-bold uppercase tracking-wider text-white/40">
                    {grp.group}
                  </p>
                )}
                <div className="space-y-0.5">
                  {grp.items.map(({ id, label, icon: Icon }) => {
                    const active = tab === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        title={compact ? label : undefined}
                        onClick={() => {
                          setTab(id);
                          setStatusMsg('');
                          setMobileMenuOpen(false);
                        }}
                        className={`relative flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-medium transition-colors whitespace-nowrap ${
                          active ? 'text-[#042D24] font-semibold' : 'text-white/75 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId={isMobile ? 'admin-nav-mobile' : 'admin-nav-desktop'}
                            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                            className="absolute inset-0 rounded-xl bg-[#A5E52D]"
                          />
                        )}
                        <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" />
                        {!compact && <span className="relative z-10 truncate">{label}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        <div className="space-y-1.5 border-t border-white/10 pt-3 text-xs">
          <button
            type="button"
            onClick={onExit}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-white/75 hover:bg-white/10 hover:text-white whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
            {!compact && <span>Public Website</span>}
          </button>
          <button
            type="button"
            onClick={() => {
              setAdminToken(null);
              setAuthed(false);
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[#FFB8B8] hover:bg-white/10 whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            {!compact && <span>Lock Admin Session</span>}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#F4F6F3] text-[#12241E]">
      {/* Desktop Rail */}
      <aside
        className={`hidden md:flex shrink-0 flex-col border-r border-[#E4EAE5] bg-[#042D24] p-3.5 text-white transition-all duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 z-50 flex bg-[#042D24]/60 backdrop-blur-[2px] md:hidden"
          >
            <motion.aside
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ type: 'spring', stiffness: 360, damping: 36 }}
              onClick={(e) => e.stopPropagation()}
              className="h-full w-64 bg-[#042D24] p-4 text-white"
            >
              <div className="mb-3 flex justify-end">
                <button type="button" onClick={() => setMobileMenuOpen(false)} aria-label="Close admin menu">
                  <X className="h-4 w-4 text-white" />
                </button>
              </div>
              {renderSidebarContent(true)}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex flex-1 flex-col min-w-0">
        {/* Top Admin Header */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#E4EAE5] bg-white/95 px-4 sm:px-6 backdrop-blur-sm">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open admin navigation"
              className="rounded-lg border border-[#E4EAE5] p-1.5 text-[#12241E] md:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-1.5 text-xs text-[#69756F] truncate">
              <span className="font-semibold text-[#06382D]">Control Center</span>
              <span>/</span>
              <span className="font-medium text-[#12241E] truncate">{TAB_TITLES[tab]}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {data?.metrics?.openTicketsCount > 0 && (
              <button
                type="button"
                onClick={() => setTab('tickets')}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#E6A83A]/40 bg-[#E6A83A]/10 px-3 py-1 text-xs font-semibold text-[#96620B]"
              >
                <LifeBuoy className="h-3.5 w-3.5" /> {data.metrics.openTicketsCount} Open Tickets
              </button>
            )}
            <button
              type="button"
              onClick={loadAdminData}
              disabled={refreshing}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[#E4EAE5] bg-white px-3 py-1.5 text-xs font-semibold text-[#12241E] hover:bg-[#FAFBF9]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 space-y-5 overflow-y-auto">
          {statusMsg && <ToastBanner message={statusMsg} onDismiss={() => setStatusMsg('')} />}

          {!data ? (
            <PanelCard className="p-8 text-center text-xs text-[#69756F]">
              Loading Super Admin telemetry & platform metrics...
            </PanelCard>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={tab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="space-y-6"
              >
                {/* ---------- 1. ADMIN OVERVIEW ---------- */}
                {tab === 'overview' && (
                  <>
                    <PageHeader
                      breadcrumbs={['Control Center', 'Overview']}
                      title="Platform Operations Overview"
                      description="Real-time creator workspace adoption, recurring billing metrics, AI token governance, and operational queues."
                      actions={
                        <button
                          type="button"
                          onClick={() => setTab('users')}
                          className="btn-tactile rounded-xl bg-[#06382D] px-4 py-2 text-xs font-semibold text-white"
                        >
                          Manage Creators
                        </button>
                      }
                    />

                    {/* Tier 1 KPIs */}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                      <MetricCard
                        variant="emerald"
                        label="Total Creators"
                        value={<AnimatedNumber value={data.metrics.totalUsers} />}
                        subtext={`+${data.metrics.newUsers30d} in last 30 days`}
                        icon={<Users className="h-4 w-4" />}
                      />
                      <MetricCard
                        label="Active Accounts"
                        value={<AnimatedNumber value={data.metrics.activeUsers} />}
                        subtext={`${data.metrics.suspendedUsers} suspended`}
                        icon={<CheckCircle2 className="h-4 w-4" />}
                      />
                      <MetricCard
                        label="Paid Subscribers"
                        value={<AnimatedNumber value={data.metrics.activeSubscribers} />}
                        accentColor="green"
                        subtext={`${data.metrics.trialUsers} on free/trial`}
                        icon={<Layers className="h-4 w-4" />}
                      />
                      <MetricCard
                        label="Monthly Recurring (MRR)"
                        value={<AnimatedNumber value={data.metrics.mrrBdt} formatter={(n) => `৳${Math.round(n).toLocaleString()}`} />}
                        subtext="Active paid subscriptions"
                        icon={<CreditCard className="h-4 w-4" />}
                      />
                      <MetricCard
                        label="Collected Gateway Revenue"
                        value={<AnimatedNumber value={data.metrics.totalCollectedBdt} formatter={(n) => `৳${Math.round(n).toLocaleString()}`} />}
                        accentColor="green"
                        subtext={`${data.metrics.completedTransactions} verified tx`}
                        icon={<Activity className="h-4 w-4" />}
                      />
                    </div>

                    {/* Tier 2 KPIs */}
                    <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
                      <MetricCard
                        label="Trialing Creators"
                        value={<AnimatedNumber value={data.metrics.trialUsers} />}
                        subtext="Eligible for conversion"
                      />
                      <MetricCard
                        label="Cancelled Subs"
                        value={<AnimatedNumber value={data.metrics.cancelledSubscriptions} />}
                        accentColor={data.metrics.cancelledSubscriptions > 0 ? 'amber' : 'default'}
                        subtext="Churned workspaces"
                      />
                      <MetricCard
                        label="Payment Success Rate"
                        value={`${data.metrics.paymentSuccessRate}%`}
                        accentColor={data.metrics.failedTransactions > 0 ? 'amber' : 'green'}
                        subtext={`${data.metrics.failedTransactions} failed · ${data.metrics.pendingTransactions} pending`}
                      />
                      <MetricCard
                        label="AI Requests & Tokens"
                        value={<AnimatedNumber value={data.metrics.aiCallsCount} />}
                        accentColor={data.metrics.aiFailedCount > 0 ? 'amber' : 'default'}
                        subtext={`${(data.metrics.aiTokensObserved || 0).toLocaleString()} tokens · ${data.metrics.aiFailedCount || 0} failed`}
                      />
                      <MetricCard
                        label="Workspace Records"
                        value={<AnimatedNumber value={data.metrics.totalDeals + data.metrics.totalInvoices} />}
                        subtext={`${data.metrics.totalDeals} deals · ${(data.metrics.totalStorageBytes / 1024).toFixed(1)} KB docs`}
                        icon={<Database className="h-4 w-4" />}
                      />
                    </div>

                    {/* 4 Recharts Analytics Panels */}
                    <AdminAnalyticsCharts
                      planDistribution={data.planDistribution || []}
                      aiByFeature={data.aiByFeature || []}
                      metrics={data.metrics}
                    />

                    {/* 4 Operational Panels */}
                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                      <PanelCard className="p-5">
                        <div className="mb-3 flex items-center justify-between">
                          <h3 className="font-display text-sm font-bold text-[#12241E]">Recent Registrations</h3>
                          <button type="button" onClick={() => setTab('users')} className="text-xs font-semibold text-[#06382D] hover:underline">
                            View All
                          </button>
                        </div>
                        <div className="space-y-2 text-xs">
                          {usersList.slice(0, 5).map((u) => (
                            <div
                              key={u.id}
                              onClick={() => setActiveUserDrawer(u)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => { if (e.key === 'Enter') setActiveUserDrawer(u); }}
                              className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] px-3 py-2.5 hover:border-[#06382D]/35"
                            >
                              <div className="min-w-0 pr-2">
                                <p className="font-semibold text-[#12241E] truncate">{u.full_name || u.email}</p>
                                <p className="text-[11px] text-[#69756F] truncate">
                                  {u.plan_name || 'Starter'} · {u.deals_count || 0} deals
                                </p>
                              </div>
                              <StatusChip label={u.status} tone={u.status === 'active' ? 'success' : 'danger'} />
                            </div>
                          ))}
                        </div>
                      </PanelCard>

                      <PanelCard className="p-5">
                        <div className="mb-3 flex items-center justify-between">
                          <h3 className="font-display text-sm font-bold text-[#12241E]">Recent Payment Transactions</h3>
                          <button type="button" onClick={() => setTab('transactions')} className="text-xs font-semibold text-[#06382D] hover:underline">
                            Full Ledger
                          </button>
                        </div>
                        {txList.length === 0 ? (
                          <p className="py-8 text-center text-xs text-[#69756F]">No UddoktaPay transactions recorded yet.</p>
                        ) : (
                          <div className="space-y-2 text-xs">
                            {txList.slice(0, 5).map((t) => (
                              <div
                                key={t.id}
                                onClick={() => setActiveTxDrawer(t)}
                                role="button"
                                tabIndex={0}
                                onKeyDown={(e) => { if (e.key === 'Enter') setActiveTxDrawer(t); }}
                                className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] px-3 py-2.5 hover:border-[#06382D]/35"
                              >
                                <div>
                                  <p className="font-mono-nums font-semibold text-[#12241E]">{t.referenceId}</p>
                                  <p className="text-[11px] text-[#69756F]">{t.workspaceName || t.paymentMethod || 'UddoktaPay'}</p>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono-nums font-bold">৳{t.amount}</span>
                                  <StatusChip
                                    label={t.status}
                                    tone={t.status === 'completed' ? 'success' : t.status === 'failed' ? 'danger' : 'warning'}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </PanelCard>

                      <PanelCard className="p-5">
                        <div className="mb-3 flex items-center justify-between">
                          <h3 className="font-display text-sm font-bold text-[#12241E]">Failed Payments & Open Tickets</h3>
                          <span className="text-[11px] text-[#69756F]">Requires admin review</span>
                        </div>
                        <div className="space-y-2 text-xs">
                          {txList
                            .filter((t) => t.status === 'failed')
                            .slice(0, 3)
                            .map((t) => (
                              <div key={t.id} className="flex items-center justify-between rounded-xl border border-[#DC5C5C]/30 bg-[#DC5C5C]/5 px-3 py-2">
                                <span>
                                  <strong>Failed Payment:</strong> {t.referenceId} (৳{t.amount})
                                </span>
                                <button type="button" onClick={() => setActiveTxDrawer(t)} className="font-semibold text-[#DC5C5C] hover:underline">
                                  Inspect
                                </button>
                              </div>
                            ))}
                          {(data.tickets || [])
                            .filter((tk: any) => tk.status === 'open' || tk.status === 'in_progress')
                            .slice(0, 4)
                            .map((tk: any) => (
                              <div key={tk.id} className="flex items-center justify-between rounded-xl border border-[#E6A83A]/40 bg-[#E6A83A]/10 px-3 py-2">
                                <span className="truncate pr-2">
                                  <strong>Ticket:</strong> {tk.subject} ({tk.userEmail})
                                </span>
                                <button type="button" onClick={() => setTab('tickets')} className="shrink-0 font-semibold text-[#96620B] hover:underline">
                                  Reply
                                </button>
                              </div>
                            ))}
                          {txList.filter((t) => t.status === 'failed').length === 0 &&
                            (data.tickets || []).filter((tk: any) => tk.status === 'open' || tk.status === 'in_progress').length === 0 && (
                              <p className="py-6 text-center text-[#69756F]">All payment and support queues are clear.</p>
                            )}
                        </div>
                      </PanelCard>

                      <PanelCard className="p-5">
                        <div className="mb-3 flex items-center justify-between">
                          <h3 className="font-display text-sm font-bold text-[#12241E]">System Activity Feed</h3>
                          <button type="button" onClick={() => setTab('audit')} className="text-xs font-semibold text-[#06382D] hover:underline">
                            Audit Logs
                          </button>
                        </div>
                        <div className="space-y-2 text-xs">
                          {auditList.slice(0, 5).map((log) => (
                            <div key={log.id} className="flex items-center justify-between border-b border-[#E4EAE5] pb-2 last:border-b-0">
                              <span className="truncate pr-2">
                                <strong className="text-[#06382D]">{log.action}</strong> · {log.actorId}
                              </span>
                              <span className="font-mono-nums text-[11px] text-[#69756F] shrink-0">
                                {String(log.createdAt).slice(0, 16)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </PanelCard>
                    </div>
                  </>
                )}

                {/* ---------- 2. USERS & SUBSCRIPTIONS ---------- */}
                {tab === 'users' && (
                  <>
                    <PageHeader
                      breadcrumbs={['Control Center', 'Users & Subscriptions']}
                      title="Users & Subscription Management"
                      description="Inspect creator workspaces, adjust plan assignments, extend trials, or suspend accounts."
                    />

                    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                      <MetricCard variant="emerald" label="Total Users" value={<AnimatedNumber value={data.metrics.totalUsers} />} />
                      <MetricCard label="Active Accounts" value={<AnimatedNumber value={data.metrics.activeUsers} />} accentColor="green" />
                      <MetricCard label="Trialing" value={<AnimatedNumber value={data.metrics.trialUsers} />} />
                      <MetricCard label="Suspended" value={<AnimatedNumber value={data.metrics.suspendedUsers} />} accentColor={data.metrics.suspendedUsers > 0 ? 'red' : 'default'} />
                    </div>

                    <PanelCard className="p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <div className="relative flex-1 min-w-[200px]">
                          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#69756F]" />
                          <input
                            type="search"
                            value={userSearch}
                            onChange={(e) => {
                              setUserSearch(e.target.value);
                              setUserPage(1);
                            }}
                            placeholder="Search email, creator name, or studio..."
                            className="w-full rounded-lg border border-[#E4EAE5] bg-[#FAFBF9] py-2 pl-8 pr-3"
                          />
                        </div>
                        <select
                          aria-label="Filter users by account status"
                          value={userStatusFilter}
                          onChange={(e) => {
                            setUserStatusFilter(e.target.value);
                            setUserPage(1);
                          }}
                          className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-2"
                        >
                          <option value="ALL">All Statuses</option>
                          <option value="active">Active</option>
                          <option value="suspended">Suspended</option>
                        </select>
                        <select
                          aria-label="Filter users by plan"
                          value={userPlanFilter}
                          onChange={(e) => {
                            setUserPlanFilter(e.target.value);
                            setUserPage(1);
                          }}
                          className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-2"
                        >
                          <option value="ALL">All Plans</option>
                          {(data.plans || []).map((p: any) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label="Sort users"
                          value={userSort}
                          onChange={(e) => setUserSort(e.target.value as any)}
                          className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-2"
                        >
                          <option value="newest">Sort: Newest</option>
                          <option value="deals">Sort: Most Deals</option>
                          <option value="name">Sort: Name A-Z</option>
                        </select>
                      </div>

                      {selectedUserIds.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#06382D]/20 bg-[#06382D]/5 px-3.5 py-2 text-xs">
                          <span className="font-semibold text-[#06382D]">{selectedUserIds.length} creator(s) selected</span>
                          <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => handleBulkUserAction('trial14')} className="rounded-lg bg-white border border-[#E4EAE5] px-2.5 py-1 font-semibold">
                              +14d Trial
                            </button>
                            <button type="button" onClick={() => handleBulkUserAction('restore')} className="rounded-lg bg-[#A5E52D] px-2.5 py-1 font-semibold text-[#042D24]">
                              Restore
                            </button>
                            <button type="button" onClick={() => handleBulkUserAction('suspend')} className="rounded-lg border border-[#DC5C5C]/40 bg-white px-2.5 py-1 font-semibold text-[#DC5C5C]">
                              Suspend
                            </button>
                          </div>
                        </div>
                      )}
                    </PanelCard>

                    <PanelCard className="overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-[#E4EAE5] bg-[#FAFBF9] text-[#69756F]">
                            <tr>
                              <th className="px-3 py-3 w-8">
                                <input
                                  type="checkbox"
                                  aria-label="Select all users on page"
                                  checked={pagedUsers.length > 0 && pagedUsers.every((u) => selectedUserIds.includes(u.id))}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setSelectedUserIds(Array.from(new Set([...selectedUserIds, ...pagedUsers.map((u) => u.id)])));
                                    } else {
                                      const pageSet = new Set(pagedUsers.map((u) => u.id));
                                      setSelectedUserIds(selectedUserIds.filter((id) => !pageSet.has(id)));
                                    }
                                  }}
                                />
                              </th>
                              <th className="px-4 py-3 font-semibold">Creator & Workspace</th>
                              <th className="px-4 py-3 font-semibold">Plan & Billing</th>
                              <th className="px-4 py-3 text-right font-semibold">Workspace Usage</th>
                              <th className="px-4 py-3 font-semibold">Account Status</th>
                              <th className="px-4 py-3 text-right font-semibold">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E4EAE5]">
                            {pagedUsers.map((u) => (
                              <tr key={u.id} className="hover:bg-[#FAFBF9]">
                                <td className="px-3 py-3">
                                  <input
                                    type="checkbox"
                                    aria-label={`Select ${u.email}`}
                                    checked={selectedUserIds.includes(u.id)}
                                    onChange={(e) => {
                                      setSelectedUserIds(
                                        e.target.checked
                                          ? [...selectedUserIds, u.id]
                                          : selectedUserIds.filter((id) => id !== u.id)
                                      );
                                    }}
                                  />
                                </td>
                                <td className="px-4 py-3">
                                  <button
                                    type="button"
                                    onClick={() => setActiveUserDrawer(u)}
                                    className="text-left hover:underline"
                                  >
                                    <p className="font-semibold text-[#12241E]">{u.full_name || 'Unnamed'}</p>
                                    <p className="text-[#69756F]">{u.email}</p>
                                  </button>
                                </td>
                                <td className="px-4 py-3">
                                  <span className="font-medium text-[#12241E]">{u.plan_name || 'Starter'}</span>{' '}
                                  <span className="text-[#69756F]">({u.sub_status || 'trialing'})</span>
                                </td>
                                <td className="px-4 py-3 text-right font-mono-nums text-[#69756F]">
                                  {u.deals_count || 0} deals · {u.invoices_count || 0} inv
                                </td>
                                <td className="px-4 py-3">
                                  <StatusChip label={u.status} tone={u.status === 'active' ? 'success' : 'danger'} />
                                </td>
                                <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => setActiveUserDrawer(u)}
                                    className="rounded-lg border border-[#E4EAE5] px-2.5 py-1 font-semibold text-[#06382D] hover:bg-[#FAFBF9]"
                                  >
                                    Inspect
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await apiRequest(`/api/admin/users/${u.id}`, {
                                        method: 'PATCH',
                                        authMode: 'admin',
                                        body: JSON.stringify({ status: u.status === 'active' ? 'suspended' : 'active' }),
                                      });
                                      setStatusMsg(`Updated account status for ${u.email}`);
                                      await loadAdminData();
                                    }}
                                    className="rounded-lg border border-[#E4EAE5] px-2.5 py-1 text-[#DC5C5C] hover:bg-[#FAFBF9]"
                                  >
                                    {u.status === 'active' ? 'Suspend' : 'Restore'}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <PaginationBar
                        page={Math.min(userPage, userTotalPages)}
                        totalPages={userTotalPages}
                        totalItems={filteredUsers.length}
                        onPageChange={setUserPage}
                      />
                    </PanelCard>
                  </>
                )}

                {/* ---------- 3. PLANS & PRICING ---------- */}
                {tab === 'plans' && (
                  <>
                    <PageHeader
                      breadcrumbs={['Control Center', 'Plans & Pricing']}
                      title="Configurable Subscription Plans"
                      description="Manage BDT & USD pricing, promotional badges, included feature lists, and usage limits synced live to public pricing."
                    />

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                      {data.plans.map((p: any) => {
                        const dist = (data.planDistribution || []).find((d: any) => d.name === p.name);
                        return (
                          <PanelCard key={p.id} className="p-5 text-xs flex flex-col justify-between gap-4">
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <h3 className="font-display text-base font-bold text-[#12241E]">{p.name}</h3>
                                <StatusChip label={p.isActive ? 'Active' : 'Hidden'} tone={p.isActive ? 'success' : 'neutral'} />
                              </div>
                              <p className="mt-2 font-mono-nums text-xl font-bold text-[#06382D]">
                                ৳{p.priceBdt} / ${p.priceUsd} <span className="text-xs font-normal text-[#69756F]">/ {p.billingInterval}</span>
                              </p>
                              <p className="mt-1 text-[#69756F]">{p.description}</p>
                              {dist && (
                                <p className="mt-2 font-mono-nums text-[11px] font-semibold text-[#06382D]">
                                  {dist.subscribers} workspaces · ৳{dist.mrrBdt.toLocaleString()} MRR
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPlan({ ...p });
                                setPlanFeaturesText((p.features || []).join('\n'));
                                setPlanLimitsText(JSON.stringify(p.usageLimits || {}, null, 2));
                              }}
                              className="btn-tactile rounded-xl bg-[#06382D] px-4 py-2 font-semibold text-white"
                            >
                              Edit Plan Configuration
                            </button>
                          </PanelCard>
                        );
                      })}
                    </div>

                    <AnimatedDrawer
                      open={Boolean(editingPlan)}
                      onClose={() => setEditingPlan(null)}
                      ariaLabel="Edit Subscription Plan"
                      maxWidth="max-w-xl"
                    >
                      {editingPlan && (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            let parsedLimits = editingPlan.usageLimits || {};
                            try {
                              parsedLimits = JSON.parse(planLimitsText);
                            } catch {
                              // keep existing if JSON malformed
                            }
                            await apiRequest(`/api/admin/plans/${editingPlan.id}`, {
                              method: 'PUT',
                              authMode: 'admin',
                              body: JSON.stringify({
                                ...editingPlan,
                                features: planFeaturesText.split('\n').map((l) => l.trim()).filter(Boolean),
                                usageLimits: parsedLimits,
                              }),
                            });
                            setEditingPlan(null);
                            setStatusMsg('Subscription plan updated and reflected on public pricing.');
                            await loadAdminData();
                            await onPublicDataUpdated();
                          }}
                          className="space-y-4 text-xs"
                        >
                          <div className="flex items-center justify-between border-b border-[#E4EAE5] pb-3">
                            <h3 className="font-display text-lg font-bold">Editing Plan: {editingPlan.name}</h3>
                            <button type="button" onClick={() => setEditingPlan(null)} aria-label="Close">
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="mb-1 block font-semibold">Plan Name</label>
                              <input type="text" value={editingPlan.name} onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
                            </div>
                            <div>
                              <label className="mb-1 block font-semibold">Target Audience</label>
                              <input type="text" value={editingPlan.targetAudience || ''} onChange={(e) => setEditingPlan({ ...editingPlan, targetAudience: e.target.value })} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
                            </div>
                            <div>
                              <label className="mb-1 block font-semibold">Price (BDT)</label>
                              <input type="number" value={editingPlan.priceBdt} onChange={(e) => setEditingPlan({ ...editingPlan, priceBdt: Number(e.target.value) })} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2 font-mono-nums" />
                            </div>
                            <div>
                              <label className="mb-1 block font-semibold">Price (USD)</label>
                              <input type="number" value={editingPlan.priceUsd} onChange={(e) => setEditingPlan({ ...editingPlan, priceUsd: Number(e.target.value) })} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2 font-mono-nums" />
                            </div>
                            <div>
                              <label className="mb-1 block font-semibold">Billing Interval</label>
                              <select value={editingPlan.billingInterval} onChange={(e) => setEditingPlan({ ...editingPlan, billingInterval: e.target.value })} className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2">
                                <option value="monthly">monthly</option>
                                <option value="annual">annual</option>
                              </select>
                            </div>
                            <div>
                              <label className="mb-1 block font-semibold">Promo Badge</label>
                              <input type="text" value={editingPlan.promoBadge || ''} onChange={(e) => setEditingPlan({ ...editingPlan, promoBadge: e.target.value })} placeholder="e.g. Most Popular" className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
                            </div>
                          </div>
                          <div>
                            <label className="mb-1 block font-semibold">Description</label>
                            <input type="text" value={editingPlan.description} onChange={(e) => setEditingPlan({ ...editingPlan, description: e.target.value })} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
                          </div>
                          <div>
                            <label className="mb-1 block font-semibold">Features (one per line)</label>
                            <textarea rows={5} value={planFeaturesText} onChange={(e) => setPlanFeaturesText(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] p-3" />
                          </div>
                          <div>
                            <label className="mb-1 block font-semibold">Usage Limits (JSON)</label>
                            <textarea rows={4} value={planLimitsText} onChange={(e) => setPlanLimitsText(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] p-3 font-mono-nums" />
                          </div>
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input type="checkbox" checked={Boolean(editingPlan.isActive)} onChange={(e) => setEditingPlan({ ...editingPlan, isActive: e.target.checked })} />
                            <span>Plan active and visible on public pricing</span>
                          </label>
                          <div className="flex gap-2 pt-2">
                            <button type="submit" className="btn-tactile rounded-xl bg-[#A5E52D] px-5 py-2 font-semibold text-[#042D24]">
                              Save Plan Updates
                            </button>
                            <button type="button" onClick={() => setEditingPlan(null)} className="rounded-xl border border-[#E4EAE5] px-4 py-2">
                              Cancel
                            </button>
                          </div>
                        </form>
                      )}
                    </AnimatedDrawer>
                  </>
                )}

                {/* ---------- 4. PAYMENT LOGS ---------- */}
                {tab === 'transactions' && (
                  <>
                    <PageHeader
                      breadcrumbs={['Control Center', 'Payment Logs']}
                      title="UddoktaPay Payment Transactions"
                      description="Inspect gateway verification receipts, failed checkouts, and export CSV reconciliation logs."
                      actions={
                        <button
                          type="button"
                          onClick={() =>
                            downloadCsv(
                              'admin-transactions.csv',
                              ['Reference', 'Workspace', 'Plan', 'Amount', 'Currency', 'Method', 'Status', 'Created'],
                              filteredTx.map((t) => [t.referenceId, t.workspaceName, t.planName, t.amount, t.currency, t.paymentMethod, t.status, t.createdAt])
                            )
                          }
                          className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#06382D] px-4 py-2 text-xs font-semibold text-white"
                        >
                          <Download className="h-3.5 w-3.5" /> Export CSV
                        </button>
                      }
                    />

                    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                      <MetricCard variant="emerald" label="Total Transactions" value={<AnimatedNumber value={txList.length} />} />
                      <MetricCard label="Completed" value={<AnimatedNumber value={data.metrics.completedTransactions} />} accentColor="green" />
                      <MetricCard label="Pending" value={<AnimatedNumber value={data.metrics.pendingTransactions} />} accentColor="amber" />
                      <MetricCard label="Failed" value={<AnimatedNumber value={data.metrics.failedTransactions} />} accentColor={data.metrics.failedTransactions > 0 ? 'red' : 'default'} />
                    </div>

                    {data.metrics.failedTransactions > 0 && (
                      <div className="flex items-center gap-2.5 rounded-xl border border-[#DC5C5C]/40 bg-[#DC5C5C]/10 px-4 py-3 text-xs text-[#9C2B2B]">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>
                          {data.metrics.failedTransactions} failed payment transaction(s) recorded. Click any row below to inspect the raw gateway payload.
                        </span>
                      </div>
                    )}

                    <PanelCard className="p-3.5">
                      <div className="flex flex-wrap gap-3 text-xs">
                        <div className="relative flex-1 min-w-[200px]">
                          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#69756F]" />
                          <input
                            type="search"
                            value={txSearch}
                            onChange={(e) => {
                              setTxSearch(e.target.value);
                              setTxPage(1);
                            }}
                            placeholder="Search reference ID, workspace, or payment method..."
                            className="w-full rounded-lg border border-[#E4EAE5] bg-[#FAFBF9] py-2 pl-8 pr-3"
                          />
                        </div>
                        <select
                          aria-label="Filter transactions by status"
                          value={txFilter}
                          onChange={(e) => {
                            setTxFilter(e.target.value);
                            setTxPage(1);
                          }}
                          className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-2"
                        >
                          <option value="ALL">All Statuses</option>
                          <option value="completed">Completed</option>
                          <option value="pending">Pending</option>
                          <option value="failed">Failed</option>
                        </select>
                      </div>
                    </PanelCard>

                    <PanelCard className="overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-[#E4EAE5] bg-[#FAFBF9] text-[#69756F]">
                            <tr>
                              <th className="px-4 py-3 font-semibold">Reference</th>
                              <th className="px-4 py-3 font-semibold">Workspace · Plan</th>
                              <th className="px-4 py-3 text-right font-semibold">Amount</th>
                              <th className="px-4 py-3 font-semibold">Method</th>
                              <th className="px-4 py-3 font-semibold">Status</th>
                              <th className="px-4 py-3 text-right font-semibold">Payload</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E4EAE5]">
                            {pagedTx.length === 0 ? (
                              <tr>
                                <td colSpan={6} className="px-4 py-8 text-center text-[#69756F]">
                                  No transactions match filters.
                                </td>
                              </tr>
                            ) : (
                              pagedTx.map((t) => (
                                <tr key={t.id} className="hover:bg-[#FAFBF9]">
                                  <td className="px-4 py-3 font-mono-nums font-semibold">{t.referenceId}</td>
                                  <td className="px-4 py-3">
                                    <p className="font-medium text-[#12241E]">{t.workspaceName || 'Workspace'}</p>
                                    <p className="text-[11px] text-[#69756F]">{t.planName || 'Plan'}</p>
                                  </td>
                                  <td className="px-4 py-3 text-right font-mono-nums font-semibold">
                                    ৳{t.amount} {t.currency}
                                  </td>
                                  <td className="px-4 py-3">{t.paymentMethod || 'UddoktaPay'}</td>
                                  <td className="px-4 py-3">
                                    <StatusChip
                                      label={t.status}
                                      tone={t.status === 'completed' ? 'success' : t.status === 'failed' ? 'danger' : 'warning'}
                                    />
                                  </td>
                                  <td className="px-4 py-3 text-right">
                                    <button
                                      type="button"
                                      onClick={() => setActiveTxDrawer(t)}
                                      className="rounded-lg border border-[#E4EAE5] px-2.5 py-1 font-semibold text-[#06382D] hover:bg-white"
                                    >
                                      Inspect JSON
                                    </button>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                      <PaginationBar page={Math.min(txPage, txTotalPages)} totalPages={txTotalPages} totalItems={filteredTx.length} onPageChange={setTxPage} />
                    </PanelCard>
                  </>
                )}

                {/* ---------- 5. FREELLMAPI PROVIDER & AI MONITORING ---------- */}
                {tab === 'ai' && aiForm && (
                  <>
                    <PageHeader
                      breadcrumbs={['Control Center', 'AI Monitoring']}
                      title="FreeLLMAPI Provider & AI Monitoring"
                      description="Configure encrypted FreeLLMAPI dual API keys, test live connectivity, inspect available models, and audit token usage."
                      actions={
                        <button
                          type="button"
                          disabled={aiTesting}
                          onClick={async () => {
                            setAiTesting(true);
                            setAiFormError('');
                            try {
                              const res = await apiRequest<{
                                ok: boolean;
                                config: any;
                                testedSlots: Array<{ slot: 1 | 2; status: string; latencyMs: number; model?: string; message: string }>;
                              }>('/api/admin/ai-test', {
                                method: 'POST',
                                authMode: 'admin',
                              });
                              setAiForm(res.config);
                              setAiTestResult({ ok: res.ok, testedSlots: res.testedSlots || [] });
                              setStatusMsg(res.ok ? 'FreeLLMAPI connection verified.' : 'FreeLLMAPI connection test reported issues.');
                              await loadAdminData();
                            } catch (err: any) {
                              setAiFormError(err.message || 'Unable to test FreeLLMAPI connection.');
                            } finally {
                              setAiTesting(false);
                            }
                          }}
                          className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#06382D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#042D24] disabled:opacity-60"
                        >
                          {aiTesting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlugZap className="h-3.5 w-3.5" />}
                          <span>Test API Connection</span>
                        </button>
                      }
                    />

                    {/* Provider Status & Honest Balance Cards */}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      <MetricCard
                        variant="emerald"
                        label="Connection Status"
                        value={
                          aiForm.lastConnectionStatus === 'connected'
                            ? 'Connected'
                            : aiForm.lastConnectionStatus === 'degraded'
                            ? 'Fallback Active'
                            : aiForm.lastConnectionStatus === 'error'
                            ? 'Error'
                            : 'Unconfigured'
                        }
                        subtext={
                          aiForm.lastConnectionAt
                            ? `Last OK: ${new Date(aiForm.lastConnectionAt).toLocaleString()}`
                            : aiForm.lastConnectionMessage || 'No test executed yet'
                        }
                        icon={<PlugZap className="h-4 w-4" />}
                      />
                      <MetricCard
                        label="Active Model Strategy"
                        value={aiForm.model || 'auto'}
                        subtext={`${(aiForm.discoveredModels || []).length} discovered routes`}
                        icon={<Sparkles className="h-4 w-4" />}
                      />
                      <MetricCard
                        label="Observed App Tokens"
                        value={<AnimatedNumber value={data.metrics.aiTokensObserved || 0} />}
                        subtext={`${(data.metrics.aiInputTokens || 0).toLocaleString()} in · ${(data.metrics.aiOutputTokens || 0).toLocaleString()} out`}
                        icon={<Cpu className="h-4 w-4" />}
                      />
                      <MetricCard
                        label="Provider Credit Balance"
                        value="Unavailable"
                        accentColor="amber"
                        subtext="FreeLLMAPI has no paid credit balance API"
                        icon={<AlertTriangle className="h-4 w-4" />}
                      />
                    </div>

                    {/* Honest Provider Balance & Usage Disclosure */}
                    <PanelCard className="p-4 text-xs">
                      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-sm font-bold text-[#12241E]">Provider Telemetry & Balance Transparency</span>
                            <StatusChip
                              label={
                                aiForm.providerUsageSupported === true
                                  ? 'Provider /usage Supported'
                                  : aiForm.providerUsageSupported === false
                                  ? 'Provider /usage Not Exposed'
                                  : 'Usage Endpoint Unchecked'
                              }
                              tone={aiForm.providerUsageSupported ? 'success' : 'neutral'}
                            />
                          </div>
                          <p className="text-[#69756F]">{aiForm.balanceNotice}</p>
                        </div>
                        {aiForm.providerUsageSupported && aiForm.providerUsageSnapshot && (
                          <pre className="max-w-md overflow-x-auto rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-2.5 font-mono text-[11px] text-[#06382D]">
                            {JSON.stringify(aiForm.providerUsageSnapshot, null, 2)}
                          </pre>
                        )}
                      </div>
                    </PanelCard>

                    {aiTestResult && (
                      <PanelCard className="p-4 text-xs space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-display text-sm font-bold text-[#12241E]">Live Connection Test Results</span>
                          <StatusChip label={aiTestResult.ok ? 'Passed' : 'Failed'} tone={aiTestResult.ok ? 'success' : 'danger'} />
                        </div>
                        {aiTestResult.testedSlots.length === 0 ? (
                          <p className="text-[#69756F]">No enabled API keys available to test.</p>
                        ) : (
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {aiTestResult.testedSlots.map((slot) => (
                              <div key={slot.slot} className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-[#12241E]">API Key {slot.slot}</span>
                                  <StatusChip
                                    label={`${slot.status} · ${slot.latencyMs}ms`}
                                    tone={slot.status === 'valid' ? 'success' : slot.status === 'rate_limited' ? 'warning' : 'danger'}
                                  />
                                </div>
                                <p className="mt-1 text-[#69756F]">
                                  {slot.message}
                                  {slot.model ? ` (model: ${slot.model})` : ''}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </PanelCard>
                    )}

                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                      {/* Settings Form */}
                      <PanelCard className="p-6 self-start">
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            setAiSaving(true);
                            setAiFormError('');
                            try {
                              const payload: Record<string, unknown> = {
                                baseUrl: aiForm.baseUrl,
                                model: aiForm.model,
                                key1Enabled: Boolean(aiForm.key1Enabled),
                                key2Enabled: Boolean(aiForm.key2Enabled),
                                clearKey1,
                                clearKey2,
                                extractionEnabled: Boolean(aiForm.extractionEnabled),
                                complianceEnabled: Boolean(aiForm.complianceEnabled),
                                assistantEnabled: Boolean(aiForm.assistantEnabled),
                                extractionInstructions: aiForm.extractionInstructions,
                                complianceInstructions: aiForm.complianceInstructions,
                              };
                              if (key1Input.trim()) payload.key1Input = key1Input.trim();
                              if (key2Input.trim()) payload.key2Input = key2Input.trim();

                              const res = await apiRequest<{ ok: boolean; aiConfig: any }>('/api/admin/ai-config', {
                                method: 'PUT',
                                authMode: 'admin',
                                body: JSON.stringify(payload),
                              });
                              setAiForm(res.aiConfig);
                              setKey1Input('');
                              setKey2Input('');
                              setClearKey1(false);
                              setClearKey2(false);
                              setStatusMsg('FreeLLMAPI configuration updated securely (keys encrypted at rest).');
                              await loadAdminData();
                              await onPublicDataUpdated();
                            } catch (err: any) {
                              setAiFormError(err.message || 'Unable to save FreeLLMAPI configuration.');
                            } finally {
                              setAiSaving(false);
                            }
                          }}
                          className="space-y-4 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="flex items-center gap-2 font-display text-base font-bold text-[#12241E]">
                              <KeyRound className="h-4 w-4 text-[#06382D]" /> FreeLLMAPI Credentials & Routing
                            </h3>
                            <StatusChip label="AES-256-GCM Encrypted" tone="emerald" />
                          </div>

                          {aiFormError && (
                            <div className="rounded-xl border border-[#DC5C5C]/40 bg-[#DC5C5C]/10 p-3 text-[#9C2B2B]">
                              {aiFormError}
                            </div>
                          )}

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label className="mb-1 block font-semibold">Provider Base URL</label>
                              <input
                                type="url"
                                required
                                value={aiForm.baseUrl || ''}
                                onChange={(e) => setAiForm({ ...aiForm, baseUrl: e.target.value })}
                                placeholder="https://freellmapi.com/v1"
                                className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2 font-mono text-[11px]"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block font-semibold">Model / Routing Tier</label>
                              <select
                                value={
                                  (aiForm.discoveredModels || []).includes(aiForm.model)
                                    ? aiForm.model
                                    : '__custom__'
                                }
                                onChange={(e) => {
                                  if (e.target.value !== '__custom__') {
                                    setAiForm({ ...aiForm, model: e.target.value });
                                  }
                                }}
                                className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2"
                              >
                                {Array.from(
                                  new Set(['auto', 'auto:smart', 'auto:fast', 'auto:reliable', 'auto:balanced', ...(aiForm.discoveredModels || [])])
                                ).map((m: string) => (
                                  <option key={m} value={m}>
                                    {m}
                                  </option>
                                ))}
                                <option value="__custom__">Custom model ID...</option>
                              </select>
                            </div>
                          </div>

                          <div>
                            <label className="mb-1 block font-semibold">Active Model Override (or enter exact model ID)</label>
                            <input
                              type="text"
                              value={aiForm.model || ''}
                              onChange={(e) => setAiForm({ ...aiForm, model: e.target.value })}
                              placeholder="auto"
                              className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2 font-mono text-[11px]"
                            />
                          </div>

                          {/* Key 1 */}
                          <div className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3.5 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-[#12241E]">FreeLLMAPI Key 1 (Primary)</span>
                                <StatusChip
                                  label={aiForm.key1Configured ? aiForm.key1Status : 'unconfigured'}
                                  tone={
                                    aiForm.key1Status === 'valid'
                                      ? 'success'
                                      : aiForm.key1Status === 'invalid' || aiForm.key1Status === 'error'
                                      ? 'danger'
                                      : aiForm.key1Status === 'rate_limited'
                                      ? 'warning'
                                      : 'neutral'
                                  }
                                />
                              </div>
                              <label className="flex items-center gap-1.5 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(aiForm.key1Enabled)}
                                  onChange={(e) => setAiForm({ ...aiForm, key1Enabled: e.target.checked })}
                                />
                                <span>Enabled</span>
                              </label>
                            </div>
                            <input
                              type="password"
                              autoComplete="new-password"
                              value={key1Input}
                              onChange={(e) => {
                                setKey1Input(e.target.value);
                                if (e.target.value) setClearKey1(false);
                              }}
                              placeholder={
                                aiForm.key1Configured
                                  ? `Stored: ${aiForm.key1Masked} (leave blank to keep existing)`
                                  : 'Enter FreeLLMAPI Key 1...'
                              }
                              className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2 font-mono text-[11px]"
                            />
                            {aiForm.key1Configured && (
                              <label className="flex items-center gap-1.5 text-[11px] text-[#DC5C5C] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={clearKey1}
                                  onChange={(e) => {
                                    setClearKey1(e.target.checked);
                                    if (e.target.checked) setKey1Input('');
                                  }}
                                />
                                <span>Remove stored Key 1 on save</span>
                              </label>
                            )}
                            {aiForm.key1LastError && (
                              <p className="rounded-lg bg-[#DC5C5C]/10 px-2.5 py-1.5 text-[11px] text-[#9C2B2B]">
                                {aiForm.key1LastError}
                              </p>
                            )}
                          </div>

                          {/* Key 2 */}
                          <div className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3.5 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-[#12241E]">FreeLLMAPI Key 2 (Failover Backup)</span>
                                <StatusChip
                                  label={aiForm.key2Configured ? aiForm.key2Status : 'unconfigured'}
                                  tone={
                                    aiForm.key2Status === 'valid'
                                      ? 'success'
                                      : aiForm.key2Status === 'invalid' || aiForm.key2Status === 'error'
                                      ? 'danger'
                                      : aiForm.key2Status === 'rate_limited'
                                      ? 'warning'
                                      : 'neutral'
                                  }
                                />
                              </div>
                              <label className="flex items-center gap-1.5 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(aiForm.key2Enabled)}
                                  onChange={(e) => setAiForm({ ...aiForm, key2Enabled: e.target.checked })}
                                />
                                <span>Enabled</span>
                              </label>
                            </div>
                            <input
                              type="password"
                              autoComplete="new-password"
                              value={key2Input}
                              onChange={(e) => {
                                setKey2Input(e.target.value);
                                if (e.target.value) setClearKey2(false);
                              }}
                              placeholder={
                                aiForm.key2Configured
                                  ? `Stored: ${aiForm.key2Masked} (leave blank to keep existing)`
                                  : 'Enter FreeLLMAPI Key 2 (optional fallback)...'
                              }
                              className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2 font-mono text-[11px]"
                            />
                            {aiForm.key2Configured && (
                              <label className="flex items-center gap-1.5 text-[11px] text-[#DC5C5C] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={clearKey2}
                                  onChange={(e) => {
                                    setClearKey2(e.target.checked);
                                    if (e.target.checked) setKey2Input('');
                                  }}
                                />
                                <span>Remove stored Key 2 on save</span>
                              </label>
                            )}
                            {aiForm.key2LastError && (
                              <p className="rounded-lg bg-[#DC5C5C]/10 px-2.5 py-1.5 text-[11px] text-[#9C2B2B]">
                                {aiForm.key2LastError}
                              </p>
                            )}
                          </div>

                          {/* Feature toggles & instructions */}
                          <div className="grid grid-cols-1 gap-2 rounded-xl border border-[#E4EAE5] p-3 sm:grid-cols-3">
                            <label className="flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(aiForm.extractionEnabled)}
                                onChange={(e) => setAiForm({ ...aiForm, extractionEnabled: e.target.checked })}
                              />
                              <span>Deal & Contract Extraction</span>
                            </label>
                            <label className="flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(aiForm.complianceEnabled)}
                                onChange={(e) => setAiForm({ ...aiForm, complianceEnabled: e.target.checked })}
                              />
                              <span>Compliance Review</span>
                            </label>
                            <label className="flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(aiForm.assistantEnabled)}
                                onChange={(e) => setAiForm({ ...aiForm, assistantEnabled: e.target.checked })}
                              />
                              <span>Insights & Assistant</span>
                            </label>
                          </div>

                          <div>
                            <label className="mb-1 block font-semibold">Deal & Contract Extraction Instructions</label>
                            <textarea
                              rows={2}
                              value={aiForm.extractionInstructions || ''}
                              onChange={(e) => setAiForm({ ...aiForm, extractionInstructions: e.target.value })}
                              className="w-full rounded-lg border border-[#E4EAE5] p-2.5"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block font-semibold">Compliance Assessment Instructions</label>
                            <textarea
                              rows={2}
                              value={aiForm.complianceInstructions || ''}
                              onChange={(e) => setAiForm({ ...aiForm, complianceInstructions: e.target.value })}
                              className="w-full rounded-lg border border-[#E4EAE5] p-2.5"
                            />
                          </div>

                          <button
                            type="submit"
                            disabled={aiSaving}
                            className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[#06382D] px-5 py-2.5 font-semibold text-white hover:bg-[#042D24] disabled:opacity-60"
                          >
                            {aiSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            <span>Save AI Configuration</span>
                          </button>
                        </form>
                      </PanelCard>

                      {/* Usage Analytics & Logs */}
                      <div className="space-y-5">
                        <PanelCard className="p-5 text-xs">
                          <div className="mb-3 flex items-center justify-between">
                            <h3 className="font-display text-sm font-bold text-[#12241E]">Requests Over Time (Last 14 Days)</h3>
                            <span className="text-[11px] text-[#69756F]">Calls & observed tokens</span>
                          </div>
                          <div className="h-48">
                            {(data.aiTimeline || []).length === 0 ? (
                              <div className="flex h-full items-center justify-center text-[#69756F]">
                                No FreeLLMAPI requests logged in the last 14 days.
                              </div>
                            ) : (
                              <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={data.aiTimeline}>
                                  <CartesianGrid strokeDasharray="3 3" stroke="#E4EAE5" vertical={false} />
                                  <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#69756F' }} />
                                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#69756F' }} />
                                  <Tooltip />
                                  <Area type="monotone" dataKey="calls" name="Requests" stroke="#06382D" fill="#A5E52D" fillOpacity={0.35} />
                                  <Area type="monotone" dataKey="failures" name="Failures" stroke="#DC5C5C" fill="#DC5C5C" fillOpacity={0.18} />
                                </AreaChart>
                              </ResponsiveContainer>
                            )}
                          </div>
                        </PanelCard>

                        <PanelCard className="p-5 space-y-3 text-xs">
                          <h3 className="font-display text-sm font-bold text-[#12241E]">Feature Breakdown</h3>
                          {(data.aiByFeature || []).length === 0 ? (
                            <p className="text-[#69756F]">No AI features invoked yet.</p>
                          ) : (
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              {(data.aiByFeature || []).map((f: any) => (
                                <div key={f.feature} className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold text-[#06382D] truncate">{f.feature}</span>
                                    <span className="font-mono-nums text-[11px] text-[#69756F]">{f.successes}/{f.calls} ok</span>
                                  </div>
                                  <p className="mt-1 font-mono-nums font-bold text-[#12241E]">
                                    {(f.tokens || 0).toLocaleString()} tokens
                                  </p>
                                  <p className="text-[11px] text-[#69756F]">
                                    {(f.inputTokens || 0).toLocaleString()} in · {(f.outputTokens || 0).toLocaleString()} out
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}
                        </PanelCard>

                        <PanelCard className="p-5 space-y-3 text-xs">
                          <h3 className="font-display text-sm font-bold text-[#12241E]">Usage by Creator Account</h3>
                          {(data.aiByUser || []).length === 0 ? (
                            <p className="text-[#69756F]">No per-user AI telemetry yet.</p>
                          ) : (
                            <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                              {(data.aiByUser || []).map((u: any) => (
                                <div key={u.userEmail} className="flex items-center justify-between rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] px-3 py-2">
                                  <div className="min-w-0 pr-2">
                                    <p className="font-semibold text-[#12241E] truncate">{u.userEmail}</p>
                                    <p className="text-[11px] text-[#69756F]">
                                      {u.calls} calls · {(u.totalTokens || 0).toLocaleString()} tokens
                                    </p>
                                  </div>
                                  <StatusChip label={u.failures > 0 ? `${u.failures} err` : '0 err'} tone={u.failures > 0 ? 'warning' : 'success'} />
                                </div>
                              ))}
                            </div>
                          )}
                        </PanelCard>
                      </div>
                    </div>

                    {/* Failed Requests & Execution Logs */}
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                      <PanelCard className="p-5 space-y-3 text-xs">
                        <div className="flex items-center justify-between">
                          <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-[#12241E]">
                            <XCircle className="h-4 w-4 text-[#DC5C5C]" /> Failed Requests & Error Summary
                          </h3>
                          <span className="font-mono-nums text-[11px] text-[#69756F]">
                            {data.metrics.aiFailedCount || 0} total failures
                          </span>
                        </div>
                        {(() => {
                          const failedLogs = (data.aiLogs || []).filter((l: any) => l.status !== 'success');
                          if (failedLogs.length === 0) {
                            return <p className="py-4 text-center text-[#69756F]">No failed AI requests recorded.</p>;
                          }
                          return (
                            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                              {failedLogs.slice(0, 20).map((log: any) => (
                                <div key={log.id} className="rounded-xl border border-[#DC5C5C]/30 bg-[#DC5C5C]/5 p-3 space-y-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold text-[#12241E]">{log.feature}</span>
                                    <StatusChip label={log.status} tone="danger" />
                                  </div>
                                  <p className="text-[11px] text-[#9C2B2B]">{log.errorMessage || 'Provider request failed'}</p>
                                  <p className="font-mono text-[10px] text-[#69756F]">
                                    {log.userEmail || 'System'} · {new Date(log.createdAt).toLocaleString()}
                                  </p>
                                </div>
                              ))}
                            </div>
                          );
                        })()}
                      </PanelCard>

                      <PanelCard className="p-5 space-y-3 text-xs">
                        <h3 className="font-display text-sm font-bold text-[#12241E]">Recent FreeLLMAPI Execution Logs</h3>
                        {(data.aiLogs || []).length === 0 ? (
                          <p className="py-6 text-center text-[#69756F]">No AI requests logged yet.</p>
                        ) : (
                          <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                            {(data.aiLogs || []).slice(0, 25).map((log: any) => (
                              <div key={log.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#E4EAE5] px-3 py-2">
                                <div className="min-w-0">
                                  <p className="font-semibold text-[#12241E] truncate">
                                    {log.feature} · <span className="font-mono text-[11px] text-[#06382D]">{log.model}</span>
                                  </p>
                                  <p className="text-[11px] text-[#69756F] truncate">
                                    {log.userEmail || 'System'} · Key {log.keySlot || '-'} · {log.totalTokens} tok ({log.inputTokens} in / {log.outputTokens} out) · {log.latencyMs}ms
                                  </p>
                                </div>
                                <StatusChip label={log.status} tone={log.status === 'success' ? 'success' : 'danger'} />
                              </div>
                            ))}
                          </div>
                        )}
                      </PanelCard>
                    </div>
                  </>
                )}

                {/* ---------- 6. LANDING CMS & FAQ CRUD ---------- */}
                {tab === 'cms' && sysForm && (
                  <>
                    <PageHeader
                      breadcrumbs={['Control Center', 'Landing CMS & FAQs']}
                      title="Landing Page CMS & FAQ Manager"
                      description="Update public homepage copy, announcement banner, CTAs, and publish live FAQ items."
                    />

                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        await apiRequest('/api/admin/settings', {
                          method: 'PUT',
                          authMode: 'admin',
                          body: JSON.stringify({ systemConfig: sysForm }),
                        });
                        setStatusMsg('Published Landing CMS & FAQ updates.');
                        await loadAdminData();
                        await onPublicDataUpdated();
                      }}
                      className="grid grid-cols-1 gap-6 lg:grid-cols-2 text-xs"
                    >
                      <PanelCard className="p-6 space-y-4 self-start">
                        <h3 className="font-display text-base font-bold text-[#12241E]">Hero & Announcement Copy</h3>
                        <div>
                          <label className="mb-1 block font-semibold">Hero Headline</label>
                          <input type="text" value={sysForm.heroHeadline || ''} onChange={(e) => setSysForm({ ...sysForm, heroHeadline: e.target.value })} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
                        </div>
                        <div>
                          <label className="mb-1 block font-semibold">Hero Subheadline</label>
                          <textarea rows={3} value={sysForm.heroSubheadline || ''} onChange={(e) => setSysForm({ ...sysForm, heroSubheadline: e.target.value })} className="w-full rounded-lg border border-[#E4EAE5] p-2.5" />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="mb-1 block font-semibold">Primary CTA Label</label>
                            <input type="text" value={sysForm.primaryCtaLabel || ''} onChange={(e) => setSysForm({ ...sysForm, primaryCtaLabel: e.target.value })} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
                          </div>
                          <div>
                            <label className="mb-1 block font-semibold">Secondary CTA Label</label>
                            <input type="text" value={sysForm.secondaryCtaLabel || ''} onChange={(e) => setSysForm({ ...sysForm, secondaryCtaLabel: e.target.value })} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
                          </div>
                        </div>
                        <div>
                          <label className="mb-1 block font-semibold">Global Announcement Banner (optional)</label>
                          <input type="text" value={sysForm.announcementBanner || ''} onChange={(e) => setSysForm({ ...sysForm, announcementBanner: e.target.value })} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
                        </div>
                        <button type="submit" className="btn-tactile rounded-xl bg-[#06382D] px-5 py-2.5 font-semibold text-white">
                          Save & Publish CMS
                        </button>
                      </PanelCard>

                      <PanelCard className="p-6 space-y-4">
                        <h3 className="font-display text-base font-bold text-[#12241E]">
                          FAQ Accordion Manager ({(sysForm.faqs || []).length})
                        </h3>
                        <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                          {(sysForm.faqs || []).map((faq: any, idx: number) => (
                            <div key={idx} className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3.5 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-[#06382D]">FAQ #{idx + 1}</span>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => {
                                      const next = [...sysForm.faqs];
                                      [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                      setSysForm({ ...sysForm, faqs: next });
                                    }}
                                    aria-label="Move FAQ up"
                                    className="rounded p-1 hover:bg-white disabled:opacity-30"
                                  >
                                    <ArrowUp className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === sysForm.faqs.length - 1}
                                    onClick={() => {
                                      const next = [...sysForm.faqs];
                                      [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                                      setSysForm({ ...sysForm, faqs: next });
                                    }}
                                    aria-label="Move FAQ down"
                                    className="rounded p-1 hover:bg-white disabled:opacity-30"
                                  >
                                    <ArrowDown className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = sysForm.faqs.filter((_: any, i: number) => i !== idx);
                                      setSysForm({ ...sysForm, faqs: next });
                                    }}
                                    aria-label="Delete FAQ"
                                    className="rounded p-1 text-[#DC5C5C] hover:bg-white"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                              <input
                                type="text"
                                value={faq.question}
                                onChange={(e) => {
                                  const next = [...sysForm.faqs];
                                  next[idx] = { ...faq, question: e.target.value };
                                  setSysForm({ ...sysForm, faqs: next });
                                }}
                                className="w-full rounded-lg border border-[#E4EAE5] bg-white px-2.5 py-1.5 font-semibold"
                              />
                              <textarea
                                rows={2}
                                value={faq.answer}
                                onChange={(e) => {
                                  const next = [...sysForm.faqs];
                                  next[idx] = { ...faq, answer: e.target.value };
                                  setSysForm({ ...sysForm, faqs: next });
                                }}
                                className="w-full rounded-lg border border-[#E4EAE5] bg-white p-2"
                              />
                            </div>
                          ))}
                        </div>

                        <div className="border-t border-[#E4EAE5] pt-3 space-y-2">
                          <p className="font-semibold text-[#12241E]">Add New FAQ Item</p>
                          <input
                            type="text"
                            value={newFaqQ}
                            onChange={(e) => setNewFaqQ(e.target.value)}
                            placeholder="Question"
                            className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2"
                          />
                          <textarea
                            rows={2}
                            value={newFaqA}
                            onChange={(e) => setNewFaqA(e.target.value)}
                            placeholder="Answer"
                            className="w-full rounded-lg border border-[#E4EAE5] p-2.5"
                          />
                          <button
                            type="button"
                            disabled={!newFaqQ.trim() || !newFaqA.trim()}
                            onClick={() => {
                              setSysForm({
                                ...sysForm,
                                faqs: [...(sysForm.faqs || []), { question: newFaqQ.trim(), answer: newFaqA.trim() }],
                              });
                              setNewFaqQ('');
                              setNewFaqA('');
                            }}
                            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#A5E52D] px-3.5 py-1.5 font-semibold text-[#042D24] disabled:opacity-50"
                          >
                            <Plus className="h-3.5 w-3.5" /> Add FAQ (Click Save & Publish to apply)
                          </button>
                        </div>
                      </PanelCard>
                    </form>
                  </>
                )}

                {/* ---------- 7. LEGAL DOCUMENTS ---------- */}
                {tab === 'legal' && (
                  <>
                    <PageHeader
                      breadcrumbs={['Control Center', 'Legal Documents']}
                      title="Legal Documents & Consent Registry"
                      description="Edit versioned legal policies, monitor creator consent counts, and preview rendered policy text."
                    />

                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[290px_1fr] text-xs">
                      <PanelCard className="p-3 space-y-1.5 self-start">
                        {data.legalDocs.map((doc: any) => (
                          <button
                            key={doc.id}
                            type="button"
                            onClick={() => setEditingDoc({ ...doc })}
                            className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left ${
                              editingDoc?.id === doc.id ? 'bg-[#06382D] text-white font-semibold' : 'hover:bg-[#FAFBF9]'
                            }`}
                          >
                            <div className="min-w-0 pr-2">
                              <p className="truncate">{doc.title}</p>
                              <p className={`text-[11px] ${editingDoc?.id === doc.id ? 'text-[#A5E52D]' : 'text-[#69756F]'}`}>
                                v{doc.version} · {doc.consentCount || 0} accepted
                              </p>
                            </div>
                          </button>
                        ))}
                      </PanelCard>

                      {editingDoc && (
                        <PanelCard className="p-6 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4EAE5] pb-3">
                            <div>
                              <h3 className="font-display text-base font-bold text-[#12241E]">{editingDoc.title}</h3>
                              <p className="text-[11px] text-[#69756F]">
                                Slug: {editingDoc.slug} · {editingDoc.consentCount || 0} creator consents recorded
                              </p>
                            </div>
                            <SegmentedTabs
                              layoutId="legal-mode"
                              value={legalViewMode}
                              onChange={setLegalViewMode}
                              tabs={[
                                { id: 'edit', label: 'Edit', icon: <Edit3 className="h-3 w-3" /> },
                                { id: 'preview', label: 'Preview', icon: <Eye className="h-3 w-3" /> },
                              ]}
                            />
                          </div>

                          {legalViewMode === 'preview' ? (
                            <div className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-5 whitespace-pre-wrap leading-relaxed text-[#12241E]">
                              {editingDoc.content}
                            </div>
                          ) : (
                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                await apiRequest(`/api/admin/legal/${editingDoc.id}`, {
                                  method: 'PUT',
                                  authMode: 'admin',
                                  body: JSON.stringify(editingDoc),
                                });
                                setStatusMsg(`Published ${editingDoc.title} v${editingDoc.version}`);
                                await loadAdminData();
                                await onPublicDataUpdated();
                              }}
                              className="space-y-3"
                            >
                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                <input type="text" value={editingDoc.title} onChange={(e) => setEditingDoc({ ...editingDoc, title: e.target.value })} className="rounded-lg border border-[#E4EAE5] px-3 py-2 font-bold" />
                                <input type="text" value={editingDoc.version} onChange={(e) => setEditingDoc({ ...editingDoc, version: e.target.value })} className="rounded-lg border border-[#E4EAE5] px-3 py-2 font-mono-nums" />
                                <input type="date" value={editingDoc.effectiveDate || ''} onChange={(e) => setEditingDoc({ ...editingDoc, effectiveDate: e.target.value })} className="rounded-lg border border-[#E4EAE5] px-3 py-2" />
                              </div>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(editingDoc.requiresConsent)}
                                  onChange={(e) => setEditingDoc({ ...editingDoc, requiresConsent: e.target.checked })}
                                />
                                <span>Require explicit creator consent on registration</span>
                              </label>
                              <textarea rows={12} value={editingDoc.content} onChange={(e) => setEditingDoc({ ...editingDoc, content: e.target.value })} className="w-full rounded-lg border border-[#E4EAE5] p-3 leading-relaxed" />
                              <button type="submit" className="btn-tactile rounded-xl bg-[#06382D] px-5 py-2 font-semibold text-white">
                                Publish New Version
                              </button>
                            </form>
                          )}
                        </PanelCard>
                      )}
                    </div>
                  </>
                )}

                {/* ---------- 8. COMPLIANCE RULES ---------- */}
                {tab === 'rules' && (
                  <>
                    <PageHeader
                      breadcrumbs={['Control Center', 'Compliance Rules']}
                      title="Regional Compliance Policy Engine"
                      description="Add, toggle active/paused status, edit disclosure guidance, or delete regional compliance rules."
                    />

                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[340px_1fr] text-xs">
                      <PanelCard className="p-5 self-start">
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            await apiRequest('/api/admin/compliance-rules', {
                              method: 'POST',
                              authMode: 'admin',
                              body: JSON.stringify({
                                region: newRuleRegion,
                                title: newRuleTitle,
                                requiredDisclosures: newRuleDisclosures,
                              }),
                            });
                            setNewRuleTitle('');
                            setNewRuleDisclosures('');
                            setStatusMsg('Regional compliance rule published.');
                            await loadAdminData();
                          }}
                          className="space-y-3"
                        >
                          <h3 className="font-display text-sm font-bold text-[#12241E]">Publish Regional Rule</h3>
                          <div>
                            <label className="mb-1 block font-semibold">Jurisdiction / Region</label>
                            <input type="text" value={newRuleRegion} onChange={(e) => setNewRuleRegion(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
                          </div>
                          <div>
                            <label className="mb-1 block font-semibold">Rule Title *</label>
                            <input type="text" required value={newRuleTitle} onChange={(e) => setNewRuleTitle(e.target.value)} placeholder="Rule title" className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
                          </div>
                          <div>
                            <label className="mb-1 block font-semibold">Required Disclosures Guidance *</label>
                            <textarea rows={3} required value={newRuleDisclosures} onChange={(e) => setNewRuleDisclosures(e.target.value)} placeholder="Disclosure guidance for creators..." className="w-full rounded-lg border border-[#E4EAE5] p-2.5" />
                          </div>
                          <button type="submit" className="btn-tactile w-full rounded-xl bg-[#06382D] px-4 py-2 font-semibold text-white">
                            Add Rule
                          </button>
                        </form>
                      </PanelCard>

                      <div className="space-y-3">
                        <PanelCard className="p-3.5 flex flex-wrap gap-3">
                          <div className="relative flex-1 min-w-[180px]">
                            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#69756F]" />
                            <input
                              type="search"
                              value={ruleSearch}
                              onChange={(e) => setRuleSearch(e.target.value)}
                              placeholder="Search compliance rules..."
                              className="w-full rounded-lg border border-[#E4EAE5] bg-[#FAFBF9] py-2 pl-8 pr-3"
                            />
                          </div>
                          <select
                            aria-label="Filter rules by region"
                            value={ruleRegionFilter}
                            onChange={(e) => setRuleRegionFilter(e.target.value)}
                            className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-2"
                          >
                            <option value="ALL">All Regions</option>
                            {Array.from(new Set((data.complianceRules || []).map((r: any) => r.region))).map((reg: any) => (
                              <option key={reg} value={reg}>
                                {reg}
                              </option>
                            ))}
                          </select>
                        </PanelCard>

                        {(data.complianceRules || [])
                          .filter((r: any) => {
                            if (ruleRegionFilter !== 'ALL' && r.region !== ruleRegionFilter) return false;
                            if (ruleSearch.trim()) {
                              const q = ruleSearch.toLowerCase();
                              return r.title.toLowerCase().includes(q) || r.requiredDisclosures.toLowerCase().includes(q);
                            }
                            return true;
                          })
                          .map((r: any) => (
                            <PanelCard key={r.id} className="p-4 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <StatusChip label={r.region} tone="emerald" />
                                  <StatusChip label={r.isActive ? 'Active' : 'Paused'} tone={r.isActive ? 'success' : 'neutral'} />
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await apiRequest(`/api/admin/compliance-rules/${r.id}`, {
                                        method: 'PATCH',
                                        authMode: 'admin',
                                        body: JSON.stringify({ isActive: !r.isActive }),
                                      });
                                      setStatusMsg(`Rule "${r.title}" ${!r.isActive ? 'activated' : 'paused'}.`);
                                      await loadAdminData();
                                    }}
                                    className="rounded-lg border border-[#E4EAE5] px-2.5 py-1 font-semibold hover:bg-[#FAFBF9]"
                                  >
                                    {r.isActive ? 'Pause' : 'Activate'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingRule({ ...r })}
                                    className="rounded-lg border border-[#E4EAE5] px-2.5 py-1 font-semibold text-[#06382D] hover:bg-[#FAFBF9]"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Delete ${r.title}`}
                                    onClick={async () => {
                                      await apiRequest(`/api/admin/compliance-rules/${r.id}`, {
                                        method: 'DELETE',
                                        authMode: 'admin',
                                      });
                                      setStatusMsg(`Deleted rule "${r.title}".`);
                                      await loadAdminData();
                                    }}
                                    className="rounded-lg border border-[#E4EAE5] p-1 text-[#DC5C5C] hover:bg-[#FAFBF9]"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                              <p className="font-display text-sm font-bold text-[#12241E]">{r.title}</p>
                              <p className="rounded-lg bg-[#FAFBF9] border border-[#E4EAE5] p-2.5 text-[#12241E]">
                                {r.requiredDisclosures}
                              </p>
                            </PanelCard>
                          ))}
                      </div>
                    </div>
                  </>
                )}

                {/* ---------- 9. SUPPORT TICKETS ---------- */}
                {tab === 'tickets' && (
                  <>
                    <PageHeader
                      breadcrumbs={['Control Center', 'Support Tickets']}
                      title="Customer Support Desk"
                      description="Respond to creator billing and product tickets with custom replies and status workflows."
                    />

                    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                      <MetricCard variant="emerald" label="Total Tickets" value={<AnimatedNumber value={(data.tickets || []).length} />} />
                      <MetricCard label="Open" value={<AnimatedNumber value={(data.tickets || []).filter((t: any) => t.status === 'open').length} />} accentColor="amber" />
                      <MetricCard label="In Progress" value={<AnimatedNumber value={(data.tickets || []).filter((t: any) => t.status === 'in_progress').length} />} />
                      <MetricCard label="Resolved / Closed" value={<AnimatedNumber value={(data.tickets || []).filter((t: any) => t.status === 'resolved' || t.status === 'closed').length} />} accentColor="green" />
                    </div>

                    <PanelCard className="p-3.5 flex justify-between items-center text-xs">
                      <span className="font-semibold text-[#12241E]">Filter Tickets</span>
                      <select
                        aria-label="Filter support tickets by status"
                        value={ticketFilter}
                        onChange={(e) => setTicketFilter(e.target.value)}
                        className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-1.5"
                      >
                        <option value="ALL">All Statuses</option>
                        <option value="open">Open</option>
                        <option value="in_progress">In Progress</option>
                        <option value="resolved">Resolved</option>
                        <option value="closed">Closed</option>
                      </select>
                    </PanelCard>

                    <div className="space-y-3 text-xs">
                      {(data.tickets || []).filter((tk: any) => ticketFilter === 'ALL' || tk.status === ticketFilter).length === 0 ? (
                        <EmptyState title="No support tickets in this queue" description="Creator inquiries submitted from Settings will appear here." />
                      ) : (
                        (data.tickets || [])
                          .filter((tk: any) => ticketFilter === 'ALL' || tk.status === ticketFilter)
                          .map((tk: any) => (
                            <PanelCard key={tk.id} className="p-5 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <p className="font-display text-sm font-bold text-[#12241E]">{tk.subject}</p>
                                  <p className="text-[#69756F]">
                                    From: {tk.userEmail} · {String(tk.createdAt).slice(0, 16)}
                                  </p>
                                </div>
                                <StatusChip
                                  label={tk.status}
                                  tone={tk.status === 'resolved' || tk.status === 'closed' ? 'success' : 'warning'}
                                />
                              </div>
                              <p className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3 text-[#12241E]">{tk.message}</p>
                              <div className="flex flex-col gap-2 sm:flex-row">
                                <input
                                  type="text"
                                  value={ticketReplyDrafts[tk.id] ?? tk.adminReply ?? ''}
                                  onChange={(e) => setTicketReplyDrafts({ ...ticketReplyDrafts, [tk.id]: e.target.value })}
                                  placeholder="Write official Super Admin reply..."
                                  className="flex-1 rounded-lg border border-[#E4EAE5] px-3 py-2"
                                />
                                <select
                                  aria-label={`Status for ${tk.subject}`}
                                  defaultValue={tk.status}
                                  id={`tk-status-${tk.id}`}
                                  className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-2"
                                >
                                  <option value="open">open</option>
                                  <option value="in_progress">in_progress</option>
                                  <option value="resolved">resolved</option>
                                  <option value="closed">closed</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const sel = document.getElementById(`tk-status-${tk.id}`) as HTMLSelectElement | null;
                                    const nextStatus = sel?.value || 'resolved';
                                    const reply = ticketReplyDrafts[tk.id] ?? tk.adminReply ?? 'Reviewed by Super Admin support.';
                                    await apiRequest(`/api/admin/tickets/${tk.id}`, {
                                      method: 'PATCH',
                                      authMode: 'admin',
                                      body: JSON.stringify({ status: nextStatus, adminReply: reply }),
                                    });
                                    setStatusMsg(`Updated ticket "${tk.subject}" (${nextStatus}).`);
                                    await loadAdminData();
                                  }}
                                  className="btn-tactile rounded-xl bg-[#06382D] px-4 py-2 font-semibold text-white whitespace-nowrap"
                                >
                                  Send Reply & Update
                                </button>
                              </div>
                            </PanelCard>
                          ))
                      )}
                    </div>
                  </>
                )}

                {/* ---------- 10. SYSTEM SETTINGS ---------- */}
                {tab === 'settings' && sysForm && (
                  <>
                    <PageHeader
                      breadcrumbs={['Control Center', 'System Settings']}
                      title="Global System Settings"
                      description="Configure platform identity, registration access, maintenance state, and support routing."
                    />
                    <PanelCard className="p-6 max-w-2xl">
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          await apiRequest('/api/admin/settings', {
                            method: 'PUT',
                            authMode: 'admin',
                            body: JSON.stringify({ systemConfig: sysForm }),
                          });
                          setStatusMsg('Global system settings saved and published.');
                          await loadAdminData();
                          await onPublicDataUpdated();
                        }}
                        className="space-y-4 text-xs"
                      >
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block font-semibold">Brand Name</label>
                            <input type="text" value={sysForm.brandName || ''} onChange={(e) => setSysForm({ ...sysForm, brandName: e.target.value })} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
                          </div>
                          <div>
                            <label className="mb-1 block font-semibold">Support Email</label>
                            <input type="email" value={sysForm.supportEmail || ''} onChange={(e) => setSysForm({ ...sysForm, supportEmail: e.target.value })} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
                          </div>
                        </div>
                        <div>
                          <label className="mb-1 block font-semibold">Tagline</label>
                          <input type="text" value={sysForm.tagline || ''} onChange={(e) => setSysForm({ ...sysForm, tagline: e.target.value })} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
                        </div>
                        <div className="space-y-2 rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-4">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input type="checkbox" checked={Boolean(sysForm.registrationOpen)} onChange={(e) => setSysForm({ ...sysForm, registrationOpen: e.target.checked })} />
                            <span>Allow New Creator Registrations</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input type="checkbox" checked={Boolean(sysForm.maintenanceMode)} onChange={(e) => setSysForm({ ...sysForm, maintenanceMode: e.target.checked })} />
                            <span>Enable Maintenance Notice Banner</span>
                          </label>
                        </div>
                        <button type="submit" className="btn-tactile rounded-xl bg-[#06382D] px-5 py-2.5 font-semibold text-white">
                          Save System Settings
                        </button>
                      </form>
                    </PanelCard>
                  </>
                )}

                {/* ---------- 11. AUDIT LOGS ---------- */}
                {tab === 'audit' && (
                  <>
                    <PageHeader
                      breadcrumbs={['Control Center', 'Audit Logs']}
                      title="Administrative & Security Audit Logs"
                      description="Immutable server-side record of admin actions, authentication events, and subscription changes."
                    />

                    <PanelCard className="p-3.5">
                      <div className="flex flex-wrap gap-3 text-xs">
                        <div className="relative flex-1 min-w-[200px]">
                          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#69756F]" />
                          <input
                            type="search"
                            value={auditSearch}
                            onChange={(e) => {
                              setAuditSearch(e.target.value);
                              setAuditPage(1);
                            }}
                            placeholder="Search action, actor email, or target..."
                            className="w-full rounded-lg border border-[#E4EAE5] bg-[#FAFBF9] py-2 pl-8 pr-3"
                          />
                        </div>
                        <select
                          aria-label="Filter audit logs by actor type"
                          value={auditActorFilter}
                          onChange={(e) => {
                            setAuditActorFilter(e.target.value);
                            setAuditPage(1);
                          }}
                          className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-2"
                        >
                          <option value="ALL">All Actors</option>
                          <option value="admin">Admin</option>
                          <option value="creator">Creator</option>
                          <option value="system">System</option>
                        </select>
                      </div>
                    </PanelCard>

                    <PanelCard className="overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-[#E4EAE5] bg-[#FAFBF9] text-[#69756F]">
                            <tr>
                              <th className="px-4 py-3 font-semibold">Action</th>
                              <th className="px-4 py-3 font-semibold">Actor</th>
                              <th className="px-4 py-3 font-semibold">Target</th>
                              <th className="px-4 py-3 font-semibold">Timestamp</th>
                              <th className="px-4 py-3 text-right font-semibold">Details</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E4EAE5]">
                            {pagedAudit.map((log) => (
                              <tr key={log.id} className="hover:bg-[#FAFBF9]">
                                <td className="px-4 py-2.5 font-semibold text-[#06382D]">{log.action}</td>
                                <td className="px-4 py-2.5">
                                  <span className="font-medium text-[#12241E]">{log.actorId}</span>{' '}
                                  <StatusChip label={log.actorType} tone={log.actorType === 'admin' ? 'emerald' : 'neutral'} />
                                </td>
                                <td className="px-4 py-2.5 text-[#69756F]">
                                  {log.targetType} {log.targetId ? `(${String(log.targetId).slice(0, 8)})` : ''}
                                </td>
                                <td className="px-4 py-2.5 font-mono-nums text-[#69756F]">{log.createdAt}</td>
                                <td className="px-4 py-2.5 text-right">
                                  <button
                                    type="button"
                                    onClick={() => setInspectAudit(log)}
                                    className="rounded-lg border border-[#E4EAE5] px-2.5 py-1 font-semibold text-[#06382D] hover:bg-white"
                                  >
                                    Inspect
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <PaginationBar page={Math.min(auditPage, auditTotalPages)} totalPages={auditTotalPages} totalItems={filteredAudit.length} onPageChange={setAuditPage} />
                    </PanelCard>
                  </>
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </main>
      </div>

      {/* ---------- USER DETAIL DRAWER ---------- */}
      <AnimatedDrawer
        open={Boolean(activeUserDrawer)}
        onClose={() => setActiveUserDrawer(null)}
        ariaLabel="Creator Account Inspector"
        maxWidth="max-w-lg"
      >
        {activeUserDrawer && (
          <div className="space-y-5 text-xs">
            <div className="flex items-start justify-between border-b border-[#E4EAE5] pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-[#12241E]">
                  {activeUserDrawer.full_name || 'Unnamed Creator'}
                </h3>
                <p className="text-[#69756F]">{activeUserDrawer.email}</p>
              </div>
              <button type="button" onClick={() => setActiveUserDrawer(null)} aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3">
                <p className="text-[#69756F]">Workspace</p>
                <p className="mt-0.5 font-semibold text-[#12241E]">{activeUserDrawer.workspace_name || '—'}</p>
              </div>
              <div className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3">
                <p className="text-[#69756F]">Creator Type / Country</p>
                <p className="mt-0.5 font-semibold text-[#12241E]">
                  {activeUserDrawer.creator_type || 'Creator'} · {activeUserDrawer.country || '—'}
                </p>
              </div>
              <div className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3">
                <p className="text-[#69756F]">Account Status</p>
                <div className="mt-1">
                  <StatusChip label={activeUserDrawer.status} tone={activeUserDrawer.status === 'active' ? 'success' : 'danger'} />
                </div>
              </div>
              <div className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3">
                <p className="text-[#69756F]">Subscription</p>
                <p className="mt-0.5 font-semibold text-[#06382D]">
                  {activeUserDrawer.plan_name || 'Starter'} ({activeUserDrawer.sub_status || 'trialing'})
                </p>
              </div>
            </div>

            <div>
              <p className="mb-2 font-semibold text-[#12241E]">Workspace Footprint</p>
              <div className="grid grid-cols-3 gap-2 font-mono-nums">
                <div className="rounded-xl border border-[#E4EAE5] p-3 text-center">
                  <p className="text-lg font-bold text-[#06382D]">{activeUserDrawer.deals_count || 0}</p>
                  <p className="text-[11px] text-[#69756F]">Deals</p>
                </div>
                <div className="rounded-xl border border-[#E4EAE5] p-3 text-center">
                  <p className="text-lg font-bold text-[#06382D]">{activeUserDrawer.brands_count || 0}</p>
                  <p className="text-[11px] text-[#69756F]">Brands</p>
                </div>
                <div className="rounded-xl border border-[#E4EAE5] p-3 text-center">
                  <p className="text-lg font-bold text-[#06382D]">{activeUserDrawer.invoices_count || 0}</p>
                  <p className="text-[11px] text-[#69756F]">Invoices</p>
                </div>
                <div className="rounded-xl border border-[#E4EAE5] p-3 text-center">
                  <p className="text-lg font-bold text-[#06382D]">{activeUserDrawer.contracts_count || 0}</p>
                  <p className="text-[11px] text-[#69756F]">Contracts</p>
                </div>
                <div className="rounded-xl border border-[#E4EAE5] p-3 text-center">
                  <p className="text-lg font-bold text-[#06382D]">{activeUserDrawer.docs_count || 0}</p>
                  <p className="text-[11px] text-[#69756F]">Docs</p>
                </div>
                <div className="rounded-xl border border-[#E4EAE5] p-3 text-center">
                  <p className="text-lg font-bold text-[#06382D]">
                    {((activeUserDrawer.storage_bytes || 0) / 1024).toFixed(1)} KB
                  </p>
                  <p className="text-[11px] text-[#69756F]">Storage</p>
                </div>
              </div>
            </div>

            <div className="space-y-3 border-t border-[#E4EAE5] pt-4">
              <label className="block font-semibold text-[#12241E]">Reassign Subscription Plan</label>
              <div className="flex gap-2">
                <select
                  aria-label="Assign plan"
                  defaultValue={activeUserDrawer.plan_id || ''}
                  id="drawer-plan-select"
                  className="flex-1 rounded-lg border border-[#E4EAE5] bg-white px-3 py-2"
                >
                  {(data?.plans || []).map((p: any) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (৳{p.priceBdt})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={async () => {
                    const sel = document.getElementById('drawer-plan-select') as HTMLSelectElement | null;
                    if (!sel?.value) return;
                    await apiRequest(`/api/admin/users/${activeUserDrawer.id}`, {
                      method: 'PATCH',
                      authMode: 'admin',
                      body: JSON.stringify({ planId: sel.value }),
                    });
                    setStatusMsg(`Updated plan for ${activeUserDrawer.email}`);
                    setActiveUserDrawer(null);
                    await loadAdminData();
                  }}
                  className="btn-tactile rounded-xl bg-[#06382D] px-4 py-2 font-semibold text-white"
                >
                  Apply Plan
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 border-t border-[#E4EAE5] pt-4">
              <button
                type="button"
                onClick={async () => {
                  await apiRequest(`/api/admin/users/${activeUserDrawer.id}`, {
                    method: 'PATCH',
                    authMode: 'admin',
                    body: JSON.stringify({ extendTrialDays: 14 }),
                  });
                  setStatusMsg(`Extended trial by 14 days for ${activeUserDrawer.email}`);
                  setActiveUserDrawer(null);
                  await loadAdminData();
                }}
                className="btn-tactile rounded-xl bg-[#A5E52D] px-4 py-2 font-semibold text-[#042D24]"
              >
                +14 Days Trial
              </button>
              <button
                type="button"
                onClick={async () => {
                  const next = activeUserDrawer.status === 'active' ? 'suspended' : 'active';
                  await apiRequest(`/api/admin/users/${activeUserDrawer.id}`, {
                    method: 'PATCH',
                    authMode: 'admin',
                    body: JSON.stringify({ status: next }),
                  });
                  setStatusMsg(`${next === 'suspended' ? 'Suspended' : 'Restored'} ${activeUserDrawer.email}`);
                  setActiveUserDrawer(null);
                  await loadAdminData();
                }}
                className="rounded-xl border border-[#DC5C5C]/40 px-4 py-2 font-semibold text-[#DC5C5C]"
              >
                {activeUserDrawer.status === 'active' ? 'Suspend Account' : 'Restore Account'}
              </button>
            </div>
          </div>
        )}
      </AnimatedDrawer>

      {/* ---------- TRANSACTION JSON DRAWER ---------- */}
      <AnimatedDrawer
        open={Boolean(activeTxDrawer)}
        onClose={() => setActiveTxDrawer(null)}
        ariaLabel="Transaction Receipt Inspector"
        maxWidth="max-w-lg"
      >
        {activeTxDrawer && (
          <div className="space-y-4 text-xs">
            <div className="flex items-start justify-between border-b border-[#E4EAE5] pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#12241E]">Transaction Receipt</h3>
                <p className="font-mono-nums text-[#69756F]">{activeTxDrawer.referenceId}</p>
              </div>
              <button type="button" onClick={() => setActiveTxDrawer(null)} aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3">
                <p className="text-[#69756F]">Workspace / Plan</p>
                <p className="mt-0.5 font-semibold text-[#12241E]">
                  {activeTxDrawer.workspaceName || '—'} · {activeTxDrawer.planName || '—'}
                </p>
              </div>
              <div className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3">
                <p className="text-[#69756F]">Amount & Status</p>
                <p className="mt-0.5 font-mono-nums font-bold text-[#06382D]">
                  ৳{activeTxDrawer.amount} {activeTxDrawer.currency} ({activeTxDrawer.status})
                </p>
              </div>
            </div>
            <div>
              <p className="mb-1.5 font-semibold text-[#12241E]">Gateway Response Payload (JSON)</p>
              <pre className="max-h-96 overflow-auto rounded-xl border border-[#E4EAE5] bg-[#05271F] p-4 font-mono-nums text-[11px] text-[#A5E52D]">
                {JSON.stringify(activeTxDrawer.gatewayResponse || {}, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </AnimatedDrawer>

      {/* ---------- EDIT COMPLIANCE RULE MODAL ---------- */}
      <AnimatedModal
        open={Boolean(editingRule)}
        onClose={() => setEditingRule(null)}
        title="Edit Regional Compliance Rule"
        maxWidth="max-w-md"
      >
        {editingRule && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await apiRequest(`/api/admin/compliance-rules/${editingRule.id}`, {
                method: 'PATCH',
                authMode: 'admin',
                body: JSON.stringify({
                  region: editingRule.region,
                  title: editingRule.title,
                  requiredDisclosures: editingRule.requiredDisclosures,
                }),
              });
              setEditingRule(null);
              setStatusMsg('Compliance rule updated.');
              await loadAdminData();
            }}
            className="space-y-3 text-xs"
          >
            <div>
              <label className="mb-1 block font-semibold">Region</label>
              <input type="text" required value={editingRule.region} onChange={(e) => setEditingRule({ ...editingRule, region: e.target.value })} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Title</label>
              <input type="text" required value={editingRule.title} onChange={(e) => setEditingRule({ ...editingRule, title: e.target.value })} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Disclosure Guidance</label>
              <textarea rows={4} required value={editingRule.requiredDisclosures} onChange={(e) => setEditingRule({ ...editingRule, requiredDisclosures: e.target.value })} className="w-full rounded-lg border border-[#E4EAE5] p-2.5" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingRule(null)} className="rounded-lg border border-[#E4EAE5] px-4 py-2 font-semibold">
                Cancel
              </button>
              <button type="submit" className="btn-tactile rounded-lg bg-[#06382D] px-4 py-2 font-semibold text-white">
                Save Rule
              </button>
            </div>
          </form>
        )}
      </AnimatedModal>

      {/* ---------- AUDIT DETAIL MODAL ---------- */}
      <AnimatedModal
        open={Boolean(inspectAudit)}
        onClose={() => setInspectAudit(null)}
        title="Audit Log Payload"
        subtitle={inspectAudit ? `${inspectAudit.action} · ${inspectAudit.createdAt}` : undefined}
        maxWidth="max-w-lg"
      >
        {inspectAudit && (
          <div className="space-y-3 text-xs">
            <p className="text-[#69756F]">
              Actor: <strong className="text-[#12241E]">{inspectAudit.actorId}</strong> ({inspectAudit.actorType})
            </p>
            <pre className="max-h-72 overflow-auto rounded-xl border border-[#E4EAE5] bg-[#05271F] p-4 font-mono-nums text-[11px] text-[#A5E52D]">
              {JSON.stringify(inspectAudit.details || {}, null, 2)}
            </pre>
          </div>
        )}
      </AnimatedModal>
    </div>
  );
}
