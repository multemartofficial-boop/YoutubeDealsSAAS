import { useState, type FormEvent } from 'react';
import {
  ShieldAlert,
  Sparkles,
  CheckCircle2,
  Plus,
  BookOpen,
  ShieldCheck,
  KeyRound,
  AlertTriangle,
  Globe,
} from 'lucide-react';
import type {
  Brand,
  BrandGuideline,
  ComplianceCheck,
  ComplianceRule,
  Deal,
  UsageRight,
} from '../types';
import { apiRequest } from '../utils/api';
import { computeComplianceReadiness } from '../utils/finance';
import {
  AnimatedNumber,
  EmptyState,
  MetricCard,
  PageHeader,
  PanelCard,
  SegmentedTabs,
  StatusChip,
  ToastBanner,
} from './ui/DesignSystem';

interface CompliancePageProps {
  deals: Deal[];
  brands: Brand[];
  complianceRules: ComplianceRule[];
  brandGuidelines: BrandGuideline[];
  complianceChecks: ComplianceCheck[];
  usageRights: UsageRight[];
  onRefresh: () => Promise<void>;
}

export function CompliancePage({
  deals,
  brands,
  complianceRules,
  brandGuidelines,
  complianceChecks,
  usageRights,
  onRefresh,
}: CompliancePageProps) {
  const [tab, setTab] = useState<'checker' | 'guidelines' | 'usage' | 'rules'>('checker');
  const [toast, setToast] = useState('');
  const [ruleRegionFilter, setRuleRegionFilter] = useState('ALL');
  const [decisionNoteMap, setDecisionNoteMap] = useState<Record<string, string>>({});

  // Checker State
  const [dealId, setDealId] = useState(deals[0]?.id || '');
  const [guidelineId, setGuidelineId] = useState('');
  const [contentType, setContentType] = useState('Video Script');
  const [platform, setPlatform] = useState('YouTube');
  const [region, setRegion] = useState('Bangladesh');
  const [submittedText, setSubmittedText] = useState('');
  const [aiClass, setAiClass] = useState<'ordinary_editing' | 'ai_assisted' | 'ai_generated' | 'synthetic_media'>('ordinary_editing');
  const [useAi, setUseAi] = useState(false);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState('');

  // Guideline Form
  const [gTitle, setGTitle] = useState('');
  const [gBrandId, setGBrandId] = useState('');
  const [gProhibited, setGProhibited] = useState('');
  const [gRequired, setGRequired] = useState('');

  // Usage Rights Form
  const [uTitle, setUTitle] = useState('');
  const [uDealId, setUDealId] = useState('');
  const [uEnd, setUEnd] = useState('');
  const [uPaidAds, setUPaidAds] = useState(false);

  const readiness = computeComplianceReadiness(complianceChecks);
  const openAttentionCount = readiness.needsReview + readiness.actionRecommended + readiness.potentialIssue;

  const today = new Date().toISOString().slice(0, 10);
  const plus30 = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const expiringUsage = usageRights.filter((u) => u.licenseEnd && u.licenseEnd >= today && u.licenseEnd <= plus30);
  const activeRules = complianceRules.filter((r) => r.isActive);
  const ruleRegions = Array.from(new Set(activeRules.map((r) => r.region)));

  async function handleRunCheck(e: FormEvent) {
    e.preventDefault();
    setRunning(true);
    setNotice('');
    try {
      const res = await apiRequest<{ aiNotice?: string }>('/api/compliance/run', {
        method: 'POST',
        body: JSON.stringify({
          dealId: dealId || null,
          guidelineId: guidelineId || null,
          contentType,
          platform,
          region,
          submittedText,
          aiDisclosureClassification: aiClass,
          runAi: useAi,
        }),
      });
      if (res.aiNotice) setNotice(res.aiNotice);
      setToast('Compliance disclosure & guideline screening completed.');
      await onRefresh();
    } catch (err: any) {
      setNotice(err.message);
    } finally {
      setRunning(false);
    }
  }

  async function handleMarkReviewed(checkId: string) {
    const note =
      decisionNoteMap[checkId]?.trim() || 'Creator reviewed findings and confirmed disclosure plan.';
    await apiRequest(`/api/compliance/${checkId}/decision`, {
      method: 'PATCH',
      body: JSON.stringify({
        reviewLabel: 'Reviewed',
        decisionNotes: note,
      }),
    });
    setToast('Check marked Reviewed and audit decision recorded.');
    await onRefresh();
  }

  async function handleCreateGuideline(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/api/brand-guidelines', {
      method: 'POST',
      body: JSON.stringify({
        brandId: gBrandId || null,
        title: gTitle,
        prohibitedWords: gProhibited.split(',').map((s) => s.trim()).filter(Boolean),
        requiredPhrases: gRequired.split(',').map((s) => s.trim()).filter(Boolean),
      }),
    });
    setGTitle('');
    setGProhibited('');
    setGRequired('');
    setToast('Brand guideline rulebook saved.');
    await onRefresh();
  }

  async function handleAddUsageRight(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/api/usage-rights', {
      method: 'POST',
      body: JSON.stringify({
        dealId: uDealId || null,
        contentTitle: uTitle,
        licenseStart: new Date().toISOString().slice(0, 10),
        licenseEnd: uEnd,
        paidAdRights: uPaidAds,
        organicRights: true,
      }),
    });
    setUTitle('');
    setUEnd('');
    setToast('Content usage rights license tracked.');
    await onRefresh();
  }

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={['Operations', 'Compliance']}
        title="Compliance Intelligence Center"
        description="Screen sponsorship disclosures, AI-content labeling, brand guidelines, and usage-rights expiry dates."
        actions={
          <SegmentedTabs
            layoutId="compliance-tabs"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'checker', label: 'Disclosure & AI Check', count: complianceChecks.length },
              { id: 'guidelines', label: 'Brand Guidelines', count: brandGuidelines.length },
              { id: 'usage', label: 'Usage Rights', count: usageRights.length },
              { id: 'rules', label: 'Regional Rules', count: activeRules.length },
            ]}
          />
        }
      />

      {toast && <ToastBanner message={toast} onDismiss={() => setToast('')} />}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricCard
          variant="emerald"
          label="Checklist Readiness"
          value={<AnimatedNumber value={readiness.reviewedPercent} formatter={(n) => `${Math.round(n)}%`} />}
          subtext={`${readiness.reviewed} of ${readiness.total} checks reviewed`}
          icon={<ShieldCheck className="h-4 w-4" />}
        />
        <MetricCard
          label="Checks Needing Attention"
          value={<AnimatedNumber value={openAttentionCount} />}
          accentColor={openAttentionCount > 0 ? 'amber' : 'default'}
          subtext={`${readiness.potentialIssue} potential issues · ${readiness.actionRecommended} action items`}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <MetricCard
          label="Usage Licenses Tracked"
          value={<AnimatedNumber value={usageRights.length} />}
          subtext={expiringUsage.length > 0 ? `${expiringUsage.length} expiring within 30 days` : 'No upcoming expiries'}
          icon={<KeyRound className="h-4 w-4" />}
        />
        <MetricCard
          label="Active Regional Policies"
          value={<AnimatedNumber value={activeRules.length} />}
          subtext={`Across ${ruleRegions.length || 1} jurisdictions`}
          icon={<Globe className="h-4 w-4" />}
        />
      </div>

      {/* Mandatory Visible Legal Disclaimer */}
      <div className="flex items-start gap-3 rounded-xl border border-[#E6A83A]/40 bg-[#E6A83A]/10 p-3.5 text-xs text-[#12241E]">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B77B14]" />
        <span>
          Compliance checks are informational tools and do not constitute legal advice or guarantee compliance with any law or platform policy.
        </span>
      </div>

      {tab === 'checker' && (
        <div className="space-y-6">
          {/* Distribution & Expiry Watchlist Row */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <PanelCard className="p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-sm font-bold text-[#12241E]">Check Outcome Distribution</h3>
                <span className="text-[11px] text-[#69756F]">Derived from {readiness.total} checks</span>
              </div>
              <div className="space-y-2.5 text-xs">
                {[
                  { label: 'Reviewed', count: readiness.reviewed, color: 'bg-[#36A86C]' },
                  { label: 'Action Recommended', count: readiness.actionRecommended, color: 'bg-[#E6A83A]' },
                  { label: 'Needs Review', count: readiness.needsReview, color: 'bg-[#4B83F2]' },
                  { label: 'Potential Issue', count: readiness.potentialIssue, color: 'bg-[#DC5C5C]' },
                ].map((row) => {
                  const pct = readiness.total > 0 ? Math.round((row.count / readiness.total) * 100) : 0;
                  return (
                    <div key={row.label} className="space-y-1">
                      <div className="flex justify-between">
                        <span className="font-medium text-[#12241E]">{row.label}</span>
                        <span className="font-mono-nums text-[#69756F]">
                          {row.count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#F4F6F3]">
                        <div className={`h-full rounded-full ${row.color}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </PanelCard>

            <PanelCard className="p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-sm font-bold text-[#12241E]">Usage Expiry & Regional Guidance</h3>
                <button
                  type="button"
                  onClick={() => setTab('usage')}
                  className="text-xs font-semibold text-[#06382D] hover:underline"
                >
                  Manage Licenses
                </button>
              </div>
              {expiringUsage.length > 0 ? (
                <div className="space-y-2 text-xs">
                  {expiringUsage.slice(0, 3).map((u) => (
                    <div key={u.id} className="flex items-center justify-between rounded-xl border border-[#E6A83A]/40 bg-[#E6A83A]/10 px-3 py-2">
                      <span className="font-semibold text-[#12241E]">{u.contentTitle}</span>
                      <span className="font-mono-nums font-semibold text-[#96620B]">Ends {u.licenseEnd}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-2 text-xs">
                  {activeRules.slice(0, 2).map((r) => (
                    <div key={r.id} className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3">
                      <p className="font-semibold text-[#06382D]">
                        {r.region} · {r.title}
                      </p>
                      <p className="mt-0.5 text-[#69756F] line-clamp-2">{r.requiredDisclosures}</p>
                    </div>
                  ))}
                </div>
              )}
            </PanelCard>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.15fr]">
            <PanelCard className="p-5 self-start">
              <form onSubmit={handleRunCheck} className="space-y-3.5 text-xs">
                <h3 className="font-display text-base font-bold text-[#12241E]">Run Content Compliance Check</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-semibold">Associated Deal</label>
                    <select value={dealId} onChange={(e) => setDealId(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2">
                      <option value="">-- General Check --</option>
                      {deals.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">Brand Guidelines</label>
                    <select value={guidelineId} onChange={(e) => setGuidelineId(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2">
                      <option value="">-- None Selected --</option>
                      {brandGuidelines.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">Platform</label>
                    <select value={platform} onChange={(e) => setPlatform(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2">
                      <option value="YouTube">YouTube</option>
                      <option value="Instagram">Instagram</option>
                      <option value="TikTok">TikTok</option>
                      <option value="Facebook">Facebook</option>
                      <option value="Podcast">Podcast</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">Target Country / Region</label>
                    <select value={region} onChange={(e) => setRegion(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2">
                      <option value="Bangladesh">Bangladesh</option>
                      <option value="United States">United States</option>
                      <option value="United Kingdom">United Kingdom</option>
                      <option value="European Union">European Union</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">Content Format</label>
                    <select value={contentType} onChange={(e) => setContentType(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2">
                      <option value="Video Script">Video Script</option>
                      <option value="Social Caption">Social Caption</option>
                      <option value="Image / Thumbnail Description">Image / Thumbnail</option>
                      <option value="Audio / Podcast Read">Audio / Podcast Read</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">AI Media Classification</label>
                    <select value={aiClass} onChange={(e) => setAiClass(e.target.value as any)} className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2">
                      <option value="ordinary_editing">Ordinary Editing (No AI Disclosure Needed)</option>
                      <option value="ai_assisted">AI-Assisted Scripting / Color</option>
                      <option value="ai_generated">AI-Generated Visual / Voice</option>
                      <option value="synthetic_media">Synthetic / Deepfake Likeness</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-semibold">Script, Caption, or Media Description *</label>
                  <textarea
                    rows={5}
                    required
                    value={submittedText}
                    onChange={(e) => setSubmittedText(e.target.value)}
                    placeholder="Paste your caption or script here to verify disclosures and prohibited terms..."
                    className="w-full rounded-lg border border-[#E4EAE5] p-3"
                  />
                </div>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} />
                  <span>Include AI Nuance Assessment (powered by FreeLLMAPI)</span>
                </label>

                {notice && <p className="text-[#B77B14]">{notice}</p>}

                <button
                  type="submit"
                  disabled={running}
                  className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[#06382D] px-5 py-2.5 font-semibold text-white hover:bg-[#042D24] disabled:opacity-60"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#A5E52D]" />
                  <span>{running ? 'Checking...' : 'Run Compliance Check'}</span>
                </button>
              </form>
            </PanelCard>

            {/* Review History */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[#12241E]">Compliance Review History</h3>
                <span className="text-xs text-[#69756F]">{complianceChecks.length} logged</span>
              </div>
              {complianceChecks.length === 0 ? (
                <EmptyState
                  icon={<ShieldCheck className="h-5 w-5" />}
                  title="No compliance checks run yet"
                  description="Submit a script or caption on the left to inspect disclosure and guideline checks."
                />
              ) : (
                complianceChecks.map((chk) => {
                  const tone =
                    chk.reviewLabel === 'Reviewed'
                      ? 'success'
                      : chk.reviewLabel === 'Potential Issue'
                        ? 'danger'
                        : 'warning';
                  return (
                    <PanelCard key={chk.id} className="p-4 text-xs space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#12241E]">
                          {chk.platform} · {chk.region} · {chk.contentType}
                        </span>
                        <StatusChip label={chk.reviewLabel} tone={tone} />
                      </div>
                      <p className="text-[#69756F] line-clamp-2">{chk.submittedText}</p>
                      {chk.findings.map((f, idx) => (
                        <div key={idx} className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-semibold text-[#12241E]">{f.category}</p>
                            <StatusChip
                              label={f.severity}
                              tone={f.severity === 'Potential Issue' ? 'danger' : 'warning'}
                            />
                          </div>
                          <p className="mt-1 text-[#69756F]">{f.message}</p>
                          <p className="mt-1 text-[#06382D]">Suggestion: {f.suggestion}</p>
                        </div>
                      ))}
                      {chk.decisionNotes && (
                        <p className="rounded-lg bg-[#36A86C]/10 px-2.5 py-1.5 text-[11px] text-[#06382D]">
                          <strong>Decision Note:</strong> {chk.decisionNotes}
                        </p>
                      )}
                      {chk.reviewLabel !== 'Reviewed' && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={decisionNoteMap[chk.id] || ''}
                            onChange={(e) => setDecisionNoteMap({ ...decisionNoteMap, [chk.id]: e.target.value })}
                            placeholder="Optional decision note..."
                            className="flex-1 min-w-[160px] rounded-lg border border-[#E4EAE5] px-2.5 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleMarkReviewed(chk.id)}
                            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#A5E52D] px-3 py-1.5 font-semibold text-[#042D24]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Mark Reviewed
                          </button>
                        </div>
                      )}
                    </PanelCard>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'guidelines' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <PanelCard className="p-5 self-start">
            <form onSubmit={handleCreateGuideline} className="space-y-3 text-xs">
              <h3 className="font-display text-base font-bold text-[#12241E]">Add Brand Guideline Rules</h3>
              <div>
                <label className="mb-1 block font-semibold">Guideline Title *</label>
                <input
                  type="text"
                  required
                  value={gTitle}
                  onChange={(e) => setGTitle(e.target.value)}
                  placeholder="e.g. Apex Gear Q4 Do's & Don'ts"
                  className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Brand</label>
                <select value={gBrandId} onChange={(e) => setGBrandId(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2">
                  <option value="">-- Optional --</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Prohibited Words (comma-separated)</label>
                <input
                  type="text"
                  value={gProhibited}
                  onChange={(e) => setGProhibited(e.target.value)}
                  placeholder="cheap, knockoff, competitor"
                  className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Required Phrases (comma-separated)</label>
                <input
                  type="text"
                  value={gRequired}
                  onChange={(e) => setGRequired(e.target.value)}
                  placeholder="Official Warranty, Link in bio"
                  className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2"
                />
              </div>
              <button type="submit" className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#06382D] px-4 py-2 font-semibold text-white">
                <Plus className="h-3.5 w-3.5" /> Save Guideline
              </button>
            </form>
          </PanelCard>

          <div className="space-y-3">
            {brandGuidelines.length === 0 ? (
              <EmptyState title="No brand guidelines yet" description="Create a brand do's and don'ts rulebook to check scripts automatically." />
            ) : (
              brandGuidelines.map((g) => (
                <PanelCard key={g.id} className="p-4 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <p className="font-display text-sm font-bold text-[#12241E]">{g.title}</p>
                    <StatusChip label={`${g.prohibitedWords.length + g.requiredPhrases.length} rules`} tone="emerald" />
                  </div>
                  <p className="text-[#69756F]">
                    <strong className="text-[#DC5C5C]">Prohibited:</strong> {g.prohibitedWords.join(', ') || 'None'}
                  </p>
                  <p className="text-[#69756F]">
                    <strong className="text-[#36A86C]">Required:</strong> {g.requiredPhrases.join(', ') || 'None'}
                  </p>
                </PanelCard>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'usage' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <PanelCard className="p-5 self-start">
            <form onSubmit={handleAddUsageRight} className="space-y-3 text-xs">
              <h3 className="font-display text-base font-bold text-[#12241E]">Track Content Usage License</h3>
              <div>
                <label className="mb-1 block font-semibold">Content Title *</label>
                <input type="text" required value={uTitle} onChange={(e) => setUTitle(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Deal</label>
                <select value={uDealId} onChange={(e) => setUDealId(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2">
                  <option value="">-- Optional --</option>
                  {deals.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">License End Date</label>
                <input type="date" value={uEnd} onChange={(e) => setUEnd(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={uPaidAds} onChange={(e) => setUPaidAds(e.target.checked)} />
                <span>Includes Paid Advertising / Whitelisting Rights</span>
              </label>
              <button type="submit" className="btn-tactile rounded-xl bg-[#06382D] px-4 py-2 font-semibold text-white">
                Save License
              </button>
            </form>
          </PanelCard>

          <div className="space-y-3">
            {usageRights.length === 0 ? (
              <EmptyState title="No usage licenses tracked" description="Log content usage expiration and whitelisting windows to avoid unauthorized ad usage." />
            ) : (
              usageRights.map((u) => {
                const isExpired = u.licenseEnd && u.licenseEnd < today;
                const isSoon = u.licenseEnd && u.licenseEnd >= today && u.licenseEnd <= plus30;
                return (
                  <PanelCard key={u.id} className="p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-[#12241E]">{u.contentTitle}</span>
                      <StatusChip
                        label={u.licenseEnd ? `Ends ${u.licenseEnd}` : 'Perpetual'}
                        tone={isExpired ? 'danger' : isSoon ? 'warning' : 'success'}
                      />
                    </div>
                    <p className="mt-1.5 text-[#69756F]">
                      {u.ownership} · {u.territory} · Paid Ads: <strong>{u.paidAdRights ? 'Permitted' : 'No'}</strong>
                    </p>
                  </PanelCard>
                );
              })
            )}
          </div>
        </div>
      )}

      {tab === 'rules' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-xl border border-[#E4EAE5] bg-white px-4 py-3 text-xs">
            <span className="font-semibold text-[#12241E]">Filter Policy Directory by Jurisdiction</span>
            <select
              aria-label="Filter regional compliance rules"
              value={ruleRegionFilter}
              onChange={(e) => setRuleRegionFilter(e.target.value)}
              className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-1.5"
            >
              <option value="ALL">All Regions ({activeRules.length})</option>
              {ruleRegions.map((reg) => (
                <option key={reg} value={reg}>
                  {reg}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {activeRules
              .filter((r) => ruleRegionFilter === 'ALL' || r.region === ruleRegionFilter)
              .map((r) => (
                <PanelCard key={r.id} className="p-5 text-xs space-y-2.5">
                  <div className="flex items-center justify-between">
                    <StatusChip label={`${r.region} · ${r.category}`} tone="emerald" />
                    <span className="font-mono-nums text-[#69756F]">v{r.version}</span>
                  </div>
                  <h4 className="flex items-center gap-1.5 font-display text-sm font-bold text-[#12241E]">
                    <BookOpen className="h-4 w-4 text-[#06382D]" /> {r.title}
                  </h4>
                  <p className="text-[#69756F]">{r.description}</p>
                  <p className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3 text-[#12241E]">
                    <strong>Checklist Guidance:</strong> {r.requiredDisclosures}
                  </p>
                </PanelCard>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
