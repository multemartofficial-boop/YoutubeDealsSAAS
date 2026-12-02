import { useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from 'recharts';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Plus,
  AlertTriangle,
  CalendarClock,
  Receipt,
  Sparkles,
  Wallet,
  TrendingUp,
  Clock,
  Briefcase,
  Activity,
  Loader2,
} from 'lucide-react';
import { apiRequest } from '../utils/api';
import {
  AnimatedNumber,
  MetricCard,
  PageHeader,
  PanelCard,
  StatusChip,
} from './ui/DesignSystem';
import type {
  Brand,
  ComplianceCheck,
  Contract,
  DashboardModule,
  Deal,
  DealActivity,
  Deliverable,
  Expense,
  Invoice,
  Language,
  Payment,
  UserProfile,
} from '../types';
import {
  computeBusinessMetrics,
  computeMonthlySeries,
  convertCurrency,
  formatMoney,
  getCreatorStageLabel,
} from '../utils/finance';
import { TRANSLATIONS } from '../i18n/translations';

interface OverviewPageProps {
  user: UserProfile;
  language: Language;
  brands: Brand[];
  deals: Deal[];
  contracts: Contract[];
  deliverables: Deliverable[];
  invoices: Invoice[];
  payments: Payment[];
  expenses: Expense[];
  complianceChecks: ComplianceCheck[];
  dealActivities: DealActivity[];
  onNavigate: (mod: DashboardModule, focusDealId?: string) => void;
  onQuickCreate: (action: 'deal' | 'brand' | 'contract' | 'deliverable' | 'invoice' | 'expense') => void;
}

const CHART_COLORS = ['#A5E52D', '#06382D', '#36A86C', '#E6A83A', '#4B83F2'];

