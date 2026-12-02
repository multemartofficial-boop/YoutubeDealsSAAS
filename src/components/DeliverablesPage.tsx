import { useState, useEffect, type FormEvent } from 'react';
import {
  Plus,
  Calendar,
  List,
  CheckCircle2,
  MessageSquareWarning,
  ExternalLink,
  Search,
  Layers,
  Clock,
  Send,
} from 'lucide-react';
import type { Deal, Deliverable, DeliverableType, Revision } from '../types';
import { apiRequest } from '../utils/api';
import {
  AnimatedModal,
  AnimatedNumber,
  EmptyState,
  MetricCard,
  PageHeader,
  PanelCard,
  SegmentedTabs,
  StatusChip,
  ToastBanner,
} from './ui/DesignSystem';

interface DeliverablesPageProps {
  deliverables: Deliverable[];
  revisions: Revision[];
  deals: Deal[];
  openCreateInitially?: boolean;
  onResetCreateFlag?: () => void;
  onRefresh: () => Promise<void>;
}

const DELIVERABLE_TYPES: DeliverableType[] = [
  'YouTube video',
  'YouTube Short',
  'Instagram Reel',
  'Instagram Story',
  'TikTok video',
  'Podcast integration',
  'Blog post',
  'Other',
];

const STATUS_META: Record<
  Deliverable['submissionStatus'],
  { label: string; tone: 'neutral' | 'emerald' | 'warning' | 'success' }
