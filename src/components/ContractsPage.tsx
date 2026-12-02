import { useState, useEffect, type FormEvent } from 'react';
import {
  Plus,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  FileText,
  Loader2,
  Search,
  Scale,
  Clock,
  FileCheck2,
} from 'lucide-react';
import type { Contract, Deal } from '../types';
import { apiRequest } from '../utils/api';
import {
  AnimatedModal,
  AnimatedNumber,
  EmptyState,
  MetricCard,
  PageHeader,
  PanelCard,
  StatusChip,
  ToastBanner,
} from './ui/DesignSystem';

interface ContractsPageProps {
  contracts: Contract[];
  deals: Deal[];
  openCreateInitially?: boolean;
  onResetCreateFlag?: () => void;
  onRefresh: () => Promise<void>;
}

const CONTRACT_STATUS_TONE: Record<Contract['reviewStatus'], { label: string; tone: 'success' | 'warning' | 'neutral' }> = {
  approved: { label: 'Approved', tone: 'success' },
  pending_review: { label: 'Pending Review', tone: 'neutral' },
  needs_clarification: { label: 'Needs Clarification', tone: 'warning' },
};

export function ContractsPage({
  contracts,
  deals,
  openCreateInitially,
  onResetCreateFlag,
  onRefresh,
}: ContractsPageProps) {
  const [showUpload, setShowUpload] = useState(Boolean(openCreateInitially));
  const [selectedId, setSelectedId] = useState<string | null>(contracts[0]?.id || null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | Contract['reviewStatus']>('ALL');
  const [toast, setToast] = useState('');

  const [title, setTitle] = useState('');
  const [dealId, setDealId] = useState('');
  const [fileName, setFileName] = useState('agreement.txt');
  const [rawText, setRawText] = useState('');
  const [extractedTerms, setExtractedTerms] = useState<Record<string, any>>({});
  const [uncertainFields, setUncertainFields] = useState<string[]>([]);
  const [obligations, setObligations] = useState<any[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (openCreateInitially) {
      setShowUpload(true);
      onResetCreateFlag?.();
    }
  }, [openCreateInitially, onResetCreateFlag]);

  async function handleFileSelect(file: File | undefined) {
    if (!file) return;
    setFileName(file.name);
    if (!title) setTitle(file.name.replace(/\.[^.]+$/, ''));
    const text = await file.text();
    setRawText(text.slice(0, 25000));
  }

  async function handleExtractAi() {
    setAiError('');
    setAiLoading(true);
    try {
      const res = await apiRequest<{ extracted: any }>('/api/ai/extract-contract', {
        method: 'POST',
        body: JSON.stringify({ rawText }),
      });
      const ex = res.extracted || {};
      setExtractedTerms({
        compensation: ex.compensation || '',
        paymentTerms: ex.paymentTerms || '',
        usageRights: ex.usageRights || '',
        exclusivity: ex.exclusivity || '',
        revisionLimit: ex.revisionLimit || '',
        termination: ex.termination || '',
      });
      setUncertainFields(Array.isArray(ex.uncertainFields) ? ex.uncertainFields : []);
      setObligations(Array.isArray(ex.obligations) ? ex.obligations : []);
    } catch (err: any) {
      setAiError(err.message);
    } finally {
      setAiLoading(false);
    }
  }

  async function handleSaveContract(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ id: string }>('/api/contracts', {
        method: 'POST',
        body: JSON.stringify({
          dealId: dealId || null,
          title,
          fileName,
          rawText,
          extractedTerms,
          uncertainFields,
          obligations,
        }),
      });
      setShowUpload(false);
      setSelectedId(res.id);
      setTitle('');
      setRawText('');
      setExtractedTerms({});
      setUncertainFields([]);
      setObligations([]);
      setToast('Contract saved for clause & obligation review.');
      await onRefresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleApproveContract(contract: Contract, nextStatus: 'approved' | 'needs_clarification') {
    await apiRequest(`/api/contracts/${contract.id}/review`, {
      method: 'PATCH',
      body: JSON.stringify({
        reviewStatus: nextStatus,
        extractedTerms: contract.extractedTerms,
        obligations: contract.obligations,
      }),
    });
    setToast(
      nextStatus === 'approved'
        ? 'Contract approved and commercial terms synced to linked deal.'
        : 'Contract flagged for brand clarification.'
    );
    await onRefresh();
  }

  const filteredContracts = contracts.filter((c) => {
    if (statusFilter !== 'ALL' && c.reviewStatus !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return c.title.toLowerCase().includes(q) || c.fileName.toLowerCase().includes(q);
    }
    return true;
  });

  const active = filteredContracts.find((c) => c.id === selectedId) || filteredContracts[0] || null;
  const linkedDeal = active?.dealId ? deals.find((d) => d.id === active.dealId) : null;

  const approvedCount = contracts.filter((c) => c.reviewStatus === 'approved').length;
  const reviewNeededCount = contracts.filter((c) => c.reviewStatus !== 'approved').length;
  const openObligationsCount = contracts.reduce(
    (sum, c) => sum + c.obligations.filter((ob) => ob.status === 'pending').length,
    0
  );

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={['Pipeline', 'Contracts']}
        title="Contract Workspace"
        description="Extract commercial terms, flag uncertain clauses, and approve obligations linked directly to your brand deals."
        actions={
          <button
            type="button"
            onClick={() => setShowUpload(true)}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#06382D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#042D24] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Upload / Add Contract</span>
          </button>
        }
      />

      {toast && <ToastBanner message={toast} onDismiss={() => setToast('')} />}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricCard
          variant="emerald"
          label="Total Agreements"
          value={<AnimatedNumber value={contracts.length} />}
          subtext={`${contracts.filter((c) => c.dealId).length} linked to deals`}
          icon={<Scale className="h-4 w-4" />}
        />
        <MetricCard
          label="Approved Contracts"
          value={<AnimatedNumber value={approvedCount} />}
          accentColor="green"
          subtext="Terms synced to campaign records"
          icon={<FileCheck2 className="h-4 w-4" />}
        />
        <MetricCard
          label="Pending / Clarification"
          value={<AnimatedNumber value={reviewNeededCount} />}
          accentColor={reviewNeededCount > 0 ? 'amber' : 'default'}
          subtext="Require creator sign-off"
          icon={<Clock className="h-4 w-4" />}
        />
        <MetricCard
          label="Open Obligations"
          value={<AnimatedNumber value={openObligationsCount} />}
          subtext="Tracked contractual commitments"
          icon={<FileText className="h-4 w-4" />}
        />
      </div>

      {/* Explicit Legal Disclaimer */}
      <div className="flex items-start gap-3 rounded-xl border border-[#E6A83A]/40 bg-[#E6A83A]/10 p-3.5 text-xs text-[#12241E]">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B77B14]" />
        <span>
          <strong>Informational Summary Only:</strong> AI contract term extraction is an organizational aid and does not constitute legal advice. Always review original contract text before signing.
        </span>
      </div>

      {contracts.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-5 w-5" />}
          title="No contracts uploaded yet"
          description="Upload a brand agreement or paste contract clauses to extract payment terms, usage rights, and obligations."
          action={
            <button
              type="button"
              onClick={() => setShowUpload(true)}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#A5E52D] px-4 py-2 text-xs font-semibold text-[#042D24]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add First Contract</span>
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[310px_1fr]">
          <PanelCard className="p-3.5 space-y-3 self-start">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#69756F]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search contracts..."
                className="w-full rounded-lg border border-[#E4EAE5] bg-[#FAFBF9] py-2 pl-8 pr-3 text-xs focus:border-[#06382D] focus:outline-none"
              />
            </div>
            <select
              aria-label="Filter contracts by review status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="w-full rounded-lg border border-[#E4EAE5] bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="ALL">All Statuses ({contracts.length})</option>
              <option value="pending_review">Pending Review</option>
              <option value="needs_clarification">Needs Clarification</option>
              <option value="approved">Approved</option>
            </select>
            <div className="space-y-1.5 max-h-[520px] overflow-y-auto pr-0.5">
              {filteredContracts.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#69756F]">No contracts match filters.</p>
              ) : (
                filteredContracts.map((c) => {
                  const st = CONTRACT_STATUS_TONE[c.reviewStatus];
                  const isActive = active?.id === c.id;
                  const cDeal = c.dealId ? deals.find((d) => d.id === c.dealId) : null;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedId(c.id)}
                      className={`flex w-full flex-col gap-1.5 rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors ${
                        isActive
                          ? 'border-[#06382D] bg-[#06382D] text-white'
                          : 'border-transparent hover:border-[#E4EAE5] hover:bg-[#FAFBF9]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold truncate">{c.title}</span>
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${
                            c.reviewStatus === 'approved'
                              ? 'bg-[#36A86C]'
                              : c.reviewStatus === 'needs_clarification'
                                ? 'bg-[#E6A83A]'
                                : 'bg-[#9CA8A1]'
                          }`}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className={`truncate ${isActive ? 'text-white/75' : 'text-[#69756F]'}`}>
                          {cDeal ? cDeal.title : c.fileName}
                        </span>
                        <span className={`whitespace-nowrap shrink-0 ${isActive ? 'text-[#A5E52D] font-semibold' : 'text-[#69756F]'}`}>
                          {st.label}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </PanelCard>

          {active ? (
            <PanelCard className="p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4EAE5] pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-lg font-bold text-[#12241E]">{active.title}</h3>
                    <StatusChip
                      label={CONTRACT_STATUS_TONE[active.reviewStatus].label}
                      tone={CONTRACT_STATUS_TONE[active.reviewStatus].tone}
                    />
                  </div>
                  <p className="mt-1 text-xs text-[#69756F]">
                    File: <span className="font-medium text-[#12241E]">{active.fileName}</span> · Linked Deal:{' '}
                    <span className="font-medium text-[#06382D]">{linkedDeal ? linkedDeal.title : 'Not linked'}</span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleApproveContract(active, 'needs_clarification')}
                    className="btn-tactile rounded-xl border border-[#E6A83A]/50 bg-white px-3 py-1.5 text-xs font-semibold text-[#96620B] hover:bg-[#FAFBF9]"
                  >
                    Flag Clarification
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApproveContract(active, 'approved')}
                    className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#06382D] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#042D24]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#A5E52D]" />
                    <span>Approve & Sync to Deal</span>
                  </button>
                </div>
              </div>

              {active.uncertainFields.length > 0 && (
                <div className="rounded-xl border border-[#E6A83A]/40 bg-[#E6A83A]/10 p-3 text-xs text-[#12241E]">
                  <strong className="text-[#96620B]">Uncertain / Missing Clauses:</strong> {active.uncertainFields.join(', ')}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                <div className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3.5">
                  <p className="text-[#69756F]">Payment Terms</p>
                  <p className="mt-1 font-semibold text-[#12241E]">{active.extractedTerms.paymentTerms || 'Not extracted'}</p>
                </div>
                <div className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3.5">
                  <p className="text-[#69756F]">Usage Rights</p>
                  <p className="mt-1 font-semibold text-[#12241E]">{active.extractedTerms.usageRights || 'Not extracted'}</p>
                </div>
                <div className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3.5">
                  <p className="text-[#69756F]">Exclusivity</p>
                  <p className="mt-1 font-semibold text-[#12241E]">{active.extractedTerms.exclusivity || 'None specified'}</p>
                </div>
                <div className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3.5">
                  <p className="text-[#69756F]">Deal Comparison</p>
                  <p className="mt-1 font-semibold text-[#12241E]">
                    {linkedDeal
                      ? `${linkedDeal.paymentTerms} · ${linkedDeal.compensation.toLocaleString()} ${linkedDeal.currency}`
                      : 'Link a deal to compare terms'}
                  </p>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <h4 className="font-display text-sm font-bold text-[#12241E]">
                    Contractual Obligations ({active.obligations.length})
                  </h4>
                </div>
                <div className="mt-2.5 space-y-2 text-xs">
                  {active.obligations.length === 0 ? (
                    <p className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-4 text-[#69756F]">
                      No obligations extracted from this agreement.
                    </p>
                  ) : (
                    active.obligations.map((ob) => (
                      <div
                        key={ob.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3"
                      >
                        <div>
                          <span className="font-semibold text-[#06382D]">{ob.category}: </span>
                          <span className="text-[#12241E]">{ob.description}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-nums text-[#69756F]">{ob.dueDate || '—'}</span>
                          <StatusChip
                            label={ob.status}
                            tone={ob.status === 'completed' ? 'success' : ob.isUncertain ? 'warning' : 'neutral'}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div>
                <h4 className="flex items-center gap-1.5 font-display text-sm font-bold text-[#12241E]">
                  <FileText className="h-4 w-4 text-[#06382D]" /> Source Agreement Text
                </h4>
                <pre className="mt-2 max-h-56 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3.5 text-xs leading-relaxed text-[#69756F]">
                  {active.rawText}
                </pre>
              </div>
            </PanelCard>
          ) : (
            <EmptyState
              title="No matching contracts"
              description="Adjust your search or review-status filter to inspect contracts."
            />
          )}
        </div>
      )}

      <AnimatedModal
        open={showUpload}
        onClose={() => setShowUpload(false)}
        title="Upload & Review Contract"
        subtitle="Load a contract file or paste clauses to run term & obligation extraction."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveContract} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">Contract Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Q4 Brand Sponsorship Agreement"
                className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Associate Deal</label>
              <select
                value={dealId}
                onChange={(e) => setDealId(e.target.value)}
                className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2"
              >
                <option value="">-- Optional --</option>
                {deals.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold">Load Document File (.txt, .md, or paste text below)</label>
            <input
              type="file"
              accept=".txt,.md,.csv,.pdf"
              onChange={(e) => handleFileSelect(e.target.files?.[0])}
              className="block w-full text-xs text-[#69756F]"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="font-semibold">Contract Text *</label>
              <button
                type="button"
                disabled={aiLoading || !rawText.trim()}
                onClick={handleExtractAi}
                className="btn-tactile inline-flex items-center gap-1.5 rounded-lg bg-[#A5E52D] px-3 py-1 font-semibold text-[#042D24] disabled:opacity-50"
              >
                {aiLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                <span>Extract Terms with AI</span>
              </button>
            </div>
            <textarea
              rows={5}
              required
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Paste the sponsorship agreement clauses here..."
              className="w-full rounded-lg border border-[#E4EAE5] p-3"
            />
          </div>

          {aiError && <p className="text-[#DC5C5C]">{aiError}</p>}

          <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">Payment Terms (Editable)</label>
              <input
                type="text"
                value={extractedTerms.paymentTerms || ''}
                onChange={(e) => setExtractedTerms({ ...extractedTerms, paymentTerms: e.target.value })}
                className="w-full rounded-lg border border-[#E4EAE5] bg-white px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Usage Rights (Editable)</label>
              <input
                type="text"
                value={extractedTerms.usageRights || ''}
                onChange={(e) => setExtractedTerms({ ...extractedTerms, usageRights: e.target.value })}
                className="w-full rounded-lg border border-[#E4EAE5] bg-white px-2.5 py-1.5"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-semibold">Exclusivity Clauses (Editable)</label>
              <input
                type="text"
                value={extractedTerms.exclusivity || ''}
                onChange={(e) => setExtractedTerms({ ...extractedTerms, exclusivity: e.target.value })}
                className="w-full rounded-lg border border-[#E4EAE5] bg-white px-2.5 py-1.5"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowUpload(false)}
              className="rounded-lg border border-[#E4EAE5] px-4 py-2 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-tactile rounded-lg bg-[#06382D] px-4 py-2 font-semibold text-white disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save for Review'}
            </button>
          </div>
        </form>
      </AnimatedModal>
    </div>
  );
}
