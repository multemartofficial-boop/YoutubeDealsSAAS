import { useState, useEffect, type FormEvent } from 'react';
import {
  Plus,
  Trash2,
  UserPlus,
  Globe,
  MessageSquarePlus,
  Search,
  Building2,
  Briefcase,
  Wallet,
  Clock,
} from 'lucide-react';
import {
  AnimatedModal,
  AnimatedNumber,
  EmptyState,
  MetricCard,
  PageHeader,
  PanelCard,
  StatusChip,
} from './ui/DesignSystem';
import type { Brand, CurrencyCode, Deal, Invoice, Language, Payment } from '../types';
import { apiRequest } from '../utils/api';
import { convertCurrency, formatMoney } from '../utils/finance';

interface BrandsPageProps {
  brands: Brand[];
  deals: Deal[];
  invoices: Invoice[];
  payments: Payment[];
  language: Language;
  defaultCurrency: CurrencyCode;
  openCreateInitially?: boolean;
  onResetCreateFlag?: () => void;
  onRefresh: () => Promise<void>;
}

export function BrandsPage({
  brands,
  deals,
  invoices,
  payments,
  language,
  defaultCurrency,
  openCreateInitially,
  onResetCreateFlag,
  onRefresh,
}: BrandsPageProps) {
  const [showCreate, setShowCreate] = useState(Boolean(openCreateInitially));
  const [selectedBrandId, setSelectedBrandId] = useState<string | null>(brands[0]?.id || null);
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [website, setWebsite] = useState('');
  const [industry, setIndustry] = useState('');
  const [notes, setNotes] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactRole, setContactRole] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [error, setError] = useState('');

  // Add secondary contact
  const [newContactName, setNewContactName] = useState('');
  const [newContactEmail, setNewContactEmail] = useState('');
  const [newContactRole, setNewContactRole] = useState('');
  const [historyNote, setHistoryNote] = useState('');

  useEffect(() => {
    if (openCreateInitially) {
      setShowCreate(true);
      onResetCreateFlag?.();
    }
  }, [openCreateInitially, onResetCreateFlag]);

  async function handleCreateBrand(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest<{ id: string }>('/api/brands', {
        method: 'POST',
        body: JSON.stringify({
          name,
          website,
          industry,
          notes,
          contactName,
          contactRole,
          contactEmail,
          contactPhone,
        }),
      });
      setShowCreate(false);
      setName('');
      setWebsite('');
      setIndustry('');
      setNotes('');
      setContactName('');
      setContactRole('');
      setContactEmail('');
      setContactPhone('');
      setSelectedBrandId(res.id);
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleAddContact(e: FormEvent, brandId: string) {
    e.preventDefault();
    if (!newContactName.trim()) return;
    await apiRequest(`/api/brands/${brandId}/contacts`, {
      method: 'POST',
      body: JSON.stringify({ name: newContactName, role: newContactRole, email: newContactEmail }),
    });
    setNewContactName('');
    setNewContactEmail('');
    setNewContactRole('');
    await onRefresh();
  }

  async function handleAddHistory(e: FormEvent, brandId: string) {
    e.preventDefault();
    if (!historyNote.trim()) return;
    await apiRequest(`/api/brands/${brandId}/history`, {
      method: 'POST',
      body: JSON.stringify({ summary: historyNote }),
    });
    setHistoryNote('');
    await onRefresh();
  }

  async function handleDeleteBrand(brandId: string) {
    await apiRequest(`/api/brands/${brandId}`, { method: 'DELETE' });
    setSelectedBrandId(null);
    await onRefresh();
  }

  const filteredBrands = brands.filter((b) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return b.name.toLowerCase().includes(q) || (b.industry || '').toLowerCase().includes(q);
  });

  const activeBrand = filteredBrands.find((b) => b.id === selectedBrandId) || filteredBrands[0] || null;
  const brandDeals = activeBrand ? deals.filter((d) => d.brandId === activeBrand.id) : [];
  const brandInvoices = activeBrand ? invoices.filter((i) => i.brandId === activeBrand.id) : [];
  const brandDealIds = new Set(brandDeals.map((d) => d.id));
  const brandRevenue = payments
    .filter((p) => p.dealId && brandDealIds.has(p.dealId))
    .reduce((s, p) => s + convertCurrency(p.amount, p.currency, defaultCurrency), 0);
  const brandOutstanding = brandInvoices
    .filter((i) => i.status !== 'Paid' && i.status !== 'Cancelled')
    .reduce((s, i) => s + convertCurrency(i.totalAmount, i.currency, defaultCurrency), 0);

  const totalConfirmedAll = payments.reduce((s, p) => s + convertCurrency(p.amount, p.currency, defaultCurrency), 0);
  const repeatPartnersCount = brands.filter((b) => deals.filter((d) => d.brandId === b.id).length > 1).length;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={['Campaign Pipeline', 'Brands CRM']}
        title="Brand CRM & Contacts"
        description="Reusable brand profiles, multi-contact directories, communication logs, and lifetime sponsorship totals."
        actions={
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-lg bg-[#06382D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#042D24]"
          >
            <Plus className="h-3.5 w-3.5 text-[#A5E52D]" />
            <span>Add Brand</span>
          </button>
        }
      />

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          variant="emerald"
          label="Brand Partners"
          icon={<Building2 className="h-4 w-4" />}
          value={<AnimatedNumber value={brands.length} />}
          subtext={`${repeatPartnersCount} repeat sponsor(s)`}
        />
        <MetricCard
          label="Saved Contacts"
          icon={<UserPlus className="h-4 w-4" />}
          value={<AnimatedNumber value={brands.reduce((s, b) => s + b.contacts.length, 0)} />}
          subtext="Decision makers & billing emails"
        />
        <MetricCard
          label="Brand Campaigns"
          icon={<Briefcase className="h-4 w-4" />}
          value={<AnimatedNumber value={deals.filter((d) => !d.archived).length} />}
          subtext="Linked across CRM"
        />
        <MetricCard
          label="Lifetime Paid Revenue"
          icon={<Wallet className="h-4 w-4" />}
          accentColor="green"
          value={<AnimatedNumber value={totalConfirmedAll} formatter={(n) => formatMoney(n, defaultCurrency, language)} />}
          subtext="Verified payouts across all partners"
        />
      </div>

      {brands.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-5 w-5" />}
          title="No brands saved yet"
          description="Add your first brand partner so you can reuse contacts across deals and invoices."
          action={
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-lg bg-[#A5E52D] px-4 py-2 text-xs font-semibold text-[#042D24]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add First Brand</span>
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[300px_1fr]">
          {/* Brand Directory List */}
          <PanelCard className="p-3 space-y-2 self-start">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#69756F]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter brands..."
                className="w-full rounded-lg border border-[#E4EAE5] bg-[#FAFBF9] py-1.5 pl-8 pr-3 text-xs focus:border-[#06382D] focus:bg-white focus:outline-none"
              />
            </div>
            <div className="space-y-1 max-h-[60vh] overflow-y-auto">
              {filteredBrands.map((b) => {
                const count = deals.filter((d) => d.brandId === b.id).length;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedBrandId(b.id)}
                    className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs transition-colors ${
                      activeBrand?.id === b.id ? 'bg-[#A5E52D] text-[#042D24] font-semibold' : 'hover:bg-[#FAFBF9]'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <p className="font-semibold truncate">{b.name}</p>
                      <p className="text-[11px] opacity-75 truncate">{b.industry || 'Brand Partner'}</p>
                    </div>
                    <span className="font-mono-nums text-[11px] shrink-0">{count} deals</span>
                  </button>
                );
              })}
            </div>
          </PanelCard>

          {/* Active Brand Detail */}
          {activeBrand && (
            <div className="space-y-5">
              <PanelCard className="p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4EAE5] pb-4">
                  <div>
                    <h3 className="font-display text-xl font-bold text-[#12241E]">{activeBrand.name}</h3>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#69756F]">
                      <span>{activeBrand.industry || 'Industry not specified'}</span>
                      {activeBrand.website && (
                        <span className="inline-flex items-center gap-1 text-[#06382D]">
                          <Globe className="h-3 w-3" /> {activeBrand.website}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete brand ${activeBrand.name}`}
                    onClick={() => handleDeleteBrand(activeBrand.id)}
                    className="rounded-lg border border-[#E4EAE5] p-2 text-[#69756F] hover:text-[#DC5C5C]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
                  <div className="rounded-xl bg-[#FAFBF9] p-3.5 border border-[#E4EAE5]">
                    <p className="text-[#69756F]">Total Campaigns</p>
                    <p className="mt-1 font-mono-nums text-lg font-bold">{brandDeals.length}</p>
                  </div>
                  <div className="rounded-xl bg-[#FAFBF9] p-3.5 border border-[#E4EAE5]">
                    <p className="text-[#69756F]">Confirmed Revenue</p>
                    <p className="mt-1 font-mono-nums text-lg font-bold text-[#36A86C]">
                      {formatMoney(brandRevenue, defaultCurrency, language)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#FAFBF9] p-3.5 border border-[#E4EAE5]">
                    <p className="text-[#69756F]">Outstanding</p>
                    <p className="mt-1 font-mono-nums text-lg font-bold text-[#E6A83A]">
                      {formatMoney(brandOutstanding, defaultCurrency, language)}
                    </p>
                  </div>
                </div>

                {activeBrand.notes && <p className="mt-4 text-xs text-[#69756F]">{activeBrand.notes}</p>}
              </PanelCard>

              {/* Contacts & History */}
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <PanelCard className="p-5">
                  <h4 className="flex items-center gap-2 font-display text-sm font-bold text-[#12241E]">
                    <UserPlus className="h-4 w-4 text-[#06382D]" /> Contacts ({activeBrand.contacts.length})
                  </h4>
                  <div className="mt-3 space-y-2 text-xs">
                    {activeBrand.contacts.length === 0 ? (
                      <p className="text-[#69756F]">No contacts logged yet.</p>
                    ) : (
                      activeBrand.contacts.map((c) => (
                        <div key={c.id} className="rounded-lg border border-[#E4EAE5] bg-[#FAFBF9] p-3">
                          <p className="font-semibold text-[#12241E]">{c.name}</p>
                          <p className="text-[#69756F]">{c.role || 'Contact'} · {c.email || 'No email'}</p>
                        </div>
                      ))
                    )}
                  </div>
                  <form onSubmit={(e) => handleAddContact(e, activeBrand.id)} className="mt-3 space-y-2">
                    <input
                      type="text"
                      required
                      value={newContactName}
                      onChange={(e) => setNewContactName(e.target.value)}
                      placeholder="Contact name"
                      className="w-full rounded-lg border border-[#E4EAE5] px-3 py-1.5 text-xs"
                    />
                    <div className="flex gap-2">
                      <input
                        type="email"
                        value={newContactEmail}
                        onChange={(e) => setNewContactEmail(e.target.value)}
                        placeholder="Email"
                        className="flex-1 rounded-lg border border-[#E4EAE5] px-3 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        value={newContactRole}
                        onChange={(e) => setNewContactRole(e.target.value)}
                        placeholder="Role"
                        className="w-28 rounded-lg border border-[#E4EAE5] px-3 py-1.5 text-xs"
                      />
                    </div>
                    <button type="submit" className="btn-tactile rounded-lg bg-[#06382D] px-3 py-1.5 text-xs font-semibold text-white">
                      Add Contact
                    </button>
                  </form>
                </PanelCard>

                <PanelCard className="p-5">
                  <h4 className="flex items-center gap-2 font-display text-sm font-bold text-[#12241E]">
                    <MessageSquarePlus className="h-4 w-4 text-[#06382D]" /> Contact History
                  </h4>
                  <div className="mt-3 max-h-48 overflow-y-auto space-y-2 text-xs">
                    {activeBrand.contactHistory.map((h, i) => (
                      <div key={i} className="rounded-lg border border-[#E4EAE5] bg-[#FAFBF9] p-2.5">
                        <span className="font-mono-nums text-[11px] text-[#69756F]">{h.date}</span>
                        <p className="mt-0.5 text-[#12241E]">{h.summary}</p>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={(e) => handleAddHistory(e, activeBrand.id)} className="mt-3 flex gap-2">
                    <input
                      type="text"
                      required
                      value={historyNote}
                      onChange={(e) => setHistoryNote(e.target.value)}
                      placeholder="Log call, pitch, or email summary..."
                      className="flex-1 rounded-lg border border-[#E4EAE5] px-3 py-1.5 text-xs"
                    />
                    <button type="submit" className="btn-tactile rounded-lg bg-[#06382D] px-3 py-1.5 text-xs font-semibold text-white">
                      Log
                    </button>
                  </form>
                </PanelCard>
              </div>

              {/* Associated Deals List */}
              {brandDeals.length > 0 && (
                <PanelCard className="p-5">
                  <h4 className="flex items-center gap-2 font-display text-sm font-bold text-[#12241E] mb-3">
                    <Clock className="h-4 w-4 text-[#06382D]" /> Deal History with {activeBrand.name}
                  </h4>
                  <div className="divide-y divide-[#E4EAE5] text-xs">
                    {brandDeals.map((d) => (
                      <div key={d.id} className="flex items-center justify-between py-2.5">
                        <div>
                          <p className="font-semibold text-[#12241E]">{d.title}</p>
                          <p className="text-[#69756F]">{d.platform} · {d.deadline || 'No deadline'}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <StatusChip label={d.stage} tone={d.stage === 'Paid' ? 'success' : 'emerald'} />
                          <span className="font-mono-nums font-bold">{formatMoney(d.compensation, d.currency, language)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </PanelCard>
              )}
            </div>
          )}
        </div>
      )}

      <AnimatedModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Add Brand Partner"
        subtitle="Reuse contacts and billing details across deals and invoices."
      >
        {error && <p className="mb-3 text-xs text-[#DC5C5C]">{error}</p>}
        <form onSubmit={handleCreateBrand} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Brand Name *</label>
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Industry</label>
              <input type="text" value={industry} onChange={(e) => setIndustry(e.target.value)} placeholder="Tech / Fintech / Beauty" className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Website</label>
              <input type="text" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://..." className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Primary Contact Name</label>
              <input type="text" value={contactName} onChange={(e) => setContactName(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Contact Email</label>
              <input type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Notes</label>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowCreate(false)} className="rounded-lg border border-[#E4EAE5] px-4 py-2 font-semibold">Cancel</button>
            <button type="submit" className="btn-tactile rounded-lg bg-[#06382D] px-4 py-2 font-semibold text-white">Save Brand</button>
          </div>
        </form>
      </AnimatedModal>
    </div>
  );
}