> = {
  planned: { label: 'Planned', tone: 'neutral' },
  in_progress: { label: 'In Progress', tone: 'emerald' },
  submitted: { label: 'Submitted', tone: 'emerald' },
  revision_requested: { label: 'Revision Requested', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
};

export function DeliverablesPage({
  deliverables,
  revisions,
  deals,
  openCreateInitially,
  onResetCreateFlag,
  onRefresh,
}: DeliverablesPageProps) {
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | Deliverable['submissionStatus']>('ALL');
  const [platformFilter, setPlatformFilter] = useState('ALL');
  const [toast, setToast] = useState('');

  const [showCreate, setShowCreate] = useState(Boolean(openCreateInitially));
  const [dealId, setDealId] = useState(deals[0]?.id || '');
  const [title, setTitle] = useState('');
  const [deliverableType, setDeliverableType] = useState<DeliverableType>('YouTube video');
  const [platform, setPlatform] = useState('YouTube');
  const [dueDate, setDueDate] = useState('');
  const [contentUrl, setContentUrl] = useState('');

  // Submit Draft Modal
  const [submitTarget, setSubmitTarget] = useState<Deliverable | null>(null);
  const [submitDraftUrl, setSubmitDraftUrl] = useState('');

  // Revision Modal
  const [revTarget, setRevTarget] = useState<Deliverable | null>(null);
  const [revFeedback, setRevFeedback] = useState('');
  const [revRefUrl, setRevRefUrl] = useState('');

  useEffect(() => {
    if (openCreateInitially) {
      setShowCreate(true);
      onResetCreateFlag?.();
    }
  }, [openCreateInitially, onResetCreateFlag]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/api/deliverables', {
      method: 'POST',
      body: JSON.stringify({ dealId, title, deliverableType, platform, dueDate, contentUrl }),
    });
    setShowCreate(false);
    setTitle('');
    setContentUrl('');
    setToast('Deliverable scheduled and linked to campaign.');
    await onRefresh();
  }

  async function handleSubmitUrl(e: FormEvent) {
    e.preventDefault();
    if (!submitTarget) return;
    await apiRequest(`/api/deliverables/${submitTarget.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ contentUrl: submitDraftUrl, submissionStatus: 'submitted' }),
    });
    setSubmitTarget(null);
    setSubmitDraftUrl('');
    setToast('Deliverable marked as submitted for brand review.');
    await onRefresh();
  }

  async function handleApprove(dl: Deliverable) {
    await apiRequest(`/api/deliverables/${dl.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ submissionStatus: 'approved', approvalStatus: 'approved' }),
    });
    setToast(`Approved deliverable: ${dl.title}`);
    await onRefresh();
  }

  async function handleAddRevision(e: FormEvent) {
    e.preventDefault();
    if (!revTarget) return;
    await apiRequest('/api/revisions', {
      method: 'POST',
      body: JSON.stringify({
        deliverableId: revTarget.id,
        feedback: revFeedback,
        referenceUrl: revRefUrl,
      }),
    });
    setRevTarget(null);
    setRevFeedback('');
    setRevRefUrl('');
    setToast('Revision feedback logged.');
    await onRefresh();
  }

  async function handleRevisionStatus(revId: string, status: 'completed' | 'approved') {
    await apiRequest(`/api/revisions/${revId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    setToast(`Revision marked ${status}.`);
    await onRefresh();
  }

  const dealMap = new Map(deals.map((d) => [d.id, d]));
  const platforms = Array.from(new Set(deliverables.map((d) => d.platform).filter(Boolean)));

  const filtered = deliverables
    .filter((dl) => {
      if (statusFilter !== 'ALL' && dl.submissionStatus !== statusFilter) return false;
      if (platformFilter !== 'ALL' && dl.platform !== platformFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const dealTitle = dealMap.get(dl.dealId)?.title.toLowerCase() || '';
        return dl.title.toLowerCase().includes(q) || dealTitle.includes(q);
      }
      return true;
    })
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));

  const plannedCount = deliverables.filter((d) => d.submissionStatus === 'planned' || d.submissionStatus === 'in_progress').length;
  const submittedCount = deliverables.filter((d) => d.submissionStatus === 'submitted').length;
  const revisionCount = deliverables.filter((d) => d.submissionStatus === 'revision_requested').length;
  const approvedCount = deliverables.filter((d) => d.approvalStatus === 'approved').length;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={['Pipeline', 'Deliverables']}
        title="Deliverables & Revisions"
        description="Track campaign due dates, draft review URLs, brand revision rounds, and final approvals."
        actions={
          <>
            <SegmentedTabs
              layoutId="deliverables-view"
              value={view}
              onChange={setView}
              tabs={[
                { id: 'list', label: 'List', icon: <List className="h-3.5 w-3.5" /> },
                { id: 'calendar', label: 'Schedule', icon: <Calendar className="h-3.5 w-3.5" /> },
              ]}
            />
            <button
              type="button"
              disabled={deals.length === 0}
              onClick={() => {
                setDealId(deals[0]?.id || '');
                setShowCreate(true);
              }}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#06382D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#042D24] disabled:opacity-50 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Deliverable</span>
            </button>
          </>
        }
      />

      {toast && <ToastBanner message={toast} onDismiss={() => setToast('')} />}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricCard
          variant="emerald"
          label="Total Deliverables"
          value={<AnimatedNumber value={deliverables.length} />}
          subtext={`${submittedCount} awaiting brand approval`}
          icon={<Layers className="h-4 w-4" />}
        />
        <MetricCard
          label="Planned / In Production"
          value={<AnimatedNumber value={plannedCount} />}
          subtext="Scheduled for upcoming delivery"
          icon={<Clock className="h-4 w-4" />}
        />
        <MetricCard
          label="Revision Requested"
          value={<AnimatedNumber value={revisionCount} />}
          accentColor={revisionCount > 0 ? 'amber' : 'default'}
          subtext={`${revisions.filter((r) => r.status === 'open').length} open feedback items`}
          icon={<MessageSquareWarning className="h-4 w-4" />}
        />
        <MetricCard
          label="Approved Deliverables"
          value={<AnimatedNumber value={approvedCount} />}
          accentColor="green"
          subtext="Ready for invoice & payout"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
      </div>

      {/* Filters */}
      <PanelCard className="p-3.5">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#69756F]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search deliverables or deal titles..."
              className="w-full rounded-lg border border-[#E4EAE5] bg-[#FAFBF9] py-2 pl-8 pr-3 focus:border-[#06382D] focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter by submission status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-2"
          >
            <option value="ALL">All Statuses</option>
            <option value="planned">Planned</option>
            <option value="in_progress">In Progress</option>
            <option value="submitted">Submitted</option>
            <option value="revision_requested">Revision Requested</option>
            <option value="approved">Approved</option>
          </select>
          <select
            aria-label="Filter by platform"
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-2"
          >
            <option value="ALL">All Platforms</option>
            {platforms.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </PanelCard>

      {deliverables.length === 0 ? (
        <EmptyState
          icon={<Calendar className="h-5 w-5" />}
          title="No deliverables scheduled"
          description={
            deals.length === 0
              ? 'Create a brand deal first, then schedule campaign deliverables.'
              : 'Add your first campaign deliverable with a due date and draft link.'
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No deliverables match filters"
          description="Try clearing your search query or switching status filter."
        />
      ) : view === 'list' ? (
        <div className="space-y-3">
          {filtered.map((dl) => {
            const deal = dealMap.get(dl.dealId);
            const dlRevs = revisions.filter((r) => r.deliverableId === dl.id);
            const meta = STATUS_META[dl.submissionStatus] || STATUS_META.planned;
            return (
              <PanelCard key={dl.id} className="p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-[#06382D]">
                        {deal?.title || 'Deal'} · {dl.deliverableType} · {dl.platform}
                      </span>
                      <StatusChip label={meta.label} tone={meta.tone} />
                      {dl.approvalStatus === 'approved' && <StatusChip label="Brand Approved" tone="success" />}
                    </div>
                    <h3 className="mt-1 font-display text-base font-bold text-[#12241E]">{dl.title}</h3>
                    <p className="mt-1 text-xs text-[#69756F]">
                      Due:{' '}
                      <span className="font-mono-nums font-semibold text-[#12241E]">{dl.dueDate || 'Unscheduled'}</span>
                      {dlRevs.length > 0 && ` · ${dlRevs.length} revision round(s)`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {dl.contentUrl && (
                      <a
                        href={dl.contentUrl.startsWith('http') ? dl.contentUrl : '#'}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl border border-[#E4EAE5] px-3 py-1.5 font-medium text-[#06382D] hover:bg-[#FAFBF9]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" /> Draft URL
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSubmitTarget(dl);
                        setSubmitDraftUrl(dl.contentUrl || '');
                      }}
                      className="btn-tactile inline-flex items-center gap-1 rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] px-3 py-1.5 font-semibold text-[#12241E] hover:bg-white"
                    >
                      <Send className="h-3 w-3" /> {dl.submissionStatus === 'submitted' ? 'Update Draft' : 'Submit Draft'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRevTarget(dl)}
                      className="btn-tactile inline-flex items-center gap-1 rounded-xl border border-[#E6A83A]/50 px-3 py-1.5 font-semibold text-[#96620B] hover:bg-[#FAFBF9]"
                    >
                      <MessageSquareWarning className="h-3.5 w-3.5" /> Log Revision
                    </button>
                    {dl.approvalStatus !== 'approved' && (
                      <button
                        type="button"
                        onClick={() => handleApprove(dl)}
                        className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-[#06382D] px-3 py-1.5 font-semibold text-white hover:bg-[#042D24]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#A5E52D]" /> Approve
                      </button>
                    )}
                  </div>
                </div>

                {dlRevs.length > 0 && (
                  <div className="mt-4 space-y-2 border-t border-[#E4EAE5] pt-3 text-xs">
                    <p className="font-semibold text-[#12241E]">Revision Rounds</p>
                    {dlRevs.map((rev) => (
                      <div
                        key={rev.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusChip
                            label={rev.status}
                            tone={rev.status === 'approved' ? 'success' : rev.status === 'completed' ? 'emerald' : 'warning'}
                          />
                          <span>
                            <strong>Round {rev.roundNumber}:</strong> {rev.feedback}
                          </span>
                        </div>
                        {rev.status === 'open' && (
                          <div className="flex gap-3">
                            <button
                              type="button"
                              onClick={() => handleRevisionStatus(rev.id, 'completed')}
                              className="font-semibold text-[#06382D] hover:underline"
                            >
                              Mark Completed
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRevisionStatus(rev.id, 'approved')}
                              className="font-semibold text-[#36A86C] hover:underline"
                            >
                              Final Approval
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </PanelCard>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((dl) => {
            const meta = STATUS_META[dl.submissionStatus] || STATUS_META.planned;
            return (
              <PanelCard key={dl.id} className="p-4 text-xs flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-mono-nums font-bold text-[#06382D]">{dl.dueDate || 'Unscheduled Date'}</p>
                    <StatusChip label={meta.label} tone={meta.tone} />
                  </div>
                  <p className="mt-1.5 font-display text-sm font-bold text-[#12241E]">{dl.title}</p>
                  <p className="mt-1 text-[#69756F]">
                    {dealMap.get(dl.dealId)?.title || 'Deal'} · {dl.platform}
                  </p>
                </div>
                <div className="flex items-center justify-between border-t border-[#E4EAE5] pt-2.5">
                  <span className="text-[11px] text-[#69756F]">{dl.deliverableType}</span>
                  {dl.approvalStatus !== 'approved' && (
                    <button
                      type="button"
                      onClick={() => handleApprove(dl)}
                      className="font-semibold text-[#06382D] hover:underline"
                    >
                      Approve
                    </button>
                  )}
                </div>
              </PanelCard>
            );
          })}
        </div>
      )}

      {/* Add Deliverable Modal */}
      <AnimatedModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Add Deliverable"
        subtitle="Schedule a campaign deliverable and attach it to a deal timeline."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold">Associated Deal *</label>
            <select
              required
              value={dealId}
              onChange={(e) => {
                const nextId = e.target.value;
                setDealId(nextId);
                const found = dealMap.get(nextId);
                if (found?.platform) setPlatform(found.platform);
              }}
              className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2"
            >
              {deals.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-semibold">Deliverable Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. 60s Product Demo Reel"
              className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-semibold">Type</label>
              <select
                value={deliverableType}
                onChange={(e) => setDeliverableType(e.target.value as DeliverableType)}
                className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2"
              >
                {DELIVERABLE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">Due Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-semibold">Content / Draft URL (optional)</label>
            <input
              type="url"
              value={contentUrl}
              onChange={(e) => setContentUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg border border-[#E4EAE5] px-4 py-2 font-semibold"
            >
              Cancel
            </button>
            <button type="submit" className="btn-tactile rounded-lg bg-[#06382D] px-4 py-2 font-semibold text-white">
              Save Deliverable
            </button>
          </div>
        </form>
      </AnimatedModal>

      {/* Submit Draft Modal */}
      <AnimatedModal
        open={Boolean(submitTarget)}
        onClose={() => setSubmitTarget(null)}
        title="Submit Deliverable Draft"
        subtitle={submitTarget ? submitTarget.title : undefined}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSubmitUrl} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold">Draft / Unlisted Video / Cloud URL *</label>
            <input
              type="url"
              required
              value={submitDraftUrl}
              onChange={(e) => setSubmitDraftUrl(e.target.value)}
              placeholder="https://drive.google.com/... or https://youtu.be/..."
              className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSubmitTarget(null)}
              className="rounded-lg border border-[#E4EAE5] px-4 py-2 font-semibold"
            >
              Cancel
            </button>
            <button type="submit" className="btn-tactile rounded-lg bg-[#06382D] px-4 py-2 font-semibold text-white">
              Mark Submitted
            </button>
          </div>
        </form>
      </AnimatedModal>

      {/* Revision Modal */}
      <AnimatedModal
        open={Boolean(revTarget)}
        onClose={() => setRevTarget(null)}
        title="Record Brand Revision Feedback"
        subtitle={revTarget ? `For: ${revTarget.title}` : undefined}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAddRevision} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold">Brand Feedback *</label>
            <textarea
              rows={3}
              required
              value={revFeedback}
              onChange={(e) => setRevFeedback(e.target.value)}
              placeholder="e.g. Please brighten logo shot at 0:18 and add #Sponsored in line 1."
              className="w-full rounded-lg border border-[#E4EAE5] p-3"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold">Reference File / Timestamp URL</label>
            <input
              type="text"
              value={revRefUrl}
              onChange={(e) => setRevRefUrl(e.target.value)}
              className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRevTarget(null)}
              className="rounded-lg border border-[#E4EAE5] px-4 py-2 font-semibold"
            >
              Cancel
            </button>
            <button type="submit" className="btn-tactile rounded-lg bg-[#06382D] px-4 py-2 font-semibold text-white">
              Save Revision
            </button>
          </div>
        </form>
      </AnimatedModal>
    </div>
  );
}
