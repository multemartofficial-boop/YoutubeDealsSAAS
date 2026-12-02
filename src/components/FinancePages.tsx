import { useState, useEffect, type FormEvent } from 'react';
import {
  Plus,
  Download,
  CreditCard,
  CheckCircle2,
  FileSpreadsheet,
  AlertCircle,
  Loader2,
  Search,
  Receipt,
  Clock,
  AlertTriangle,
  Wallet,
  TrendingUp,
  Trash2,
  Tag,
  Layers,
  Sparkles,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import type {
  Brand,
  CurrencyCode,
  Deal,
  Expense,
  Invoice,
  InvoiceStatus,
  Language,
  Payment,
  PaymentTransaction,
  RateCard,
  Subscription,
  SubscriptionPlan,
  UserProfile,
  Workspace,
} from '../types';
import { apiRequest } from '../utils/api';
import {
  computeBusinessMetrics,
  computeDealProfitability,
  computeMonthlySeries,
  convertCurrency,
  formatMoney,
} from '../utils/finance';
import {
  downloadBusinessReportPdf,
  downloadCsv,
  downloadInvoicePdf,
  downloadRateCardPdf,
} from '../utils/pdf';
import {
  AnimatedModal,
  AnimatedNumber,
  EmptyState,
  MetricCard,
  PageHeader,
  PaginationBar,
  PanelCard,
  StatusChip,
  ToastBanner,
} from './ui/DesignSystem';

const INVOICE_TONE: Record<InvoiceStatus, 'neutral' | 'emerald' | 'warning' | 'danger' | 'success'> = {
  Draft: 'neutral',
  Sent: 'emerald',
  'Awaiting Payment': 'warning',
  Overdue: 'danger',
  Paid: 'success',
  Cancelled: 'neutral',
};

// ---------- INVOICES PAGE ----------
export function InvoicesPage({
  invoices,
  deals,
  brands,
  user,
  workspace,
  language,
  openCreateInitially,
  onResetCreateFlag,
  onRefresh,
}: {
  invoices: Invoice[];
  deals: Deal[];
  brands: Brand[];
  user: UserProfile;
  workspace: Workspace;
  language: Language;
  openCreateInitially?: boolean;
  onResetCreateFlag?: () => void;
  onRefresh: () => Promise<void>;
}) {
  const defaultCur = workspace.defaultCurrency || user.currencyPreference || 'BDT';
  const [showCreate, setShowCreate] = useState(Boolean(openCreateInitially));
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | InvoiceStatus>('ALL');
  const [page, setPage] = useState(1);
  const [toast, setToast] = useState('');

  const [dealId, setDealId] = useState('');
  const [brandName, setBrandName] = useState('');
  const [brandEmail, setBrandEmail] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(defaultCur);
  const [taxLabel, setTaxLabel] = useState('VAT / Tax (Optional)');
  const [taxRate, setTaxRate] = useState('0');
  const [dueDate, setDueDate] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('Net 15');
  const [itemDesc, setItemDesc] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [error, setError] = useState('');
  const [recordPayInv, setRecordPayInv] = useState<Invoice | null>(null);
  const [payMethod, setPayMethod] = useState('Bank Transfer');
  const [payRef, setPayRef] = useState('');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));

  useEffect(() => {
    if (openCreateInitially) {
      setShowCreate(true);
      onResetCreateFlag?.();
    }
  }, [openCreateInitially, onResetCreateFlag]);

  function handleSelectDeal(id: string) {
    setDealId(id);
    const deal = deals.find((d) => d.id === id);
    if (!deal) return;
    const brand = brands.find((b) => b.id === deal.brandId);
    setBrandName(brand?.name || deal.brandName || '');
    setBrandEmail(brand?.contacts[0]?.email || '');
    setCurrency(deal.currency);
    setPaymentTerms(deal.paymentTerms || 'Net 15');
    setItemDesc(`${deal.title} — ${deal.platform} Campaign`);
    setItemPrice(String(deal.compensation));
  }

  async function handleCreateInvoice(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const deal = deals.find((d) => d.id === dealId);
      await apiRequest('/api/invoices', {
        method: 'POST',
        body: JSON.stringify({
          dealId: dealId || null,
          brandId: deal?.brandId || null,
          creatorBusinessName: workspace.name || user.businessName,
          creatorEmail: user.email,
          brandName,
          brandEmail,
          currency,
          taxLabel,
          taxRate: Number(taxRate) || 0,
          dueDate,
          paymentTerms,
          status: 'Sent',
          items: [{ description: itemDesc, quantity: 1, unitPrice: Number(itemPrice) || 0 }],
        }),
      });
      setShowCreate(false);
      setToast('Invoice created and sent.');
      await onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleStatusChange(inv: Invoice, status: InvoiceStatus) {
    if (status === 'Paid') {
      setRecordPayInv(inv);
      setPayRef(`TX-${Date.now().toString().slice(-6)}`);
      return;
    }
    await apiRequest(`/api/invoices/${inv.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    setToast(`Invoice ${inv.invoiceNumber} marked ${status}.`);
    await onRefresh();
  }

  async function handleConfirmPayment(e: FormEvent) {
    e.preventDefault();
    if (!recordPayInv) return;
    await apiRequest('/api/payments', {
      method: 'POST',
      body: JSON.stringify({
        invoiceId: recordPayInv.id,
        dealId: recordPayInv.dealId,
        amount: recordPayInv.totalAmount,
        currency: recordPayInv.currency,
        paymentMethod: payMethod,
        transactionReference: payRef,
        receivedDate: payDate,
        notes: `Confirmed payment for ${recordPayInv.invoiceNumber}`,
      }),
    });
    setToast(`Payment confirmed for ${recordPayInv.invoiceNumber}.`);
    setRecordPayInv(null);
    await onRefresh();
  }

  const totalBilled = invoices
    .filter((i) => i.status !== 'Cancelled')
    .reduce((s, i) => s + convertCurrency(i.totalAmount, i.currency, defaultCur), 0);
  const paidCount = invoices.filter((i) => i.status === 'Paid').length;
  const awaitingTotal = invoices
    .filter((i) => i.status === 'Sent' || i.status === 'Awaiting Payment')
    .reduce((s, i) => s + convertCurrency(i.totalAmount, i.currency, defaultCur), 0);
  const overdueTotal = invoices
    .filter((i) => i.status === 'Overdue')
    .reduce((s, i) => s + convertCurrency(i.totalAmount, i.currency, defaultCur), 0);

  const filtered = invoices.filter((inv) => {
    if (statusFilter !== 'ALL' && inv.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.brandName.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const perPage = 8;
  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * perPage, currentPage * perPage);

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={['Finance', 'Invoices']}
        title="Invoices & Brand Billing"
        description="Auto-populate invoices from approved deals, configure tax fields, track settlement statuses, and export PDFs."
        actions={
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#06382D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#042D24] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" /> Create Invoice
          </button>
        }
      />

      {toast && <ToastBanner message={toast} onDismiss={() => setToast('')} />}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricCard
          variant="emerald"
          label={`Total Billed (${defaultCur})`}
          value={<AnimatedNumber value={totalBilled} formatter={(n) => formatMoney(n, defaultCur, language)} />}
          subtext={`${invoices.length} invoices generated`}
          icon={<Receipt className="h-4 w-4" />}
        />
        <MetricCard
          label="Paid Invoices"
          value={<AnimatedNumber value={paidCount} />}
          accentColor="green"
          subtext="Settled with verified payouts"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <MetricCard
          label="Awaiting Payment"
          value={<AnimatedNumber value={awaitingTotal} formatter={(n) => formatMoney(n, defaultCur, language)} />}
          accentColor={awaitingTotal > 0 ? 'amber' : 'default'}
          subtext="Sent & pending brand transfer"
          icon={<Clock className="h-4 w-4" />}
        />
        <MetricCard
          label="Overdue Balance"
          value={<AnimatedNumber value={overdueTotal} formatter={(n) => formatMoney(n, defaultCur, language)} />}
          accentColor={overdueTotal > 0 ? 'red' : 'default'}
          subtext="Requires follow-up"
          icon={<AlertTriangle className="h-4 w-4" />}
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
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search invoice # or brand name..."
              className="w-full rounded-lg border border-[#E4EAE5] bg-[#FAFBF9] py-2 pl-8 pr-3 focus:border-[#06382D] focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter invoices by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as any);
              setPage(1);
            }}
            className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-2"
          >
            <option value="ALL">All Statuses</option>
            <option value="Draft">Draft</option>
            <option value="Sent">Sent</option>
            <option value="Awaiting Payment">Awaiting Payment</option>
            <option value="Overdue">Overdue</option>
            <option value="Paid">Paid</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>
      </PanelCard>

      {invoices.length === 0 ? (
        <EmptyState
          icon={<Receipt className="h-5 w-5" />}
          title="No invoices created yet"
          description="Generate an invoice directly from an approved brand deal or create a custom invoice manually."
          action={
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#A5E52D] px-4 py-2 text-xs font-semibold text-[#042D24]"
            >
              <Plus className="h-3.5 w-3.5" /> Create First Invoice
            </button>
          }
        />
      ) : (
        <PanelCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E4EAE5] bg-[#FAFBF9] text-[#69756F]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Invoice #</th>
                  <th className="px-4 py-3 font-semibold">Brand</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Total</th>
                  <th className="px-4 py-3 font-semibold">Due Date</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4EAE5]">
                {paged.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#69756F]">
                      No invoices match your search or status filter.
                    </td>
                  </tr>
                ) : (
                  paged.map((inv) => (
                    <tr key={inv.id} className="hover:bg-[#FAFBF9]/80">
                      <td className="px-4 py-3 font-mono-nums font-bold text-[#12241E]">{inv.invoiceNumber}</td>
                      <td className="px-4 py-3 font-medium text-[#12241E]">{inv.brandName}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusChip label={inv.status} tone={INVOICE_TONE[inv.status]} />
                          {inv.status !== 'Paid' && (
                            <select
                              aria-label={`Invoice status ${inv.invoiceNumber}`}
                              value={inv.status}
                              onChange={(e) => handleStatusChange(inv, e.target.value as InvoiceStatus)}
                              className="rounded-lg border border-[#E4EAE5] bg-white px-2 py-1 text-[11px]"
                            >
                              <option value="Draft">Draft</option>
                              <option value="Sent">Sent</option>
                              <option value="Awaiting Payment">Awaiting Payment</option>
                              <option value="Overdue">Overdue</option>
                              <option value="Paid">Mark Paid (Confirm)</option>
                              <option value="Cancelled">Cancelled</option>
                            </select>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-nums font-semibold">
                        {formatMoney(inv.totalAmount, inv.currency, language)}
                      </td>
                      <td className="px-4 py-3 font-mono-nums text-[#69756F]">{inv.dueDate || '—'}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => downloadInvoicePdf(inv)}
                          className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-[#E4EAE5] px-2.5 py-1 font-semibold text-[#06382D] hover:bg-[#FAFBF9]"
                        >
                          <Download className="h-3.5 w-3.5" /> PDF
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={currentPage}
            totalPages={totalPages}
            totalItems={filtered.length}
            onPageChange={setPage}
          />
        </PanelCard>
      )}

      {/* Create Invoice Modal */}
      <AnimatedModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Generate Invoice"
        subtitle="Pre-fill billing terms from a deal or enter custom line items."
        maxWidth="max-w-lg"
      >
        {error && <p className="mb-3 rounded-lg bg-[#DC5C5C]/10 p-2.5 text-xs text-[#DC5C5C]">{error}</p>}
        <form onSubmit={handleCreateInvoice} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold">Populate from Deal (Recommended)</label>
            <select value={dealId} onChange={(e) => handleSelectDeal(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2">
              <option value="">-- Manual Invoice --</option>
              {deals.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} ({formatMoney(d.compensation, d.currency)})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold">Brand Name *</label>
              <input type="text" required value={brandName} onChange={(e) => setBrandName(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Brand Billing Email</label>
              <input type="email" value={brandEmail} onChange={(e) => setBrandEmail(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-semibold">Line Item Description *</label>
            <input type="text" required value={itemDesc} onChange={(e) => setItemDesc(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block font-semibold">Amount *</label>
              <input type="number" required value={itemPrice} onChange={(e) => setItemPrice(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2 font-mono-nums" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Currency</label>
              <select value={currency} onChange={(e) => setCurrency(e.target.value as CurrencyCode)} className="w-full rounded-lg border border-[#E4EAE5] bg-white px-2.5 py-2">
                <option value="BDT">BDT</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">Tax % (Optional)</label>
              <input type="number" min="0" max="100" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2 font-mono-nums" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-semibold">Tax Label</label>
              <input type="text" value={taxLabel} onChange={(e) => setTaxLabel(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Due Date</label>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowCreate(false)} className="rounded-lg border border-[#E4EAE5] px-4 py-2 font-semibold">
              Cancel
            </button>
            <button type="submit" className="btn-tactile rounded-lg bg-[#06382D] px-4 py-2 font-semibold text-white">
              Create & Send
            </button>
          </div>
        </form>
      </AnimatedModal>

      {/* Confirm Payment Modal */}
      <AnimatedModal
        open={Boolean(recordPayInv)}
        onClose={() => setRecordPayInv(null)}
        title="Record Confirmed Payment"
        subtitle={
          recordPayInv
            ? `Invoice ${recordPayInv.invoiceNumber} — ${formatMoney(recordPayInv.totalAmount, recordPayInv.currency, language)}`
            : undefined
        }
        maxWidth="max-w-md"
      >
        <form onSubmit={handleConfirmPayment} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold">Payment Method</label>
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2">
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="bKash / Nagad">bKash / Nagad</option>
              <option value="Wise / Payoneer">Wise / Payoneer</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block font-semibold">Transaction Reference *</label>
            <input type="text" required value={payRef} onChange={(e) => setPayRef(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2 font-mono-nums" />
          </div>
          <div>
            <label className="mb-1 block font-semibold">Received Date</label>
            <input type="date" required value={payDate} onChange={(e) => setPayDate(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setRecordPayInv(null)} className="rounded-lg border border-[#E4EAE5] px-4 py-2 font-semibold">
              Cancel
            </button>
            <button type="submit" className="btn-tactile rounded-lg bg-[#06382D] px-4 py-2 font-semibold text-white">
              Confirm Payment
            </button>
          </div>
        </form>
      </AnimatedModal>
    </div>
  );
}

// ---------- PAYMENTS & UDDOKTAPAY SUBSCRIPTIONS ----------
export function PaymentsPage({
  payments,
  invoices,
  plans,
  subscription,
  transactions,
  uddoktaPayConfigured,
  uddoktaPayMode,
  language,
  onRefresh,
}: {
  payments: Payment[];
  invoices: Invoice[];
  plans: SubscriptionPlan[];
  subscription: Subscription | null;
  transactions: PaymentTransaction[];
  uddoktaPayConfigured: boolean;
  uddoktaPayMode: string;
  language: Language;
  onRefresh: () => Promise<void>;
}) {
  const [checkoutPending, setCheckoutPending] = useState<{
    referenceId: string;
    amount: number;
    paymentUrl: string;
  } | null>(null);
  const [billingMsg, setBillingMsg] = useState('');
  const [billingErr, setBillingErr] = useState('');
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null);

  const totalConfirmedBdt = payments.reduce((s, p) => s + convertCurrency(p.amount, p.currency, 'BDT'), 0);
  const paidInvoicesCount = invoices.filter((i) => i.status === 'Paid').length;

  async function handleStartPlanCheckout(plan: SubscriptionPlan) {
    setBillingErr('');
    setBillingMsg('');
    setBusyPlanId(plan.id);
    try {
      const res = await apiRequest<any>('/api/billing/checkout', {
        method: 'POST',
        body: JSON.stringify({ planId: plan.id }),
      });
      if (res.mode === 'free_activated') {
        setBillingMsg('Starter plan activated.');
        await onRefresh();
      } else if (res.mode === 'live_gateway' && res.paymentUrl) {
        setCheckoutPending({
          referenceId: res.referenceId,
          amount: res.amount,
          paymentUrl: res.paymentUrl,
        });
        setBillingMsg(`Checkout initiated (${res.referenceId}). Complete payment via UddoktaPay to activate.`);
      }
    } catch (err: any) {
      setBillingErr(err.message);
    } finally {
      setBusyPlanId(null);
    }
  }

  async function handleVerifyLiveCheckout() {
    if (!checkoutPending) return;
    setBillingErr('');
    try {
      const res = await apiRequest<{ ok: boolean; status: string }>('/api/billing/verify', {
        method: 'POST',
        body: JSON.stringify({ referenceId: checkoutPending.referenceId }),
      });
      setCheckoutPending(null);
      setBillingMsg(
        res.status === 'completed'
          ? 'Payment verified with UddoktaPay and subscription activated!'
          : `Gateway reported status: ${res.status}.`
      );
      await onRefresh();
    } catch (err: any) {
      setBillingErr(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={['Finance', 'Payments & Plans']}
        title="Payments & Subscription Billing"
        description="Verified creator brand payouts alongside your workspace UddoktaPay subscription and transaction logs."
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricCard
          variant="emerald"
          label="Verified Brand Payouts"
          value={<AnimatedNumber value={totalConfirmedBdt} formatter={(n) => formatMoney(n, 'BDT', language)} />}
          subtext={`${payments.length} verified ${payments.length === 1 ? 'transaction' : 'transactions'}`}
          icon={<Wallet className="h-4 w-4" />}
        />
        <MetricCard
          label="Paid Invoices"
          value={<AnimatedNumber value={paidInvoicesCount} />}
          accentColor="green"
          subtext="Matched to payout ledger"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <MetricCard
          label="Active Workspace Plan"
          value={subscription?.planName || 'Starter'}
          subtext={`Status: ${subscription?.status || 'trialing'}`}
          icon={<Layers className="h-4 w-4" />}
        />
        <MetricCard
          label="Gateway Configuration"
          value={uddoktaPayConfigured ? 'Live / Active' : 'Not Configured'}
          subtext={uddoktaPayConfigured ? `UddoktaPay (${uddoktaPayMode})` : 'UDDOKTAPAY_API_KEY required on server'}
          icon={<CreditCard className="h-4 w-4" />}
        />
      </div>

      {/* Brand Payout Ledger */}
      <PanelCard className="p-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-[#12241E]">Confirmed Brand Payouts</h3>
            <p className="mt-0.5 text-xs text-[#69756F]">
              Only verified transactions recorded here count toward Confirmed Income.
            </p>
          </div>
          <StatusChip label={`${payments.length} ${payments.length === 1 ? 'payout' : 'payouts'}`} tone="success" />
        </div>
        {payments.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#69756F]">No confirmed brand payments recorded yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E4EAE5] bg-[#FAFBF9] text-[#69756F]">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Date</th>
                  <th className="px-3 py-2.5 font-semibold">Method</th>
                  <th className="px-3 py-2.5 font-semibold">Reference</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4EAE5]">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-[#FAFBF9]">
                    <td className="px-3 py-2.5 font-mono-nums">{p.receivedDate}</td>
                    <td className="px-3 py-2.5 font-medium">{p.paymentMethod}</td>
                    <td className="px-3 py-2.5 font-mono-nums text-[#69756F]">{p.transactionReference}</td>
                    <td className="px-3 py-2.5 text-right font-mono-nums font-bold text-[#36A86C]">
                      {formatMoney(p.amount, p.currency, language)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </PanelCard>

      {/* Subscription & UddoktaPay Bangladesh Gateway */}
      <PanelCard className="p-6 space-y-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-[#12241E]">Subscription & UddoktaPay Billing</h3>
            <p className="text-xs text-[#69756F]">
              Current Plan: <strong>{subscription?.planName || 'Starter'}</strong> ({subscription?.status || 'trialing'}) · Gateway:{' '}
              <strong>{uddoktaPayConfigured ? `UddoktaPay (${uddoktaPayMode})` : 'Not Configured (UDDOKTAPAY_API_KEY required)'}</strong>
            </p>
          </div>
        </div>

        {billingErr && (
          <div className="flex items-center gap-2 rounded-xl border border-[#DC5C5C]/40 bg-[#DC5C5C]/10 p-3 text-xs text-[#9C2B2B]">
            <AlertCircle className="h-4 w-4 shrink-0" /> {billingErr}
          </div>
        )}
        {billingMsg && <ToastBanner message={billingMsg} onDismiss={() => setBillingMsg('')} />}

        {checkoutPending && (
          <div className="rounded-xl border border-[#06382D] bg-[#FAFBF9] p-4 text-xs space-y-3">
            <p className="font-semibold text-[#12241E]">
              Pending Checkout Reference: <span className="font-mono-nums">{checkoutPending.referenceId}</span> (৳{checkoutPending.amount} BDT)
            </p>
            <p className="text-[#69756F]">
              Complete payment on the hosted UddoktaPay page, then click Verify Payment Status to confirm server-side:
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href={checkoutPending.paymentUrl}
                target="_blank"
                rel="noreferrer"
                className="btn-tactile rounded-lg bg-[#A5E52D] px-3.5 py-2 font-semibold text-[#042D24]"
              >
                Open UddoktaPay Checkout
              </a>
              <button
                type="button"
                onClick={handleVerifyLiveCheckout}
                className="btn-tactile rounded-lg bg-[#06382D] px-3.5 py-2 font-semibold text-white"
              >
                Verify Payment Status
              </button>
              <button
                type="button"
                onClick={() => setCheckoutPending(null)}
                className="rounded-lg border border-[#E4EAE5] px-3.5 py-2 font-semibold text-[#69756F]"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {plans.map((plan) => {
            const isCurrent = subscription?.planId === plan.id && subscription?.status === 'active';
            return (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-2xl border p-5 text-xs ${
                  isCurrent ? 'border-[#06382D] bg-[#06382D] text-white' : 'border-[#E4EAE5] bg-[#FAFBF9]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className={`font-display text-base font-bold ${isCurrent ? 'text-white' : 'text-[#12241E]'}`}>
                      {plan.name}
                    </p>
                    {(isCurrent || plan.promoBadge) && (
                      <StatusChip
                        label={isCurrent ? 'Active' : plan.promoBadge}
                        tone={isCurrent ? 'success' : 'emerald'}
                      />
                    )}
                  </div>
                  <p className={`mt-2 font-mono-nums text-xl font-bold ${isCurrent ? 'text-[#A5E52D]' : 'text-[#06382D]'}`}>
                    {plan.priceBdt === 0 ? 'Free' : `৳${plan.priceBdt} BDT / ${plan.billingInterval}`}
                  </p>
                  <p className={`mt-1.5 ${isCurrent ? 'text-white/80' : 'text-[#69756F]'}`}>{plan.description}</p>
                  {plan.features && plan.features.length > 0 && (
                    <ul className={`mt-3 space-y-1.5 border-t pt-3 ${isCurrent ? 'border-white/15 text-white/85' : 'border-[#E4EAE5] text-[#12241E]'}`}>
                      {plan.features.slice(0, 4).map((feat) => (
                        <li key={feat} className="flex items-start gap-1.5">
                          <CheckCircle2 className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${isCurrent ? 'text-[#A5E52D]' : 'text-[#36A86C]'}`} />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <button
                  type="button"
                  disabled={isCurrent || busyPlanId === plan.id}
                  onClick={() => handleStartPlanCheckout(plan)}
                  className="btn-tactile mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#A5E52D] py-2 font-semibold text-[#042D24] disabled:opacity-50"
                >
                  {busyPlanId === plan.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CreditCard className="h-3.5 w-3.5" />}
                  <span>{isCurrent ? 'Current Active Plan' : plan.priceBdt === 0 ? 'Switch to Free' : 'Pay with UddoktaPay'}</span>
                </button>
              </div>
            );
          })}
        </div>

        {transactions.length > 0 && (
          <div className="border-t border-[#E4EAE5] pt-4">
            <h4 className="mb-2.5 text-xs font-bold text-[#12241E]">Subscription Transaction Logs</h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E4EAE5] bg-[#FAFBF9] text-[#69756F]">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Reference</th>
                    <th className="px-3 py-2 font-semibold">Method</th>
                    <th className="px-3 py-2 text-right font-semibold">Amount</th>
                    <th className="px-3 py-2 text-right font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4EAE5]">
                  {transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-3 py-2 font-mono-nums">{tx.referenceId}</td>
                      <td className="px-3 py-2 text-[#69756F]">{tx.paymentMethod || 'UddoktaPay'}</td>
                      <td className="px-3 py-2 text-right font-mono-nums font-semibold">
                        ৳{tx.amount} {tx.currency}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <StatusChip
                          label={tx.status}
                          tone={tx.status === 'completed' ? 'success' : tx.status === 'failed' ? 'danger' : 'warning'}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </PanelCard>
    </div>
  );
}

// ---------- ANALYTICS & EXPENSES PAGE ----------
export function AnalyticsPage({
  deals,
  brands,
  invoices,
  payments,
  expenses,
  defaultCurrency,
  language,
  openExpenseInitially,
  onResetExpenseFlag,
  onRefresh,
}: {
  deals: Deal[];
  brands: Brand[];
  invoices: Invoice[];
  payments: Payment[];
  expenses: Expense[];
  defaultCurrency: CurrencyCode;
  language: Language;
  openExpenseInitially?: boolean;
  onResetExpenseFlag?: () => void;
  onRefresh: () => Promise<void>;
}) {
  const [currency, setCurrency] = useState<CurrencyCode>(defaultCurrency);
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [platformFilter, setPlatformFilter] = useState('ALL');
  const [showExpenseModal, setShowExpenseModal] = useState(Boolean(openExpenseInitially));
  const [expDealId, setExpDealId] = useState('');
  const [expCategory, setExpCategory] = useState('Editing');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(new Date().toISOString().slice(0, 10));
  const [toast, setToast] = useState('');
  const [aiInsightsLoading, setAiInsightsLoading] = useState(false);
  const [aiInsightsErr, setAiInsightsErr] = useState('');
  const [aiInsights, setAiInsights] = useState<{
    summary: string;
    opportunities: string[];
    riskAlerts: string[];
    revenueAdvice: string[];
  } | null>(null);

  async function handleGenerateAiInsights() {
    setAiInsightsLoading(true);
    setAiInsightsErr('');
    try {
      const res = await apiRequest<{ insights: NonNullable<typeof aiInsights> }>('/api/ai/business-insights', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setAiInsights(res.insights);
    } catch (err: any) {
      setAiInsightsErr(err.message || 'Unable to generate AI business insights.');
    } finally {
      setAiInsightsLoading(false);
    }
  }

  useEffect(() => {
    if (openExpenseInitially) {
      setShowExpenseModal(true);
      onResetExpenseFlag?.();
    }
  }, [openExpenseInitially, onResetExpenseFlag]);

  const filteredDeals = deals.filter((d) => {
    if (brandFilter !== 'ALL' && d.brandId !== brandFilter) return false;
    if (platformFilter !== 'ALL' && d.platform !== platformFilter) return false;
    return true;
  });
  const filteredDealIds = new Set(filteredDeals.map((d) => d.id));
  const filteredInvoices = invoices.filter((i) => !i.dealId || filteredDealIds.has(i.dealId));
  const filteredPayments = payments.filter((p) => !p.dealId || filteredDealIds.has(p.dealId));

  const metrics = computeBusinessMetrics(filteredDeals, filteredInvoices, filteredPayments, expenses, currency);
  const monthlySeries = computeMonthlySeries(filteredDeals, filteredPayments, expenses, currency);
  const profitabilityRows = computeDealProfitability(filteredDeals, filteredPayments, expenses, currency);

  const expenseCategories = Array.from(
    expenses.reduce((acc, ex) => {
      const val = convertCurrency(ex.amount, ex.currency, currency);
      acc.set(ex.category, (acc.get(ex.category) || 0) + val);
      return acc;
    }, new Map<string, number>())
  ).sort((a, b) => b[1] - a[1]);

  const topPlatform = [...metrics.byPlatform].sort((a, b) => b.confirmed + b.expected - (a.confirmed + a.expected))[0];
  const avgDealValue =
    filteredDeals.length > 0
      ? filteredDeals.reduce((s, d) => s + convertCurrency(d.compensation, d.currency, currency), 0) / filteredDeals.length
      : 0;

  async function handleAddExpense(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/api/expenses', {
      method: 'POST',
      body: JSON.stringify({
        dealId: expDealId || null,
        category: expCategory,
        description: expDesc,
        amount: Number(expAmount),
        currency,
        expenseDate: expDate,
      }),
    });
    setShowExpenseModal(false);
    setExpDealId('');
    setExpDesc('');
    setExpAmount('');
    setToast('Expense logged and linked to financial analytics.');
    await onRefresh();
  }

  async function handleDeleteExpense(id: string) {
    await apiRequest(`/api/expenses/${id}`, { method: 'DELETE' });
    setToast('Expense entry removed.');
    await onRefresh();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={['Finance', 'Business Intelligence']}
        title="Creator Business Intelligence"
        description="Verified payouts, expected pipeline, deal profitability, expense breakdown, and non-guaranteed 90-day forecasts."
        actions={
          <>
            <button
              type="button"
              onClick={() => setShowExpenseModal(true)}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[#06382D] bg-white px-3.5 py-2 text-xs font-semibold text-[#06382D] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" /> Log Expense
            </button>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'kordia-deals-report.csv',
                  ['Title', 'Brand', 'Platform', 'Stage', 'Compensation', 'Currency', 'Deadline'],
                  filteredDeals.map((d) => [d.title, d.brandName || '', d.platform, d.stage, d.compensation, d.currency, d.deadline])
                )
              }
              className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[#E4EAE5] bg-white px-3.5 py-2 text-xs font-semibold text-[#12241E] whitespace-nowrap"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> CSV
            </button>
            <button
              type="button"
              onClick={() =>
                downloadBusinessReportPdf(
                  `Kordia Business Report (${currency})`,
                  [
                    { label: 'Confirmed Income', value: formatMoney(metrics.confirmedIncome, currency) },
                    { label: 'Expected Pipeline', value: formatMoney(metrics.expectedIncome, currency) },
                    { label: 'Outstanding Payments', value: formatMoney(metrics.outstandingPayments, currency) },
                    { label: 'Logged Expenses', value: formatMoney(metrics.totalExpenses, currency) },
                    { label: 'Estimated Profit', value: formatMoney(metrics.estimatedProfit, currency) },
                    { label: '90-Day Forecast (Estimate)', value: formatMoney(metrics.estimatedNext90DaysForecast, currency) },
                  ],
                  filteredDeals.map((d) => ({
                    col1: d.title,
                    col2: d.brandName || '',
                    col3: d.stage,
                    col4: `${d.compensation} ${d.currency}`,
                  }))
                )
              }
              className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#06382D] px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" /> Export PDF
            </button>
          </>
        }
      />

      {toast && <ToastBanner message={toast} onDismiss={() => setToast('')} />}

      {/* Filters */}
      <PanelCard className="p-3.5">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <select aria-label="Filter by brand" value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)} className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-1.5">
            <option value="ALL">All Brands</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <select aria-label="Filter by platform" value={platformFilter} onChange={(e) => setPlatformFilter(e.target.value)} className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-1.5">
            <option value="ALL">All Platforms</option>
            <option value="YouTube">YouTube</option>
            <option value="Instagram">Instagram</option>
            <option value="TikTok">TikTok</option>
            <option value="Facebook">Facebook</option>
          </select>
          <select aria-label="Display currency" value={currency} onChange={(e) => setCurrency(e.target.value as CurrencyCode)} className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-1.5">
            <option value="BDT">BDT (৳)</option>
            <option value="USD">USD ($)</option>
            <option value="EUR">EUR (€)</option>
            <option value="GBP">GBP (£)</option>
          </select>
        </div>
      </PanelCard>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard
          variant="emerald"
          label="Confirmed Income"
          value={<AnimatedNumber value={metrics.confirmedIncome} formatter={(n) => formatMoney(n, currency, language)} />}
          subtext="Verified payouts only"
          icon={<Wallet className="h-4 w-4" />}
        />
        <MetricCard
          label="Expected Pipeline"
          value={<AnimatedNumber value={metrics.expectedIncome} formatter={(n) => formatMoney(n, currency, language)} />}
          subtext="Confirmed to Approved deals"
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <MetricCard
          label="Outstanding Invoices"
          value={<AnimatedNumber value={metrics.outstandingPayments} formatter={(n) => formatMoney(n, currency, language)} />}
          accentColor={metrics.outstandingPayments > 0 ? 'amber' : 'default'}
          subtext="Awaiting brand settlement"
          icon={<Receipt className="h-4 w-4" />}
        />
        <MetricCard
          label="Logged Expenses"
          value={<AnimatedNumber value={metrics.totalExpenses} formatter={(n) => formatMoney(n, currency, language)} />}
          accentColor="red"
          subtext={`Est. Profit: ${formatMoney(metrics.estimatedProfit, currency, language)}`}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <MetricCard
          label="90d Forecast (Estimate)"
          value={<AnimatedNumber value={metrics.estimatedNext90DaysForecast} formatter={(n) => formatMoney(n, currency, language)} />}
          accentColor="green"
          subtext="Non-guaranteed estimate"
          icon={<Clock className="h-4 w-4" />}
        />
      </div>

      {/* Charts 2x2 Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <PanelCard className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#12241E]">Monthly Cashflow Trend ({currency})</h3>
            <span className="text-[11px] text-[#69756F]">Confirmed vs Expected vs Expenses</span>
          </div>
          <div className="h-60">
            {monthlySeries.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[#69756F]">
                Add deals, payouts, or expenses to visualize monthly cashflow.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4EAE5" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#69756F' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#69756F' }} />
                  <Tooltip />
                  <Bar dataKey="confirmed" name="Confirmed" fill="#06382D" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expected" name="Expected" fill="#A5E52D" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses" fill="#DC5C5C" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </PanelCard>

        <PanelCard className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#12241E]">Revenue by Platform ({currency})</h3>
            <span className="text-[11px] text-[#69756F]">Confirmed vs Pipeline</span>
          </div>
          <div className="h-60">
            {metrics.byPlatform.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[#69756F]">
                No platform campaign records match current filters.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.byPlatform}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4EAE5" vertical={false} />
                  <XAxis dataKey="platform" tick={{ fontSize: 11, fill: '#69756F' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#69756F' }} />
                  <Tooltip />
                  <Bar dataKey="confirmed" name="Confirmed" fill="#06382D" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expected" name="Expected" fill="#A5E52D" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </PanelCard>

        <PanelCard className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#12241E]">Top Brand Value ({currency})</h3>
            <span className="text-[11px] text-[#69756F]">Deal value per partner</span>
          </div>
          <div className="h-60">
            {metrics.byBrand.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[#69756F]">
                No brand deal totals recorded yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.byBrand.slice(0, 6)}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4EAE5" vertical={false} />
                  <XAxis dataKey="brandName" tick={{ fontSize: 11, fill: '#69756F' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#69756F' }} />
                  <Tooltip />
                  <Bar dataKey="total" name="Deal Value" fill="#36A86C" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </PanelCard>

        <PanelCard className="p-5 flex flex-col">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#12241E]">Expense Ledger & Categories</h3>
            <span className="text-[11px] text-[#69756F]">{expenses.length} entries</span>
          </div>
          {expenses.length === 0 ? (
            <div className="flex flex-1 items-center justify-center py-8 text-xs text-[#69756F]">
              No production or editing expenses recorded yet.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 text-xs">
                {expenseCategories.slice(0, 4).map(([cat, total]) => (
                  <div key={cat} className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] px-3 py-2">
                    <p className="text-[#69756F]">{cat}</p>
                    <p className="font-mono-nums font-bold text-[#12241E]">{formatMoney(total, currency, language)}</p>
                  </div>
                ))}
              </div>
              <div className="max-h-40 space-y-2 overflow-y-auto text-xs pr-1">
                {expenses.map((ex) => (
                  <div key={ex.id} className="flex items-center justify-between rounded-xl border border-[#E4EAE5] px-3 py-2">
                    <div>
                      <p className="font-semibold text-[#12241E]">{ex.description}</p>
                      <p className="text-[11px] text-[#69756F]">
                        {ex.category} · {ex.expenseDate}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-nums font-bold text-[#DC5C5C]">
                        -{formatMoney(ex.amount, ex.currency, language)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Delete expense ${ex.description}`}
                        onClick={() => handleDeleteExpense(ex.id)}
                        className="text-[#69756F] hover:text-[#DC5C5C]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </PanelCard>
      </div>

      {/* Derived Insights Strip */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-xs">
        <PanelCard className="p-4">
          <p className="text-[#69756F]">Leading Revenue Platform</p>
          <p className="mt-1 font-display text-base font-bold text-[#12241E]">
            {topPlatform ? topPlatform.platform : 'No platform data'}
          </p>
          <p className="mt-0.5 text-[#69756F]">
            {topPlatform
              ? `${formatMoney(topPlatform.confirmed + topPlatform.expected, currency, language)} combined pipeline`
              : 'Create deals to track channel performance'}
          </p>
        </PanelCard>
        <PanelCard className="p-4">
          <p className="text-[#69756F]">Average Campaign Compensation</p>
          <p className="mt-1 font-mono-nums text-base font-bold text-[#06382D]">
            {formatMoney(avgDealValue, currency, language)}
          </p>
          <p className="mt-0.5 text-[#69756F]">Across {filteredDeals.length} filtered deals</p>
        </PanelCard>
        <PanelCard className="p-4">
          <p className="text-[#69756F]">Estimated Net Margin</p>
          <p className="mt-1 font-mono-nums text-base font-bold text-[#36A86C]">
            {metrics.confirmedIncome > 0
              ? `${Math.round((metrics.estimatedProfit / metrics.confirmedIncome) * 100)}%`
              : '—'}
          </p>
          <p className="mt-0.5 text-[#69756F]">Calculated from confirmed payouts minus logged expenses</p>
        </PanelCard>
      </div>

      {/* FreeLLMAPI Business Insights Assistant */}
      <PanelCard className="p-5 text-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-display text-sm font-bold text-[#12241E]">
              <Sparkles className="h-4 w-4 text-[#06382D]" />
              <span>AI Revenue & Pipeline Insights</span>
            </h3>
            <p className="text-[#69756F]">
              Powered by FreeLLMAPI using your workspace deals, invoices, deliverables, and expense records.
            </p>
          </div>
          <button
            type="button"
            onClick={handleGenerateAiInsights}
            disabled={aiInsightsLoading}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#06382D] px-4 py-2 font-semibold text-white hover:bg-[#042D24] disabled:opacity-60"
          >
            {aiInsightsLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-[#A5E52D]" />}
            <span>{aiInsights ? 'Refresh Insights' : 'Analyze My Workspace'}</span>
          </button>
        </div>

        {aiInsightsErr && (
          <div className="rounded-xl border border-[#DC5C5C]/40 bg-[#DC5C5C]/10 p-3 text-[#9C2B2B]">
            {aiInsightsErr}
          </div>
        )}

        {aiInsights && (
          <div className="space-y-3 pt-1">
            <p className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3 text-[#12241E]">{aiInsights.summary}</p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="rounded-xl border border-[#E4EAE5] p-3 space-y-1.5">
                <p className="font-semibold text-[#06382D]">Growth Opportunities</p>
                {aiInsights.opportunities.map((item, i) => (
                  <p key={i} className="text-[#69756F]">• {item}</p>
                ))}
              </div>
              <div className="rounded-xl border border-[#E4EAE5] p-3 space-y-1.5">
                <p className="font-semibold text-[#B77B14]">Operational Alerts</p>
                {aiInsights.riskAlerts.map((item, i) => (
                  <p key={i} className="text-[#69756F]">• {item}</p>
                ))}
              </div>
              <div className="rounded-xl border border-[#E4EAE5] p-3 space-y-1.5">
                <p className="font-semibold text-[#12241E]">Revenue Actions</p>
                {aiInsights.revenueAdvice.map((item, i) => (
                  <p key={i} className="text-[#69756F]">• {item}</p>
                ))}
              </div>
            </div>
          </div>
        )}
      </PanelCard>

      {/* Deal Profitability Breakdown Table */}
      <PanelCard className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E4EAE5] px-5 py-4">
          <div>
            <h3 className="font-display text-sm font-bold text-[#12241E]">Deal Profitability Matrix</h3>
            <p className="text-xs text-[#69756F]">Agreed compensation compared against verified payouts and deal-linked expenses.</p>
          </div>
          <span className="text-xs text-[#69756F]">{profitabilityRows.length} active/completed deals</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E4EAE5] bg-[#FAFBF9] text-[#69756F]">
              <tr>
                <th className="px-4 py-3 font-semibold">Campaign</th>
                <th className="px-4 py-3 font-semibold">Brand · Platform</th>
                <th className="px-4 py-3 font-semibold">Stage</th>
                <th className="px-4 py-3 text-right font-semibold">Agreed</th>
                <th className="px-4 py-3 text-right font-semibold">Paid</th>
                <th className="px-4 py-3 text-right font-semibold">Expenses</th>
                <th className="px-4 py-3 text-right font-semibold">Net Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4EAE5]">
              {profitabilityRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#69756F]">
                    No non-cancelled deals to analyze.
                  </td>
                </tr>
              ) : (
                profitabilityRows.map((row) => (
                  <tr key={row.dealId} className="hover:bg-[#FAFBF9]">
                    <td className="px-4 py-3 font-semibold text-[#12241E]">{row.title}</td>
                    <td className="px-4 py-3 text-[#69756F]">
                      {row.brandName} · {row.platform}
                    </td>
                    <td className="px-4 py-3">
                      <StatusChip
                        label={row.stage}
                        tone={row.stage === 'Paid' ? 'success' : row.stage === 'Revision Requested' ? 'warning' : 'emerald'}
                      />
                    </td>
                    <td className="px-4 py-3 text-right font-mono-nums">{formatMoney(row.agreedValue, currency, language)}</td>
                    <td className="px-4 py-3 text-right font-mono-nums text-[#36A86C]">
                      {formatMoney(row.confirmedPaid, currency, language)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-nums text-[#DC5C5C]">
                      {formatMoney(row.linkedExpenses, currency, language)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-nums font-bold text-[#12241E]">
                      {formatMoney(row.netResult, currency, language)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </PanelCard>

      {/* Log Expense Modal */}
      <AnimatedModal
        open={showExpenseModal}
        onClose={() => setShowExpenseModal(false)}
        title="Record Business Expense"
        subtitle="Track production, editing, equipment, or travel costs—optionally linked to a specific deal."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAddExpense} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-semibold">Link to Deal (Optional)</label>
            <select value={expDealId} onChange={(e) => setExpDealId(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2">
              <option value="">-- General Business Expense --</option>
              {deals.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-semibold">Category</label>
            <select value={expCategory} onChange={(e) => setExpCategory(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] bg-white px-3 py-2">
              <option value="Production">Production Costs</option>
              <option value="Editing">Editing & Post-production</option>
              <option value="Equipment">Equipment</option>
              <option value="Travel">Travel</option>
              <option value="Outsourcing">Outsourcing</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block font-semibold">Description *</label>
            <input type="text" required value={expDesc} onChange={(e) => setExpDesc(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-semibold">Amount ({currency}) *</label>
              <input type="number" required value={expAmount} onChange={(e) => setExpAmount(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2 font-mono-nums" />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Date</label>
              <input type="date" required value={expDate} onChange={(e) => setExpDate(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowExpenseModal(false)} className="rounded-lg border border-[#E4EAE5] px-4 py-2 font-semibold">
              Cancel
            </button>
            <button type="submit" className="btn-tactile rounded-lg bg-[#06382D] px-4 py-2 font-semibold text-white">
              Save Expense
            </button>
          </div>
        </form>
      </AnimatedModal>
    </div>
  );
}

// ---------- RATE CARDS PAGE ----------
export function RateCardsPage({
  rateCards,
  businessName,
  defaultCurrency,
  language,
  onRefresh,
}: {
  rateCards: RateCard[];
  businessName: string;
  defaultCurrency: CurrencyCode;
  language: Language;
  onRefresh: () => Promise<void>;
}) {
  const [title, setTitle] = useState('');
  const [platform, setPlatform] = useState('YouTube');
  const [deliverableType, setDeliverableType] = useState('YouTube video');
  const [baseRate, setBaseRate] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(defaultCurrency);
  const [turnaroundDays, setTurnaroundDays] = useState('7');
  const [platformFilter, setPlatformFilter] = useState('ALL');
  const [toast, setToast] = useState('');

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/api/rate-cards', {
      method: 'POST',
      body: JSON.stringify({
        title,
        platform,
        deliverableType,
        baseRate: Number(baseRate),
        currency,
        turnaroundDays: Number(turnaroundDays) || 7,
      }),
    });
    setTitle('');
    setBaseRate('');
    setToast('Rate card package added.');
    await onRefresh();
  }

  async function handleDelete(id: string) {
    await apiRequest(`/api/rate-cards/${id}`, { method: 'DELETE' });
    setToast('Package removed from rate card.');
    await onRefresh();
  }

  const platformsCovered = Array.from(new Set(rateCards.map((r) => r.platform)));
  const avgRate =
    rateCards.length > 0
      ? rateCards.reduce((s, r) => s + convertCurrency(r.baseRate, r.currency, defaultCurrency), 0) / rateCards.length
      : 0;
  const visibleCards = rateCards.filter((r) => platformFilter === 'ALL' || r.platform === platformFilter);

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={['Finance', 'Rate Cards']}
        title="Rate Card Manager"
        description="Set transparent sponsorship package pricing and export a clean PDF rate sheet for brand negotiations."
        actions={
          <button
            type="button"
            disabled={rateCards.length === 0}
            onClick={() => downloadRateCardPdf(businessName, rateCards)}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-[#06382D] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" /> Export PDF Rate Card
          </button>
        }
      />

      {toast && <ToastBanner message={toast} onDismiss={() => setToast('')} />}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard
          variant="emerald"
          label="Packages Listed"
          value={<AnimatedNumber value={rateCards.length} />}
          subtext="Ready for brand proposals"
          icon={<Tag className="h-4 w-4" />}
        />
        <MetricCard
          label="Platforms Covered"
          value={<AnimatedNumber value={platformsCovered.length} />}
          subtext={platformsCovered.join(', ') || 'Add your first channel'}
          icon={<Layers className="h-4 w-4" />}
        />
        <MetricCard
          label={`Average Package Rate (${defaultCurrency})`}
          value={<AnimatedNumber value={avgRate} formatter={(n) => formatMoney(n, defaultCurrency, language)} />}
          subtext="Normalized to workspace currency"
          icon={<Wallet className="h-4 w-4" />}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[340px_1fr]">
        <PanelCard className="p-5 self-start">
          <form onSubmit={handleCreate} className="space-y-3 text-xs">
            <h3 className="font-display text-sm font-bold text-[#12241E]">Add Package Rate</h3>
            <div>
              <label className="mb-1 block font-semibold">Package Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Dedicated YouTube Integration"
                className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-semibold">Platform</label>
                <select value={platform} onChange={(e) => setPlatform(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] bg-white px-2.5 py-2">
                  <option value="YouTube">YouTube</option>
                  <option value="Instagram">Instagram</option>
                  <option value="TikTok">TikTok</option>
                  <option value="UGC">UGC</option>
                  <option value="Bundle">Bundle</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Deliverable</label>
                <select value={deliverableType} onChange={(e) => setDeliverableType(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] bg-white px-2.5 py-2">
                  <option value="YouTube video">YouTube video</option>
                  <option value="YouTube Short">YouTube Short</option>
                  <option value="Instagram Reel">Instagram Reel</option>
                  <option value="Instagram Story">Instagram Story</option>
                  <option value="TikTok video">TikTok video</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="mb-1 block font-semibold">Base Rate *</label>
                <input type="number" required value={baseRate} onChange={(e) => setBaseRate(e.target.value)} placeholder="Rate" className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2 font-mono-nums" />
              </div>
              <div>
                <label className="mb-1 block font-semibold">Currency</label>
                <select value={currency} onChange={(e) => setCurrency(e.target.value as CurrencyCode)} className="w-full rounded-lg border border-[#E4EAE5] bg-white px-2.5 py-2">
                  <option value="BDT">BDT</option>
                  <option value="USD">USD</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block font-semibold">Turnaround (Days)</label>
              <input type="number" min="1" value={turnaroundDays} onChange={(e) => setTurnaroundDays(e.target.value)} className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2 font-mono-nums" />
            </div>
            <button type="submit" className="btn-tactile w-full rounded-xl bg-[#A5E52D] py-2 font-semibold text-[#042D24]">
              Add to Rate Card
            </button>
          </form>
        </PanelCard>

        <div className="space-y-4">
          {platformsCovered.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4EAE5] bg-white px-4 py-2.5 text-xs">
              <span className="font-semibold text-[#12241E]">Filter by Channel</span>
              <select
                aria-label="Filter rate cards by platform"
                value={platformFilter}
                onChange={(e) => setPlatformFilter(e.target.value)}
                className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-1.5"
              >
                <option value="ALL">All Platforms ({rateCards.length})</option>
                {platformsCovered.map((pl) => (
                  <option key={pl} value={pl}>
                    {pl}
                  </option>
                ))}
              </select>
            </div>
          )}

          {visibleCards.length === 0 ? (
            <EmptyState
              icon={<Tag className="h-5 w-5" />}
              title="No rate card packages yet"
              description="Add your sponsorship packages on the left to build a shareable PDF rate sheet."
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {visibleCards.map((rc) => (
                <PanelCard key={rc.id} className="p-5 text-xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <StatusChip label={`${rc.platform} · ${rc.deliverableType}`} tone="emerald" />
                      <button
                        type="button"
                        aria-label={`Delete ${rc.title}`}
                        onClick={() => handleDelete(rc.id)}
                        className="text-[#69756F] hover:text-[#DC5C5C]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <h4 className="mt-2.5 font-display text-base font-bold text-[#12241E]">{rc.title}</h4>
                  </div>
                  <div className="mt-3 flex items-end justify-between border-t border-[#E4EAE5] pt-3">
                    <p className="font-mono-nums text-xl font-bold text-[#06382D]">
                      {formatMoney(rc.baseRate, rc.currency, language)}
                    </p>
                    <p className="text-[#69756F]">{rc.turnaroundDays}d turnaround</p>
                  </div>
                </PanelCard>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
