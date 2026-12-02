import { useState, useEffect, type FormEvent } from 'react';
import {
  Plus,
  Sparkles,
  LayoutGrid,
  Table as TableIcon,
  Search,
  Trash2,
  X,
  ArrowRight,
  Building2,
  FileText,
  CheckSquare,
  ShieldCheck,
  Receipt,
  CreditCard,
  Loader2,
  AlertCircle,
  ChevronDown,
  ArrowUpDown,
  Briefcase,
  CalendarClock,
  Wallet,
} from 'lucide-react';
import {
  AnimatedDrawer,
  AnimatedModal,
  AnimatedNumber,
  EmptyState,
  MetricCard,
  PageHeader,
  PaginationBar,
  PanelCard,
  StatusChip,
} from './ui/DesignSystem';
import {
  DEAL_STAGES,
  type Brand,
  type ComplianceCheck,
  type Contract,
  type CurrencyCode,
  type DashboardModule,
  type Deal,
  type Deliverable,
  type Invoice,
  type Language,
  type Payment,
} from '../types';
import { apiRequest } from '../utils/api';
import { convertCurrency, formatMoney } from '../utils/finance';

interface DealsPageProps {
  brands: Brand[];
  deals: Deal[];
  contracts: Contract[];
  deliverables: Deliverable[];
  complianceChecks: ComplianceCheck[];
  invoices: Invoice[];
  payments: Payment[];
  language: Language;
  defaultCurrency: CurrencyCode;
  initialFocusDealId?: string;
  openCreateInitially?: boolean;
  onResetCreateFlag?: () => void;
  onRefresh: () => Promise<void>;
  onNavigateModule: (mod: DashboardModule) => void;
}

const KANBAN_STAGES = [
  'Lead',
  'Negotiation',
  'Confirmed',
  'In Production',
  'Submitted',
  'Approved',
  'Invoiced',
  'Paid',
] as const;