export function OverviewPage({
  user,
  language,
  brands,
  deals,
  contracts,
  deliverables,
  invoices,
  payments,
  expenses,
  complianceChecks,
  dealActivities,
  onNavigate,
  onQuickCreate,
}: OverviewPageProps) {
  const t = TRANSLATIONS[language];
  const currency = user.currencyPreference || 'BDT';
  const metrics = computeBusinessMetrics(deals, invoices, payments, expenses, currency);
  const monthlySeries = computeMonthlySeries(deals, payments, expenses, currency);
  const creatorStage = getCreatorStageLabel(deals.length, metrics.completedCampaignsCount);

  const upcomingDeliverables = deliverables
    .filter((d) => d.approvalStatus !== 'approved')
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
    .slice(0, 5);
  const pendingProposals = deals.filter((d) => !d.archived && (d.stage === 'Lead' || d.stage === 'Negotiation'));
  const pendingInvoices = invoices.filter((i) => i.status !== 'Paid' && i.status !== 'Cancelled');
  const pendingCompliance = complianceChecks.filter((c) => c.reviewLabel !== 'Reviewed');
  const pendingRevisions = deliverables.filter((d) => d.submissionStatus === 'revision_requested');
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [advisorErr, setAdvisorErr] = useState('');
  const [advisorData, setAdvisorData] = useState<{
    prioritySummary: string;
    recommendations: Array<{ title: string; reason: string; actionLabel: string; targetModule: string }>;
  } | null>(null);

  async function handleRunWorkflowAdvisor() {
    setAdvisorLoading(true);
    setAdvisorErr('');
    try {
      const res = await apiRequest<{ workflow: NonNullable<typeof advisorData> }>('/api/ai/workflow-assistant', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setAdvisorData(res.workflow);
    } catch (err: any) {
      setAdvisorErr(err.message || 'Workflow recommendations unavailable.');
    } finally {
      setAdvisorLoading(false);
    }
  }

  const checklist = [
    { label: 'Add your first brand partner', done: brands.length > 0, action: () => onQuickCreate('brand') },
    { label: 'Create a sponsorship deal', done: deals.length > 0, action: () => onQuickCreate('deal') },
    { label: 'Upload or review a contract', done: contracts.length > 0, action: () => onQuickCreate('contract') },
    { label: 'Run a disclosure compliance check', done: complianceChecks.length > 0, action: () => onNavigate('compliance') },
    { label: 'Create an invoice & record payment', done: invoices.length > 0, action: () => onQuickCreate('invoice') },
  ];

  // New Creator Onboarding Dashboard State (No fabricated metrics)
  if (creatorStage === 'new') {
    return (
      <div className="space-y-6">
        <PageHeader
          breadcrumbs={['Workspace', 'Overview']}
          title="Creator Command Center"
          description="Your business operations hub connects brand deals, contracts, deliverables, compliance, and payouts."
          actions={
            <button
              type="button"
              onClick={() => onQuickCreate('deal')}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-lg bg-[#06382D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#042D24]"
            >
              <Plus className="h-3.5 w-3.5 text-[#A5E52D]" />
              <span>{t.dashboard.createFirstDeal}</span>
            </button>
          }
        />

        <div className="rounded-2xl bg-[#06382D] p-6 sm:p-8 text-white">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-[#A5E52D]">
              {language === 'bn' ? 'স্বাগতম' : 'Welcome to your Creator Business OS'}
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold">
              {language === 'bn'
                ? `স্বাগতম, ${user.fullName || 'ক্রিয়েটর'}! প্রথম ব্র্যান্ড ডিল শুরু করুন।`
                : `Welcome, ${user.fullName || 'Creator'}. Let's organize your first brand deal.`}
            </h2>
            <p className="mt-2 text-sm text-white/80">
              Your workspace starts clean with zero fake numbers. Once you add a brand and deal, your pipeline, deliverables calendar, compliance queue, and revenue analytics populate automatically.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onQuickCreate('deal')}
                className="btn-tactile inline-flex items-center gap-2 rounded-lg bg-[#A5E52D] px-5 py-2.5 text-sm font-semibold text-[#042D24] hover:bg-[#8FCB20]"
              >
                <Plus className="h-4 w-4" />
                <span>{t.dashboard.createFirstDeal}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('deals')}
                className="btn-tactile inline-flex items-center gap-2 rounded-lg border border-white/25 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/10"
              >
                <Sparkles className="h-4 w-4 text-[#A5E52D]" />
                <span>Try AI Deal Inbox</span>
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <PanelCard className="p-6">
            <h3 className="font-display text-base font-bold text-[#12241E]">{t.dashboard.quickStart}</h3>
            <p className="mt-1 text-xs text-[#69756F]">Complete these steps to connect your full creator workflow.</p>
            <div className="mt-4 space-y-2.5">
              {checklist.map((step) => (
                <button
                  key={step.label}
                  type="button"
                  onClick={step.action}
                  className="flex w-full items-center justify-between rounded-xl border border-[#E4EAE5] px-4 py-3 text-left text-sm hover:bg-[#FAFBF9]"
                >
                  <span className="flex items-center gap-3">
                    {step.done ? (
                      <CheckCircle2 className="h-4 w-4 text-[#36A86C]" />
                    ) : (
                      <Circle className="h-4 w-4 text-[#69756F]" />
                    )}
                    <span className={step.done ? 'line-through text-[#69756F]' : 'font-medium text-[#12241E]'}>
                      {step.label}
                    </span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-[#69756F]" />
                </button>
              ))}
            </div>
          </PanelCard>

          <PanelCard className="p-6">
            <h3 className="font-display text-base font-bold text-[#12241E]">How Connected Workflows Save You Time</h3>
            <p className="mt-1 text-xs text-[#69756F]">Example workflow — enter deal details once:</p>
            <ol className="mt-4 space-y-3 text-xs text-[#69756F]">
              <li className="rounded-xl bg-[#FAFBF9] p-3.5 border border-[#E4EAE5]">
                <strong className="text-[#12241E]">1. Deal Created:</strong> Select or create a brand, set compensation in {currency}, and add deliverables.
              </li>
              <li className="rounded-xl bg-[#FAFBF9] p-3.5 border border-[#E4EAE5]">
                <strong className="text-[#12241E]">2. Contract & Compliance:</strong> Extract key terms for review and check scripts for regional disclosure rules.
              </li>
              <li className="rounded-xl bg-[#FAFBF9] p-3.5 border border-[#E4EAE5]">
                <strong className="text-[#12241E]">3. Invoice & Confirmed Payout:</strong> Generate a PDF invoice from the deal and record real payment details when received.
              </li>
            </ol>
          </PanelCard>
        </div>
      </div>
    );
  }

  // Active & Established Creator Dashboard
  const chartData =
    monthlySeries.length > 0
      ? monthlySeries.map((pt) => ({
          name: pt.month,
          Confirmed: pt.confirmed,
          Expected: pt.expected,
          Expenses: pt.expenses,
        }))
      : [
          {
            name: 'Current Period',
            Confirmed: metrics.confirmedIncome,
            Expected: metrics.expectedIncome,
            Expenses: metrics.totalExpenses,
          },
        ];

  const platformBreakdown = metrics.byPlatform
    .map((p) => ({
      name: p.platform,
      value: p.confirmed + p.expected,
    }))
    .filter((p) => p.value > 0);

  // Deal Pipeline Stage Summary
  const stageBuckets = [
    { label: 'Proposals', stages: ['Lead', 'Negotiation'] },
    { label: 'In Progress', stages: ['Confirmed', 'In Production', 'Submitted', 'Revision Requested'] },
    { label: 'Ready / Invoiced', stages: ['Approved', 'Invoiced'] },
    { label: 'Paid', stages: ['Paid'] },
  ].map((bucket) => {
    const items = deals.filter((d) => !d.archived && bucket.stages.includes(d.stage));
    const total = items.reduce((s, d) => s + convertCurrency(d.compensation, d.currency, currency), 0);
    return { ...bucket, count: items.length, total };
  });

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={['Workspace', 'Overview']}
        title={`Welcome back, ${user.fullName || 'Creator'}`}
        description={`Live snapshot for ${user.businessName || 'your studio'} — verified cash separated strictly from pipeline forecasts.`}
        actions={
          <>
            <button
              type="button"
              onClick={() => onQuickCreate('invoice')}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-[#E4EAE5] bg-white px-3.5 py-2 text-xs font-semibold text-[#12241E] hover:bg-[#FAFBF9]"
            >
              <Receipt className="h-3.5 w-3.5 text-[#06382D]" />
              <span>Create Invoice</span>
            </button>
            <button
              type="button"
              onClick={() => onQuickCreate('deal')}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-lg bg-[#06382D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#042D24]"
            >
              <Plus className="h-3.5 w-3.5 text-[#A5E52D]" />
              <span>New Deal</span>
            </button>
          </>
        }
      />

      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          variant="emerald"
          label={t.dashboard.confirmedRevenue}
          icon={<Wallet className="h-4 w-4" />}
          value={<AnimatedNumber value={metrics.confirmedIncome} formatter={(n) => formatMoney(n, currency, language)} />}
          subtext={`${metrics.completedCampaignsCount} ${language === 'en' && metrics.completedCampaignsCount === 1 ? 'Paid Campaign' : t.dashboard.completedCampaigns} · Verified cash`}
          onClick={() => onNavigate('payments')}
        />
        <MetricCard
          label={t.dashboard.expectedPipeline}
          icon={<Briefcase className="h-4 w-4" />}
          value={<AnimatedNumber value={metrics.expectedIncome} formatter={(n) => formatMoney(n, currency, language)} />}
          subtext={`${metrics.activeDealsCount} ${t.dashboard.activeDeals} (Confirmed–Approved)`}
          onClick={() => onNavigate('deals')}
        />
        <MetricCard
          label={t.dashboard.outstandingInvoices}
          icon={<Clock className="h-4 w-4" />}
          accentColor={pendingInvoices.length > 0 ? 'amber' : 'default'}
          value={<AnimatedNumber value={metrics.outstandingPayments} formatter={(n) => formatMoney(n, currency, language)} />}
          subtext={`${pendingInvoices.length} open invoice(s) awaiting payment`}
          onClick={() => onNavigate('invoices')}
        />
        <MetricCard
          label={t.dashboard.estimatedProfit}
          icon={<TrendingUp className="h-4 w-4" />}
          accentColor={metrics.estimatedProfit >= 0 ? 'green' : 'red'}
          value={<AnimatedNumber value={metrics.estimatedProfit} formatter={(n) => formatMoney(n, currency, language)} />}
          subtext={`Confirmed minus ${formatMoney(metrics.totalExpenses, currency, language)} logged expenses`}
          onClick={() => onNavigate('analytics')}
        />
      </div>

      {/* Pipeline Stage Summary Strip */}
      <PanelCard className="p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="font-display text-sm font-bold text-[#12241E]">Deal Pipeline Summary</h3>
            <p className="text-[11px] text-[#69756F]">Distribution across active negotiation, production, billing, and paid stages</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('deals')}
            className="text-xs font-semibold text-[#06382D] hover:underline whitespace-nowrap"
          >
            Manage Pipeline →
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stageBuckets.map((b, i) => (
            <button
              key={b.label}
              type="button"
              onClick={() => onNavigate('deals')}
              className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3.5 text-left transition-colors hover:border-[#06382D]/35 hover:bg-white"
            >
              <div className="flex items-center justify-between text-[11px] text-[#69756F]">
                <span className="font-medium">{b.label}</span>
                <span className="font-mono-nums font-bold text-[#06382D]">{b.count}</span>
              </div>
              <p className="mt-1.5 font-mono-nums text-base font-bold text-[#12241E]">
                {formatMoney(b.total, currency, language)}
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E4EAE5]">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${deals.length > 0 ? Math.max(8, Math.round((b.count / deals.length) * 100)) : 0}%`,
                    backgroundColor: CHART_COLORS[i % CHART_COLORS.length],
                  }}
                />
              </div>
            </button>
          ))}
        </div>
      </PanelCard>

      {/* Charts Row: Monthly Cashflow + Platform Share */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
        <PanelCard className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-[#12241E]">Monthly Performance & Cashflow ({currency})</h2>
              <p className="text-xs text-[#69756F]">Confirmed payouts vs expected deals vs logged expenses</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs font-semibold text-[#06382D] hover:underline whitespace-nowrap shrink-0"
            >
              Full Analytics →
            </button>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} barSize={28}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4EAE5" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#69756F' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#69756F' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid #E4EAE5',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="Confirmed" fill="#A5E52D" radius={[5, 5, 0, 0]} />
                <Bar dataKey="Expected" fill="#36A86C" radius={[5, 5, 0, 0]} />
                <Bar dataKey="Expenses" fill="#06382D" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </PanelCard>

        <PanelCard className="p-5 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-[#12241E]">Value by Platform</h2>
            <p className="text-xs text-[#69756F]">Active & paid deal share</p>
          </div>
          {platformBreakdown.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#69756F]">No platform deal totals yet.</div>
          ) : (
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={platformBreakdown} dataKey="value" nameKey="name" innerRadius={44} outerRadius={70} paddingAngle={2}>
                    {platformBreakdown.map((entry, idx) => (
                      <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="space-y-1.5 text-xs">
            {platformBreakdown.map((p, idx) => (
              <div key={p.name} className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#12241E]">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-sm"
                    style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                  />
                  {p.name}
                </span>
                <span className="font-mono-nums font-semibold">{formatMoney(p.value, currency, language)}</span>
              </div>
            ))}
          </div>
        </PanelCard>
      </div>

      {/* 3-Column Operational Row: Deadlines, Pending Proposals, Alerts & Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <PanelCard className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold text-[#12241E]">
              <CalendarClock className="h-4 w-4 text-[#06382D]" />
              <span>{t.dashboard.upcomingDeadlines}</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('deliverables')}
              className="text-xs font-semibold text-[#06382D] hover:underline whitespace-nowrap shrink-0"
            >
              View All
            </button>
          </div>
          {upcomingDeliverables.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#69756F]">No pending deliverables scheduled.</p>
          ) : (
            <div className="divide-y divide-[#E4EAE5]">
              {upcomingDeliverables.map((dl) => (
                <div key={dl.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div className="min-w-0 pr-2">
                    <p className="font-semibold text-[#12241E] truncate">{dl.title}</p>
                    <p className="text-[#69756F]">{dl.platform} · {dl.submissionStatus}</p>
                  </div>
                  <span className="font-mono-nums font-medium text-[#12241E] shrink-0">{dl.dueDate || 'No date'}</span>
                </div>
              ))}
            </div>
          )}
        </PanelCard>

        <PanelCard className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold text-[#12241E]">
              <Briefcase className="h-4 w-4 text-[#06382D]" />
              <span>Pending Proposals ({pendingProposals.length})</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('deals')}
              className="text-xs font-semibold text-[#06382D] hover:underline whitespace-nowrap shrink-0"
            >
              Open Deals
            </button>
          </div>
          {pendingProposals.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#69756F]">No deals currently in Lead or Negotiation.</p>
          ) : (
            <div className="divide-y divide-[#E4EAE5]">
              {pendingProposals.slice(0, 5).map((deal) => (
                <button
                  key={deal.id}
                  type="button"
                  onClick={() => onNavigate('deals', deal.id)}
                  className="flex w-full items-center justify-between py-2.5 text-left text-xs hover:bg-[#FAFBF9]"
                >
                  <div className="min-w-0 pr-2">
                    <p className="font-semibold text-[#12241E] truncate">{deal.title}</p>
                    <p className="text-[#69756F]">{deal.brandName || 'Direct'} · {deal.stage}</p>
                  </div>
                  <span className="font-mono-nums font-semibold text-[#06382D] shrink-0">
                    {formatMoney(deal.compensation, deal.currency, language)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </PanelCard>

        <PanelCard className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold text-[#12241E]">
              <Activity className="h-4 w-4 text-[#06382D]" />
              <span>Important Alerts & Activity</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('compliance')}
              className="text-xs font-semibold text-[#06382D] hover:underline whitespace-nowrap shrink-0"
            >
              Compliance
            </button>
          </div>
          <div className="space-y-2.5 text-xs">
            {pendingRevisions.length > 0 && (
              <div className="flex items-center justify-between rounded-xl border border-[#E6A83A]/40 bg-[#E6A83A]/10 px-3 py-2">
                <span>{pendingRevisions.length} revision(s) requested</span>
                <button type="button" onClick={() => onNavigate('deliverables')} className="font-semibold text-[#06382D]">
                  Review
                </button>
              </div>
            )}
            {pendingCompliance.length > 0 && (
              <div className="flex items-center justify-between rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] px-3 py-2">
                <span className="flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 text-[#E6A83A]" />
                  {pendingCompliance.length} compliance check(s) pending
                </span>
                <button type="button" onClick={() => onNavigate('compliance')} className="font-semibold text-[#06382D]">
                  Open
                </button>
              </div>
            )}
            {dealActivities.slice(0, 4).map((act) => (
              <div key={act.id} className="flex items-center justify-between border-b border-[#E4EAE5] pb-2 last:border-0">
                <span className="text-[#12241E] truncate pr-3">{act.summary}</span>
                <span className="font-mono-nums text-[11px] text-[#69756F] shrink-0">
                  {act.createdAt.slice(0, 10)}
                </span>
              </div>
            ))}
          </div>
        </PanelCard>
      </div>

      {/* Established Creator Brand Performance Table */}
      {creatorStage === 'established' && metrics.byBrand.length > 0 && (
        <PanelCard className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-bold text-[#12241E]">Brand Deal Performance ({currency})</h3>
            <StatusChip label={`${metrics.byBrand.length} Active Brands`} tone="emerald" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4EAE5] text-[#69756F]">
                  <th className="py-2 font-medium">Brand</th>
                  <th className="py-2 font-medium text-right">Total Deal Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4EAE5]">
                {metrics.byBrand.map((row) => (
                  <tr key={row.brandName} className="hover:bg-[#FAFBF9]">
                    <td className="py-2.5 font-semibold text-[#12241E]">{row.brandName}</td>
                    <td className="py-2.5 text-right font-mono-nums font-semibold">
                      {formatMoney(row.total, currency, language)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </PanelCard>
      )}

      {/* Optional FreeLLMAPI Next-Step Workflow Advisor */}
      <PanelCard className="p-5 text-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-display text-sm font-bold text-[#12241E]">
              <Sparkles className="h-4 w-4 text-[#06382D]" />
              <span>AI Workflow Advisor</span>
            </h3>
            <p className="text-[#69756F]">
              Get prioritized next actions across your deals, contracts, deliverables, compliance checks, and unpaid invoices.
            </p>
          </div>
          <button
            type="button"
            disabled={advisorLoading}
            onClick={handleRunWorkflowAdvisor}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#06382D] px-4 py-2 font-semibold text-white hover:bg-[#042D24] disabled:opacity-60"
          >
            {advisorLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-[#A5E52D]" />}
            <span>{advisorData ? 'Refresh Plan' : 'Suggest Next Steps'}</span>
          </button>
        </div>
        {advisorErr && <p className="text-[#9C2B2B]">{advisorErr}</p>}
        {advisorData && (
          <div className="space-y-3">
            <p className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3 text-[#12241E]">{advisorData.prioritySummary}</p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {advisorData.recommendations.map((rec, idx) => (
                <div key={idx} className="flex items-center justify-between gap-3 rounded-xl border border-[#E4EAE5] p-3">
                  <div>
                    <p className="font-semibold text-[#12241E]">{rec.title}</p>
                    <p className="mt-0.5 text-[#69756F]">{rec.reason}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate((rec.targetModule || 'deals') as DashboardModule)}
                    className="btn-tactile shrink-0 rounded-lg bg-[#A5E52D] px-3 py-1.5 font-semibold text-[#042D24]"
                  >
                    {rec.actionLabel || 'Open'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </PanelCard>
    </div>
  );
}