export function DealsPage({
  brands,
  deals,
  contracts,
  deliverables,
  complianceChecks,
  invoices,
  payments,
  language,
  defaultCurrency,
  initialFocusDealId,
  openCreateInitially,
  onResetCreateFlag,
  onRefresh,
  onNavigateModule,
}: DealsPageProps) {
  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [platformFilter, setPlatformFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'updated' | 'compensation' | 'deadline'>('updated');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [draggedDealId, setDraggedDealId] = useState<string | null>(null);
  const [dropTargetStage, setDropTargetStage] = useState<string | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(Boolean(openCreateInitially));
  const [showAiInbox, setShowAiInbox] = useState(false);
  const [selectedDealId, setSelectedDealId] = useState<string | null>(initialFocusDealId || null);
  const [paidPromptDeal, setPaidPromptDeal] = useState<Deal | null>(null);
  const [deleteConfirmDeal, setDeleteConfirmDeal] = useState<Deal | null>(null);

  // Guided Deal Create State
  const [brandId, setBrandId] = useState('');
  const [inlineBrandMode, setInlineBrandMode] = useState(false);
  const [newBrandName, setNewBrandName] = useState('');
  const [newBrandEmail, setNewBrandEmail] = useState('');
  const [title, setTitle] = useState('');
  const [campaignName, setCampaignName] = useState('');
  const [platform, setPlatform] = useState('YouTube');
  const [stage, setStage] = useState('Lead');
  const [compensation, setCompensation] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(defaultCurrency);
  const [deadline, setDeadline] = useState('');
  const [deliverablesDraft, setDeliverablesDraft] = useState('');
  const [contractTextDraft, setContractTextDraft] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [paymentTerms, setPaymentTerms] = useState('Net 15');
  const [exclusivityTerms, setExclusivityTerms] = useState('');
  const [usageRightsSummary, setUsageRightsSummary] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // AI Deal Inbox & Proposal Assist State
  const [inboxRawText, setInboxRawText] = useState('');
  const [aiExtracting, setAiExtracting] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiUncertain, setAiUncertain] = useState<string[]>([]);
  const [proposalGoal, setProposalGoal] = useState<'pitch' | 'follow_up' | 'invoice_nudge' | 'negotiate_rate'>('follow_up');
  const [proposalLoading, setProposalLoading] = useState(false);
  const [proposalErr, setProposalErr] = useState('');
  const [proposalDraft, setProposalDraft] = useState<{
    subject: string;
    emailDraft: string;
    negotiationTips: string[];
  } | null>(null);

  // Payment Confirmation Modal
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('Bank Transfer');
  const [payRef, setPayRef] = useState('');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payError, setPayError] = useState('');

  useEffect(() => {
    if (openCreateInitially) {
      setShowCreateModal(true);
      onResetCreateFlag?.();
    }
  }, [openCreateInitially, onResetCreateFlag]);

  useEffect(() => {
    if (initialFocusDealId) setSelectedDealId(initialFocusDealId);
  }, [initialFocusDealId]);

  useEffect(() => {
    setProposalDraft(null);
    setProposalErr('');
  }, [selectedDealId]);

  async function handleGenerateProposal(dealId: string) {
    setProposalLoading(true);
    setProposalErr('');
    try {
      const res = await apiRequest<{ assist: NonNullable<typeof proposalDraft> }>('/api/ai/proposal-assist', {
        method: 'POST',
        body: JSON.stringify({ dealId, goal: proposalGoal }),
      });
      setProposalDraft(res.assist);
    } catch (err: any) {
      setProposalErr(err.message || 'Proposal assistant unavailable.');
    } finally {
      setProposalLoading(false);
    }
  }

  const activeNonArchived = deals.filter((d) => !d.archived);
  const totalPipelineVal = activeNonArchived
    .filter((d) => d.stage !== 'Cancelled' && d.stage !== 'Paid')
    .reduce((s, d) => s + convertCurrency(d.compensation, d.currency, defaultCurrency), 0);
  const totalPaidVal = activeNonArchived
    .filter((d) => d.stage === 'Paid')
    .reduce((s, d) => s + convertCurrency(d.compensation, d.currency, defaultCurrency), 0);
  const pendingDeliverablesList = deliverables.filter((dl) => dl.approvalStatus !== 'approved').slice(0, 4);
  const pendingInvoicesList = invoices.filter((inv) => inv.status !== 'Paid' && inv.status !== 'Cancelled').slice(0, 4);

  const filteredDeals = activeNonArchived
    .filter((d) => {
      if (stageFilter !== 'ALL' && d.stage !== stageFilter) return false;
      if (platformFilter !== 'ALL' && d.platform !== platformFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          d.title.toLowerCase().includes(q) ||
          (d.brandName || '').toLowerCase().includes(q) ||
          d.campaignName.toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'compensation') {
        cmp =
          convertCurrency(a.compensation, a.currency, defaultCurrency) -
          convertCurrency(b.compensation, b.currency, defaultCurrency);
      } else if (sortBy === 'deadline') {
        cmp = (a.deadline || '9999').localeCompare(b.deadline || '9999');
      } else {
        cmp = (a.updatedAt || a.createdAt).localeCompare(b.updatedAt || b.createdAt);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

  const totalPages = Math.max(1, Math.ceil(filteredDeals.length / pageSize));
  const pagedDeals = filteredDeals.slice((page - 1) * pageSize, page * pageSize);

  const selectedBrandObj = brands.find((b) => b.id === brandId);
  const selectedBrandDeals = selectedBrandObj ? deals.filter((d) => d.brandId === selectedBrandObj.id) : [];

  function toggleSort(field: 'compensation' | 'deadline') {
    if (sortBy === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir('desc');
    }
  }

  async function handleExtractAi() {
    setAiError('');
    setAiExtracting(true);
    try {
      const res = await apiRequest<{ extracted: any }>('/api/ai/extract-deal', {
        method: 'POST',
        body: JSON.stringify({ rawText: inboxRawText }),
      });
      const ex = res.extracted || {};
      if (ex.brandName) {
        const matched = brands.find((b) => b.name.toLowerCase() === String(ex.brandName).toLowerCase());
        if (matched) setBrandId(matched.id);
        else {
          setInlineBrandMode(true);
          setNewBrandName(ex.brandName);
        }
      }
      if (ex.title) setTitle(ex.title);
      if (ex.campaignName) setCampaignName(ex.campaignName);
      if (ex.platform) setPlatform(ex.platform);
      if (ex.compensation) setCompensation(String(ex.compensation));
      if (ex.currency && ['BDT', 'USD', 'EUR', 'GBP'].includes(ex.currency)) setCurrency(ex.currency);
      if (ex.deadline) setDeadline(ex.deadline);
      if (Array.isArray(ex.deliverables)) setDeliverablesDraft(ex.deliverables.join(', '));
      if (ex.paymentTerms) setPaymentTerms(ex.paymentTerms);
      if (ex.exclusivityTerms) setExclusivityTerms(ex.exclusivityTerms);
      if (ex.usageRights) setUsageRightsSummary(ex.usageRights);
      setAiUncertain(Array.isArray(ex.uncertainFields) ? ex.uncertainFields : []);
      setShowAiInbox(false);
      setShowCreateModal(true);
    } catch (err: any) {
      setAiError(err.message);
    } finally {
      setAiExtracting(false);
    }
  }

  async function handleSaveDeal(e: FormEvent) {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      let resolvedBrandId = brandId;
      if (inlineBrandMode && newBrandName.trim()) {
        const createdBrand = await apiRequest<{ id: string }>('/api/brands', {
          method: 'POST',
          body: JSON.stringify({ name: newBrandName.trim(), contactEmail: newBrandEmail }),
        });
        resolvedBrandId = createdBrand.id;
      }

      const initialDeliverables = deliverablesDraft
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      await apiRequest('/api/deals', {
        method: 'POST',
        body: JSON.stringify({
          brandId: resolvedBrandId || null,
          title,
          campaignName,
          platform,
          stage,
          compensation: Number(compensation) || 0,
          currency,
          deadline,
          paymentTerms,
          exclusivityTerms,
          usageRightsSummary,
          notes,
          source: aiUncertain.length > 0 ? 'ai_inbox' : 'manual',
          initialDeliverables,
          contractText: contractTextDraft,
        }),
      });

      setShowCreateModal(false);
      setTitle('');
      setCampaignName('');
      setCompensation('');
      setDeliverablesDraft('');
      setContractTextDraft('');
      setNewBrandName('');
      setInlineBrandMode(false);
      setAiUncertain([]);
      await onRefresh();
    } catch (err: any) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleStageChange(deal: Deal, nextStage: string) {
    if (deal.stage === nextStage) return;
    if (nextStage === 'Paid') {
      setPaidPromptDeal(deal);
      setPayAmount(String(deal.compensation));
      setPayRef(`TX-${Date.now().toString().slice(-6)}`);
      setPayError('');
      return;
    }
    try {
      await apiRequest(`/api/deals/${deal.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ stage: nextStage }),
      });
      await onRefresh();
    } catch (err: any) {
      setFormError(err.message);
    }
  }

  async function handleConfirmPaid(e: FormEvent) {
    e.preventDefault();
    if (!paidPromptDeal) return;
    setPayError('');
    try {
      const linkedInvoice = invoices.find((i) => i.dealId === paidPromptDeal.id && i.status !== 'Paid');
      await apiRequest('/api/payments', {
        method: 'POST',
        body: JSON.stringify({
          invoiceId: linkedInvoice?.id || null,
          dealId: paidPromptDeal.id,
          amount: Number(payAmount),
          currency: paidPromptDeal.currency,
          paymentMethod: payMethod,
          transactionReference: payRef,
          receivedDate: payDate,
          notes: `Confirmed payment for ${paidPromptDeal.title}`,
        }),
      });
      setPaidPromptDeal(null);
      await onRefresh();
    } catch (err: any) {
      setPayError(err.message);
    }
  }

  async function handleDeleteDeal() {
    if (!deleteConfirmDeal) return;
    await apiRequest(`/api/deals/${deleteConfirmDeal.id}`, { method: 'DELETE' });
    if (selectedDealId === deleteConfirmDeal.id) setSelectedDealId(null);
    setDeleteConfirmDeal(null);
    await onRefresh();
  }

  const activeDeal = deals.find((d) => d.id === selectedDealId) || null;
  const activeDealContract = activeDeal ? contracts.find((c) => c.dealId === activeDeal.id) : null;
  const activeDealDeliverables = activeDeal ? deliverables.filter((dl) => dl.dealId === activeDeal.id) : [];
  const activeDealCompliance = activeDeal ? complianceChecks.filter((c) => c.dealId === activeDeal.id) : [];
  const activeDealInvoices = activeDeal ? invoices.filter((i) => i.dealId === activeDeal.id) : [];
  const activeDealPayments = activeDeal ? payments.filter((p) => p.dealId === activeDeal.id) : [];

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={['Campaign Pipeline', 'Brand Deals']}
        title="Brand Deal Pipeline"
        description="Manage partnerships from pitch to confirmed payout. Deals sync deliverables, contracts, compliance, and analytics."
        actions={
          <>
            <button
              type="button"
              onClick={() => setShowAiInbox(true)}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-[#06382D] bg-white px-3.5 py-2 text-xs font-semibold text-[#06382D] hover:bg-[#FAFBF9]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>AI Deal Inbox</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-lg bg-[#06382D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#042D24]"
            >
              <Plus className="h-3.5 w-3.5 text-[#A5E52D]" />
              <span>New Deal</span>
            </button>
          </>
        }
      />

      {/* Top KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          variant="emerald"
          label="Open Pipeline Value"
          icon={<Briefcase className="h-4 w-4" />}
          value={<AnimatedNumber value={totalPipelineVal} formatter={(n) => formatMoney(n, defaultCurrency, language)} />}
          subtext={`${activeNonArchived.filter((d) => d.stage !== 'Paid' && d.stage !== 'Cancelled').length} active sponsorship(s)`}
        />
        <MetricCard
          label="Paid Deals Value"
          icon={<Wallet className="h-4 w-4" />}
          accentColor="green"
          value={<AnimatedNumber value={totalPaidVal} formatter={(n) => formatMoney(n, defaultCurrency, language)} />}
          subtext={`${activeNonArchived.filter((d) => d.stage === 'Paid').length} completed campaign(s)`}
        />
        <MetricCard
          label="Pending Deliverables"
          icon={<CalendarClock className="h-4 w-4" />}
          value={<AnimatedNumber value={deliverables.filter((dl) => dl.approvalStatus !== 'approved').length} />}
          subtext="Across active pipeline deals"
          onClick={() => onNavigateModule('deliverables')}
        />
        <MetricCard
          label="Pending Invoices"
          icon={<Receipt className="h-4 w-4" />}
          accentColor={pendingInvoicesList.length > 0 ? 'amber' : 'default'}
          value={<AnimatedNumber value={invoices.filter((inv) => inv.status !== 'Paid' && inv.status !== 'Cancelled').length} />}
          subtext="Awaiting brand settlement"
          onClick={() => onNavigateModule('invoices')}
        />
      </div>

      {/* Stage Distribution Quick Filter Strip */}
      <PanelCard className="p-3.5">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => {
              setStageFilter('ALL');
              setPage(1);
            }}
            className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
              stageFilter === 'ALL' ? 'bg-[#06382D] text-white' : 'bg-[#FAFBF9] text-[#69756F] hover:text-[#12241E]'
            }`}
          >
            All <span className="font-mono-nums ml-1 opacity-75">{activeNonArchived.length}</span>
          </button>
          {KANBAN_STAGES.map((st) => {
            const count = activeNonArchived.filter((d) => d.stage === st).length;
            if (count === 0 && stageFilter !== st) return null;
            return (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setStageFilter(st);
                  setPage(1);
                }}
                className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                  stageFilter === st ? 'bg-[#A5E52D] text-[#042D24]' : 'bg-[#FAFBF9] text-[#69756F] hover:text-[#12241E]'
                }`}
              >
                {st} <span className="font-mono-nums ml-1 opacity-75">{count}</span>
              </button>
            );
          })}
        </div>
      </PanelCard>

      {/* Filters & View Switch */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#E4EAE5] bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#69756F]" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search deals or brands..."
              className="w-full rounded-lg border border-[#E4EAE5] py-1.5 pl-8 pr-3 text-xs focus:border-[#06382D] focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter deals by stage"
            value={stageFilter}
            onChange={(e) => {
              setStageFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-1.5 text-xs"
          >
            <option value="ALL">All Stages</option>
            {DEAL_STAGES.map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>
          <select
            aria-label="Filter deals by platform"
            value={platformFilter}
            onChange={(e) => {
              setPlatformFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-1.5 text-xs"
          >
            <option value="ALL">All Platforms</option>
            <option value="YouTube">YouTube</option>
            <option value="Instagram">Instagram</option>
            <option value="TikTok">TikTok</option>
            <option value="Facebook">Facebook</option>
            <option value="Podcast">Podcast</option>
          </select>
        </div>

        <div className="inline-flex rounded-lg border border-[#E4EAE5] bg-[#FAFBF9] p-1 self-start">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ${
              viewMode === 'table' ? 'bg-white text-[#12241E] shadow-xs' : 'text-[#69756F]'
            }`}
          >
            <TableIcon className="h-3.5 w-3.5" />
            <span>Table</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('kanban')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ${
              viewMode === 'kanban' ? 'bg-white text-[#12241E] shadow-xs' : 'text-[#69756F]'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>Kanban</span>
          </button>
        </div>
      </div>

      {/* Empty State or Table/Kanban */}
      {filteredDeals.length === 0 ? (
        <EmptyState
          icon={<Briefcase className="h-5 w-5" />}
          title="No deals match your filter"
          description="Create a brand deal manually or paste a sponsorship email into the AI Deal Inbox."
          action={
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-lg bg-[#A5E52D] px-4 py-2 text-xs font-semibold text-[#042D24]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Deal</span>
            </button>
          }
        />
      ) : viewMode === 'table' ? (
        <PanelCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E4EAE5] bg-[#FAFBF9] text-[#69756F]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Deal & Campaign</th>
                  <th className="px-4 py-3 font-semibold">Brand</th>
                  <th className="px-4 py-3 font-semibold">Platform</th>
                  <th className="px-4 py-3 font-semibold">Stage</th>
                  <th className="px-4 py-3 font-semibold text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('compensation')}
                      className="inline-flex items-center gap-1 font-semibold hover:text-[#12241E]"
                    >
                      <span>Compensation</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort('deadline')}
                      className="inline-flex items-center gap-1 font-semibold hover:text-[#12241E]"
                    >
                      <span>Deadline</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4EAE5]">
                {pagedDeals.map((deal) => (
                  <tr key={deal.id} className="hover:bg-[#FAFBF9] transition-colors">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setSelectedDealId(deal.id)}
                        className="font-semibold text-[#12241E] hover:text-[#06382D] hover:underline text-left"
                      >
                        {deal.title}
                      </button>
                      <p className="text-[11px] text-[#69756F]">{deal.campaignName || 'General Campaign'}</p>
                    </td>
                    <td className="px-4 py-3 text-[#12241E]">{deal.brandName || 'Direct'}</td>
                    <td className="px-4 py-3 text-[#69756F]">{deal.platform}</td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Stage for ${deal.title}`}
                        value={deal.stage}
                        onChange={(e) => handleStageChange(deal, e.target.value)}
                        className="rounded-lg border border-[#E4EAE5] bg-white px-2.5 py-1 text-xs font-medium"
                      >
                        {DEAL_STAGES.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right font-mono-nums font-semibold">
                      {formatMoney(deal.compensation, deal.currency, language)}
                    </td>
                    <td className="px-4 py-3 font-mono-nums text-[#69756F]">{deal.deadline || '—'}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedDealId(deal.id)}
                          className="rounded-md border border-[#E4EAE5] px-2.5 py-1 text-[11px] font-semibold text-[#06382D] hover:bg-[#F4F6F3]"
                        >
                          Workspace
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete deal ${deal.title}`}
                          onClick={() => setDeleteConfirmDeal(deal)}
                          className="rounded-md p-1 text-[#69756F] hover:text-[#DC5C5C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar page={page} totalPages={totalPages} totalItems={filteredDeals.length} onPageChange={setPage} />
        </PanelCard>
      ) : (
        /* Interactive Drag-and-Drop Kanban Pipeline View */
        <div className="space-y-2">
          <p className="text-[11px] text-[#69756F]">Tip: Drag any deal card across columns to update its stage. Moving to Paid opens Payment Confirmation.</p>
          <div className="flex gap-3 overflow-x-auto pb-3">
            {KANBAN_STAGES.map((colStage) => {
              const colDeals = filteredDeals.filter((d) => d.stage === colStage);
              const isOver = dropTargetStage === colStage;
              return (
                <div
                  key={colStage}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropTargetStage(colStage);
                  }}
                  onDragLeave={() => setDropTargetStage(null)}
                  onDrop={async (e) => {
                    e.preventDefault();
                    setDropTargetStage(null);
                    const id = e.dataTransfer.getData('text/plain') || draggedDealId;
                    setDraggedDealId(null);
                    const dragged = deals.find((d) => d.id === id);
                    if (dragged) {
                      await handleStageChange(dragged, colStage);
                    }
                  }}
                  className={`w-64 shrink-0 rounded-xl border p-3 transition-colors ${
                    isOver ? 'border-[#06382D] bg-[#A5E52D]/15' : 'border-[#E4EAE5] bg-[#FAFBF9]'
                  }`}
                >
                  <div className="mb-3 flex items-center justify-between text-xs font-bold text-[#12241E]">
                    <span>{colStage}</span>
                    <span className="font-mono-nums text-[#69756F]">{colDeals.length}</span>
                  </div>
                  <div className="space-y-2.5 min-h-[80px]">
                    {colDeals.map((deal) => (
                      <div
                        key={deal.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggedDealId(deal.id);
                          e.dataTransfer.setData('text/plain', deal.id);
                        }}
                        onDragEnd={() => {
                          setDraggedDealId(null);
                          setDropTargetStage(null);
                        }}
                        className="cursor-grab active:cursor-grabbing rounded-xl border border-[#E4EAE5] bg-white p-3 text-xs shadow-2xs hover:border-[#06382D]/35 transition-all"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedDealId(deal.id)}
                          className="font-semibold text-[#12241E] hover:underline text-left"
                        >
                          {deal.title}
                        </button>
                        <p className="mt-1 text-[#69756F]">{deal.brandName || 'Direct'} · {deal.platform}</p>
                        <div className="mt-2 flex items-center justify-between">
                          <span className="font-mono-nums font-bold text-[#06382D]">
                            {formatMoney(deal.compensation, deal.currency, language)}
                          </span>
                          {deal.deadline && <span className="font-mono-nums text-[10px] text-[#69756F]">{deal.deadline}</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Side-by-side Supporting Context: Upcoming Deliverables & Pending Payments */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <PanelCard className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold text-[#12241E]">
              <CheckSquare className="h-4 w-4 text-[#06382D]" /> Upcoming Deliverables
            </h3>
            <button type="button" onClick={() => onNavigateModule('deliverables')} className="text-xs font-semibold text-[#06382D] hover:underline">
              Open Deliverables →
            </button>
          </div>
          {pendingDeliverablesList.length === 0 ? (
            <p className="py-4 text-xs text-[#69756F]">All active deliverables are approved.</p>
          ) : (
            <div className="divide-y divide-[#E4EAE5] text-xs">
              {pendingDeliverablesList.map((dl) => (
                <div key={dl.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-semibold text-[#12241E]">{dl.title}</p>
                    <p className="text-[#69756F]">{dl.platform} · {dl.submissionStatus}</p>
                  </div>
                  <span className="font-mono-nums text-[#69756F]">{dl.dueDate || 'Unscheduled'}</span>
                </div>
              ))}
            </div>
          )}
        </PanelCard>

        <PanelCard className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-display text-sm font-bold text-[#12241E]">
              <Receipt className="h-4 w-4 text-[#06382D]" /> Pending Invoice Settlements
            </h3>
            <button type="button" onClick={() => onNavigateModule('invoices')} className="text-xs font-semibold text-[#06382D] hover:underline">
              Open Invoices →
            </button>
          </div>
          {pendingInvoicesList.length === 0 ? (
            <p className="py-4 text-xs text-[#69756F]">No unpaid invoices pending right now.</p>
          ) : (
            <div className="divide-y divide-[#E4EAE5] text-xs">
              {pendingInvoicesList.map((inv) => (
                <div key={inv.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-mono-nums font-semibold text-[#12241E]">{inv.invoiceNumber} · {inv.brandName}</p>
                    <StatusChip label={inv.status} tone={inv.status === 'Overdue' ? 'danger' : 'warning'} />
                  </div>
                  <span className="font-mono-nums font-bold text-[#12241E]">
                    {formatMoney(inv.totalAmount, inv.currency, language)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </PanelCard>
      </div>

      {/* Connected Deal Detail Drawer */}
      <AnimatedDrawer
        open={Boolean(activeDeal)}
        onClose={() => setSelectedDealId(null)}
        ariaLabel="Deal Workspace Drawer"
      >
        {activeDeal && (
          <>
            <div className="flex items-start justify-between border-b border-[#E4EAE5] pb-4">
              <div>
                <p className="text-xs font-semibold text-[#06382D]">{activeDeal.brandName || 'Direct Brand'} · {activeDeal.platform}</p>
                <h3 className="mt-1 font-display text-xl font-bold text-[#12241E]">{activeDeal.title}</h3>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#69756F]">
                  <StatusChip label={activeDeal.stage} tone={activeDeal.stage === 'Paid' ? 'success' : 'emerald'} />
                  <span>Value: <strong className="font-mono-nums text-[#12241E]">{formatMoney(activeDeal.compensation, activeDeal.currency, language)}</strong></span>
                  {activeDeal.deadline && <span>· Due {activeDeal.deadline}</span>}
                </div>
              </div>
              <button
                type="button"
                aria-label="Close deal workspace"
                onClick={() => setSelectedDealId(null)}
                className="rounded-lg border border-[#E4EAE5] p-2 text-[#69756F] hover:bg-[#FAFBF9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
              <div className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-semibold text-[#12241E]">
                    <Building2 className="h-3.5 w-3.5 text-[#06382D]" /> Brand & Terms
                  </span>
                  <button type="button" onClick={() => onNavigateModule('brands')} className="text-[#06382D] hover:underline">
                    Brands
                  </button>
                </div>
                <p className="mt-2 text-[#69756F]">Payment Terms: {activeDeal.paymentTerms || 'Net 15'}</p>
                <p className="mt-1 text-[#69756F]">Exclusivity: {activeDeal.exclusivityTerms || 'None noted'}</p>
                <p className="mt-1 text-[#69756F]">Usage Rights: {activeDeal.usageRightsSummary || 'Standard organic'}</p>
              </div>

              <div className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-semibold text-[#12241E]">
                    <FileText className="h-3.5 w-3.5 text-[#06382D]" /> Contract
                  </span>
                  <button type="button" onClick={() => onNavigateModule('contracts')} className="text-[#06382D] hover:underline">
                    Open Contracts
                  </button>
                </div>
                <p className="mt-2 text-[#69756F]">
                  {activeDealContract
                    ? `${activeDealContract.title} (${activeDealContract.reviewStatus})`
                    : 'No contract attached yet.'}
                </p>
              </div>

              <div className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-semibold text-[#12241E]">
                    <CheckSquare className="h-3.5 w-3.5 text-[#06382D]" /> Deliverables ({activeDealDeliverables.length})
                  </span>
                  <button type="button" onClick={() => onNavigateModule('deliverables')} className="text-[#06382D] hover:underline">
                    Manage
                  </button>
                </div>
                <div className="mt-2 space-y-1 text-[#69756F]">
                  {activeDealDeliverables.length === 0
                    ? 'No deliverables added yet.'
                    : activeDealDeliverables.map((d) => (
                        <p key={d.id}>• {d.title} ({d.submissionStatus})</p>
                      ))}
                </div>
              </div>

              <div className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-semibold text-[#12241E]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#06382D]" /> Compliance ({activeDealCompliance.length})
                  </span>
                  <button type="button" onClick={() => onNavigateModule('compliance')} className="text-[#06382D] hover:underline">
                    Run Check
                  </button>
                </div>
                <p className="mt-2 text-[#69756F]">
                  {activeDealCompliance.length === 0
                    ? 'No compliance check run for this deal yet.'
                    : `Latest status: ${activeDealCompliance[0].reviewLabel}`}
                </p>
              </div>

              <div className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-4 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-semibold text-[#12241E]">
                    <Receipt className="h-3.5 w-3.5 text-[#06382D]" /> Invoices & Confirmed Payments
                  </span>
                  <button type="button" onClick={() => onNavigateModule('invoices')} className="text-[#06382D] hover:underline">
                    Open Invoices
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-4 text-[#69756F]">
                  <span>Invoices: {activeDealInvoices.length}</span>
                  <span>
                    Paid Total:{' '}
                    <strong className="font-mono-nums text-[#12241E]">
                      {formatMoney(
                        activeDealPayments.reduce((s, p) => s + p.amount, 0),
                        activeDeal.currency,
                        language
                      )}
                    </strong>
                  </span>
                  {activeDeal.stage !== 'Paid' && (
                    <button
                      type="button"
                      onClick={() => handleStageChange(activeDeal, 'Paid')}
                      className="inline-flex items-center gap-1 font-semibold text-[#06382D] hover:underline"
                    >
                      <CreditCard className="h-3.5 w-3.5" /> Record Payment & Mark Paid
                    </button>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-[#E4EAE5] bg-white p-4 sm:col-span-2 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-semibold text-[#12241E]">
                    <Sparkles className="h-3.5 w-3.5 text-[#06382D]" /> AI Email & Negotiation Assistant
                  </span>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Draft goal"
                      value={proposalGoal}
                      onChange={(e) => setProposalGoal(e.target.value as any)}
                      className="rounded-lg border border-[#E4EAE5] bg-white px-2.5 py-1 text-xs"
                    >
                      <option value="pitch">Campaign Pitch</option>
                      <option value="follow_up">Check-in / Follow-up</option>
                      <option value="negotiate_rate">Rate Negotiation</option>
                      <option value="invoice_nudge">Invoice Follow-up</option>
                    </select>
                    <button
                      type="button"
                      disabled={proposalLoading}
                      onClick={() => handleGenerateProposal(activeDeal.id)}
                      className="btn-tactile inline-flex items-center gap-1 rounded-lg bg-[#06382D] px-3 py-1.5 font-semibold text-white disabled:opacity-60"
                    >
                      {proposalLoading && <Loader2 className="h-3 w-3 animate-spin" />}
                      <span>Draft Email</span>
                    </button>
                  </div>
                </div>
                {proposalErr && <p className="text-[#9C2B2B]">{proposalErr}</p>}
                {proposalDraft && (
                  <div className="space-y-2 rounded-lg border border-[#E4EAE5] bg-[#FAFBF9] p-3">
                    <p className="font-semibold text-[#12241E]">Subject: {proposalDraft.subject}</p>
                    <pre className="whitespace-pre-wrap font-sans text-[#12241E]">{proposalDraft.emailDraft}</pre>
                    {proposalDraft.negotiationTips.length > 0 && (
                      <div className="border-t border-[#E4EAE5] pt-2 space-y-1">
                        <p className="font-semibold text-[#06382D]">Negotiation Notes</p>
                        {proposalDraft.negotiationTips.map((tip, i) => (
                          <p key={i} className="text-[#69756F]">• {tip}</p>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </AnimatedDrawer>

      {/* Guided Create Deal Modal */}
      <AnimatedModal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Create Brand Deal"
        subtitle="Automatically connects to Pipeline, Deliverables, Contracts, and Analytics."
        maxWidth="max-w-2xl"
      >
        {aiUncertain.length > 0 && (
          <div className="mb-4 rounded-xl border border-[#E6A83A]/50 bg-[#E6A83A]/10 p-3 text-xs text-[#12241E]">
            <p className="font-semibold">AI Extraction Review Required</p>
            <p className="mt-1 text-[#69756F]">
              Please verify these uncertain or missing fields before saving: {aiUncertain.join(', ')}
            </p>
          </div>
        )}

        {formError && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-[#DC5C5C]/40 bg-[#DC5C5C]/10 p-3 text-xs text-[#9C2B2B]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSaveDeal} className="space-y-4">
          <div className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-4">
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-[#12241E]">1. Brand Partner</label>
              <button
                type="button"
                onClick={() => setInlineBrandMode((v) => !v)}
                className="text-xs font-semibold text-[#06382D] hover:underline"
              >
                {inlineBrandMode ? 'Select Existing Brand' : '+ Create New Brand Inline'}
              </button>
            </div>

            {inlineBrandMode ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={newBrandName}
                  onChange={(e) => setNewBrandName(e.target.value)}
                  placeholder="New Brand Name"
                  className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-2 text-xs"
                />
                <input
                  type="email"
                  value={newBrandEmail}
                  onChange={(e) => setNewBrandEmail(e.target.value)}
                  placeholder="Brand Contact Email (optional)"
                  className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-2 text-xs"
                />
              </div>
            ) : (
              <>
                <select
                  aria-label="Select brand"
                  value={brandId}
                  onChange={(e) => setBrandId(e.target.value)}
                  className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2 text-xs"
                >
                  <option value="">-- Select an existing brand (optional) --</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>{b.name} ({b.industry || 'Brand'})</option>
                  ))}
                </select>
                {selectedBrandObj && (
                  <p className="mt-2 text-[11px] text-[#69756F]">
                    History: {selectedBrandDeals.length} previous deal(s) · Primary contact:{' '}
                    {selectedBrandObj.contacts[0]?.email || 'No email logged'}
                  </p>
                )}
              </>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#12241E] mb-1">Deal Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Winter Gadget Review"
                className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#12241E] mb-1">Campaign Name</label>
              <input
                type="text"
                value={campaignName}
                onChange={(e) => setCampaignName(e.target.value)}
                placeholder="e.g. Q4 Holiday Launch"
                className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#12241E] mb-1">Compensation</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min="0"
                  value={compensation}
                  onChange={(e) => setCompensation(e.target.value)}
                  placeholder="45000"
                  className="flex-1 rounded-lg border border-[#E4EAE5] px-3 py-2 text-xs font-mono-nums"
                />
                <select
                  aria-label="Deal currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="rounded-lg border border-[#E4EAE5] bg-white px-2.5 py-2 text-xs"
                >
                  <option value="BDT">BDT</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#12241E] mb-1">Primary Platform</label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2 text-xs"
              >
                <option value="YouTube">YouTube</option>
                <option value="Instagram">Instagram</option>
                <option value="TikTok">TikTok</option>
                <option value="Facebook">Facebook</option>
                <option value="Podcast">Podcast</option>
                <option value="Blog">Blog</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#12241E] mb-1">Pipeline Stage</label>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value)}
                className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2 text-xs"
              >
                {DEAL_STAGES.filter((s) => s !== 'Paid').map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#12241E] mb-1">Target Deadline</label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#12241E] mb-1">
              Deliverables (comma-separated, automatically added to Deliverables)
            </label>
            <input
              type="text"
              value={deliverablesDraft}
              onChange={(e) => setDeliverablesDraft(e.target.value)}
              placeholder="e.g. 1x YouTube Dedicated Video, 2x Instagram Stories"
              className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2 text-xs"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#06382D]"
          >
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showAdvanced ? 'rotate-180' : ''}`} />
            <span>{showAdvanced ? 'Hide Contract & Terms' : 'Add Contract Text, Exclusivity & Payment Terms'}</span>
          </button>

          {showAdvanced && (
            <div className="space-y-3 rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold mb-1">Payment Terms</label>
                  <input
                    type="text"
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                    className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Exclusivity</label>
                  <input
                    type="text"
                    value={exclusivityTerms}
                    onChange={(e) => setExclusivityTerms(e.target.value)}
                    placeholder="e.g. 30 days tech accessories"
                    className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Usage Rights Summary</label>
                <input
                  type="text"
                  value={usageRightsSummary}
                  onChange={(e) => setUsageRightsSummary(e.target.value)}
                  placeholder="e.g. 3 months organic + paid whitelisting"
                  className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Paste Contract Text (optional)</label>
                <textarea
                  rows={3}
                  value={contractTextDraft}
                  onChange={(e) => setContractTextDraft(e.target.value)}
                  placeholder="Contract text saved here appears in Contracts for review."
                  className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2 text-xs"
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="rounded-lg border border-[#E4EAE5] px-4 py-2 text-xs font-semibold text-[#69756F]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-lg bg-[#06382D] px-5 py-2 text-xs font-semibold text-white hover:bg-[#042D24] disabled:opacity-60"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Save Deal</span>
            </button>
          </div>
        </form>
      </AnimatedModal>

      {/* AI Deal Inbox Modal */}
      <AnimatedModal
        open={showAiInbox}
        onClose={() => setShowAiInbox(false)}
        title="AI Deal Inbox"
        subtitle="Paste a sponsorship email or brief. Extracted terms open for your approval before saving."
        maxWidth="max-w-xl"
      >
        {aiError && (
          <div className="mb-3 rounded-xl border border-[#DC5C5C]/40 bg-[#DC5C5C]/10 p-3 text-xs text-[#9C2B2B]">
            {aiError}
          </div>
        )}
        <textarea
          rows={7}
          value={inboxRawText}
          onChange={(e) => setInboxRawText(e.target.value)}
          placeholder="Paste sponsorship email, brand brief, or offer terms here..."
          className="w-full rounded-xl border border-[#E4EAE5] p-3 text-xs focus:border-[#06382D] focus:outline-none"
        />
        <div className="mt-4 flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              setShowAiInbox(false);
              setShowCreateModal(true);
            }}
            className="text-xs font-semibold text-[#69756F] hover:text-[#12241E]"
          >
            Enter manually instead
          </button>
          <button
            type="button"
            disabled={aiExtracting || !inboxRawText.trim()}
            onClick={handleExtractAi}
            className="btn-tactile inline-flex items-center gap-2 rounded-lg bg-[#06382D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#042D24] disabled:opacity-60"
          >
            {aiExtracting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-[#A5E52D]" />}
            <span>Extract for Review</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </AnimatedModal>

      {/* Payment Confirmation Modal */}
      <AnimatedModal
        open={Boolean(paidPromptDeal)}
        onClose={() => setPaidPromptDeal(null)}
        title="Confirm Payment Details"
        subtitle={
          paidPromptDeal
            ? `Deals and invoices are only marked Paid after recording a verified payment reference for ${paidPromptDeal.title}.`
            : undefined
        }
        maxWidth="max-w-md"
      >
        {paidPromptDeal && (
          <>
            {payError && (
              <div className="mb-3 rounded-lg border border-[#DC5C5C]/40 bg-[#DC5C5C]/10 p-2.5 text-xs text-[#9C2B2B]">
                {payError}
              </div>
            )}
            <form onSubmit={handleConfirmPaid} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Amount Received ({paidPromptDeal.currency})</label>
                <input
                  type="number"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2 text-xs font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Payment Method</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2 text-xs"
                >
                  <option value="Bank Transfer">Bank Transfer / EFT</option>
                  <option value="bKash / Nagad">bKash / Nagad</option>
                  <option value="Wise / Payoneer">Wise / Payoneer</option>
                  <option value="Wire Transfer">International Wire</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Transaction Reference *</label>
                <input
                  type="text"
                  required
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2 text-xs font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Date Received</label>
                <input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaidPromptDeal(null)}
                  className="rounded-lg border border-[#E4EAE5] px-4 py-2 text-xs font-semibold text-[#69756F]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-tactile rounded-lg bg-[#06382D] px-4 py-2 text-xs font-semibold text-white"
                >
                  Confirm & Mark Paid
                </button>
              </div>
            </form>
          </>
        )}
      </AnimatedModal>

      {/* Delete Confirmation Dialog */}
      <AnimatedModal
        open={Boolean(deleteConfirmDeal)}
        onClose={() => setDeleteConfirmDeal(null)}
        title="Delete Deal?"
        maxWidth="max-w-sm"
      >
        {deleteConfirmDeal && (
          <>
            <p className="text-xs text-[#69756F]">
              Are you sure you want to permanently remove <strong>{deleteConfirmDeal.title}</strong>?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmDeal(null)}
                className="rounded-lg border border-[#E4EAE5] px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteDeal}
                className="rounded-lg bg-[#DC5C5C] px-4 py-2 text-xs font-semibold text-white"
              >
                Delete Deal
              </button>
            </div>
          </>
        )}
      </AnimatedModal>
    </div>
  );
}
