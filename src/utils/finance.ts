import type {
  CurrencyCode,
  Deal,
  DealStage,
  Expense,
  Invoice,
  Payment,
  ComplianceFinding,
  BrandGuideline,
  Language,
} from '../types';

const EXCHANGE_TO_BDT: Record<CurrencyCode, number> = {
  BDT: 1,
  USD: 120,
  EUR: 130,
  GBP: 152,
};

export function convertCurrency(amount: number, from: CurrencyCode, to: CurrencyCode): number {
  if (from === to) return Number(amount.toFixed(2));
  const inBdt = amount * (EXCHANGE_TO_BDT[from] ?? 1);
  return Number((inBdt / (EXCHANGE_TO_BDT[to] ?? 1)).toFixed(2));
}

export function formatMoney(amount: number, currency: CurrencyCode = 'BDT', lang: Language = 'en'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const locale = lang === 'bn' ? 'bn-BD' : 'en-US';
  if (currency === 'BDT') {
    return `৳${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(Math.round(safe))}`;
  }
  const symbol = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '£';
  return `${symbol}${new Intl.NumberFormat(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(safe)}`;
}

export function computeInvoiceTotals(
  items: { quantity: number; unitPrice: number }[],
  taxRatePercent: number
): { subtotal: number; taxAmount: number; totalAmount: number } {
  const subtotal = items.reduce(
    (sum, item) => sum + Math.max(0, Number(item.quantity) || 0) * Math.max(0, Number(item.unitPrice) || 0),
    0
  );
  const clampedTax = Math.max(0, Math.min(100, Number(taxRatePercent) || 0));
  const taxAmount = Number(((subtotal * clampedTax) / 100).toFixed(2));
  const totalAmount = Number((subtotal + taxAmount).toFixed(2));
  return {
    subtotal: Number(subtotal.toFixed(2)),
    taxAmount,
    totalAmount,
  };
}

export function generateNextInvoiceNumber(existingNumbers: string[], year = 2026): string {
  const prefix = `KRD-${year}-`;
  let maxSeq = 100;
  for (const num of existingNumbers) {
    if (num.startsWith(prefix)) {
      const parsed = parseInt(num.slice(prefix.length), 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }
  return `${prefix}${maxSeq + 1}`;
}

export interface BusinessMetricsSummary {
  confirmedIncome: number;
  expectedIncome: number;
  outstandingPayments: number;
  totalExpenses: number;
  estimatedProfit: number;
  activeDealsCount: number;
  completedCampaignsCount: number;
  estimatedNext90DaysForecast: number;
  byPlatform: { platform: string; confirmed: number; expected: number }[];
  byBrand: { brandName: string; total: number }[];
}

const ACTIVE_PIPELINE_STAGES: DealStage[] = [
  'Lead',
  'Negotiation',
  'Confirmed',
  'In Production',
  'Submitted',
  'Revision Requested',
  'Approved',
  'Invoiced',
];

const EXPECTED_PIPELINE_STAGES: DealStage[] = [
  'Confirmed',
  'In Production',
  'Submitted',
  'Revision Requested',
  'Approved',
];

export function computeBusinessMetrics(
  deals: Deal[],
  invoices: Invoice[],
  payments: Payment[],
  expenses: Expense[],
  targetCurrency: CurrencyCode = 'BDT'
): BusinessMetricsSummary {
  const nonArchivedDeals = deals.filter((d) => !d.archived && d.stage !== 'Cancelled');

  // Confirmed income strictly comes from verified Payment records (never mixed with expected pipeline)
  const confirmedIncome = payments.reduce(
    (sum, p) => sum + convertCurrency(p.amount, p.currency, targetCurrency),
    0
  );

  // Expected income strictly comes from Confirmed..Approved deals that are not yet Paid/Invoiced
  const expectedIncome = nonArchivedDeals
    .filter((d) => EXPECTED_PIPELINE_STAGES.includes(d.stage))
    .reduce((sum, d) => sum + convertCurrency(d.compensation, d.currency, targetCurrency), 0);

  // Outstanding payments strictly come from Sent / Awaiting Payment / Overdue invoices
  const outstandingPayments = invoices
    .filter((inv) => inv.status === 'Sent' || inv.status === 'Awaiting Payment' || inv.status === 'Overdue')
    .reduce((sum, inv) => sum + convertCurrency(inv.totalAmount, inv.currency, targetCurrency), 0);

  const totalExpenses = expenses.reduce(
    (sum, e) => sum + convertCurrency(e.amount, e.currency, targetCurrency),
    0
  );

  const estimatedProfit = Number((confirmedIncome - totalExpenses).toFixed(2));
  const activeDealsCount = nonArchivedDeals.filter((d) => ACTIVE_PIPELINE_STAGES.includes(d.stage)).length;
  const completedCampaignsCount = nonArchivedDeals.filter((d) => d.stage === 'Paid').length;

  // Forecast estimate: weighted 70% of confirmed-stage expected + 100% of invoiced outstanding
  const estimatedNext90DaysForecast = Number((expectedIncome * 0.7 + outstandingPayments).toFixed(2));

  const platformMap = new Map<string, { confirmed: number; expected: number }>();
  for (const deal of nonArchivedDeals) {
    const entry = platformMap.get(deal.platform) ?? { confirmed: 0, expected: 0 };
    const val = convertCurrency(deal.compensation, deal.currency, targetCurrency);
    if (deal.stage === 'Paid') {
      entry.confirmed += val;
    } else if (deal.stage !== 'Lead' && deal.stage !== 'Negotiation') {
      entry.expected += val;
    }
    platformMap.set(deal.platform, entry);
  }

  const brandMap = new Map<string, number>();
  for (const deal of nonArchivedDeals) {
    const label = deal.brandName || 'Unassigned Brand';
    const val = convertCurrency(deal.compensation, deal.currency, targetCurrency);
    brandMap.set(label, (brandMap.get(label) ?? 0) + val);
  }

  return {
    confirmedIncome: Number(confirmedIncome.toFixed(2)),
    expectedIncome: Number(expectedIncome.toFixed(2)),
    outstandingPayments: Number(outstandingPayments.toFixed(2)),
    totalExpenses: Number(totalExpenses.toFixed(2)),
    estimatedProfit,
    activeDealsCount,
    completedCampaignsCount,
    estimatedNext90DaysForecast,
    byPlatform: Array.from(platformMap.entries()).map(([platform, vals]) => ({
      platform,
      confirmed: Number(vals.confirmed.toFixed(2)),
      expected: Number(vals.expected.toFixed(2)),
    })),
    byBrand: Array.from(brandMap.entries())
      .map(([brandName, total]) => ({ brandName, total: Number(total.toFixed(2)) }))
      .sort((a, b) => b.total - a.total),
  };
}

export function evaluateDeterministicCompliance(
  submittedText: string,
  platform: string,
  region: string,
  guideline?: BrandGuideline | null
): ComplianceFinding[] {
  const findings: ComplianceFinding[] = [];
  const lower = submittedText.toLowerCase();

  const hasDisclosure =
    /\b(#ad|#sponsored|paid partnership|sponsored by|gifted|affiliate|বিজ্ঞাপন|স্পন্সরড)\b/i.test(lower);

  if (!hasDisclosure) {
    findings.push({
      category: 'Sponsored Disclosure',
      severity: 'Action Recommended',
      message: `No explicit sponsorship disclosure phrase detected for ${platform} (${region}).`,
      suggestion:
        region === 'Bangladesh'
          ? 'Add a clear opening disclosure such as "Paid partnership with [Brand]" or "#Sponsored" in both English and Bengali where helpful.'
          : 'Place a clear, unmistakable disclosure ("#Ad", "Paid partnership with [Brand]", or platform native paid-partnership tag) above the fold.',
      ruleReference: `${region} Platform & Advertising Transparency Checklist`,
    });
  }

  if (guideline) {
    for (const banned of guideline.prohibitedWords) {
      if (banned.trim() && lower.includes(banned.toLowerCase())) {
        findings.push({
          category: 'Brand Guideline — Prohibited Term',
          severity: 'Potential Issue',
          message: `Content contains prohibited phrase "${banned}" restricted by "${guideline.title}".`,
          suggestion: `Remove or rephrase "${banned}" before submitting to the brand.`,
          ruleReference: guideline.title,
        });
      }
    }
    for (const required of guideline.requiredPhrases) {
      if (required.trim() && !lower.includes(required.toLowerCase())) {
        findings.push({
          category: 'Brand Guideline — Required Phrase',
          severity: 'Needs Review',
          message: `Required brand phrase "${required}" was not found in the submitted text.`,
          suggestion: `Include "${required}" verbatim as requested in "${guideline.title}".`,
          ruleReference: guideline.title,
        });
      }
    }
  }

  return findings;
}

export function isValidStageTransition(from: DealStage, to: DealStage): boolean {
  if (from === to) return true;
  if (to === 'Cancelled') return true;
  if (from === 'Cancelled' && to === 'Lead') return true;
  return true;
}

export function getCreatorStageLabel(dealsCount: number, paidCount: number): 'new' | 'active' | 'established' {
  if (dealsCount === 0) return 'new';
  if (paidCount >= 3 || dealsCount >= 5) return 'established';
  return 'active';
}

export interface MonthlyCashflowPoint {
  month: string;
  confirmed: number;
  expected: number;
  expenses: number;
}

export function computeMonthlySeries(
  deals: Deal[],
  payments: Payment[],
  expenses: Expense[],
  targetCurrency: CurrencyCode = 'BDT'
): MonthlyCashflowPoint[] {
  const monthMap = new Map<string, { confirmed: number; expected: number; expenses: number }>();

  const touchMonth = (rawDate: string) => {
    const key = rawDate && rawDate.length >= 7 ? rawDate.slice(0, 7) : 'Unscheduled';
    if (!monthMap.has(key)) {
      monthMap.set(key, { confirmed: 0, expected: 0, expenses: 0 });
    }
    return monthMap.get(key)!;
  };

  for (const p of payments) {
    const bucket = touchMonth(p.receivedDate || p.createdAt);
    bucket.confirmed += convertCurrency(p.amount, p.currency, targetCurrency);
  }

  for (const d of deals) {
    if (d.archived || d.stage === 'Cancelled' || d.stage === 'Paid') continue;
    if (EXPECTED_PIPELINE_STAGES.includes(d.stage) || d.stage === 'Invoiced') {
      const bucket = touchMonth(d.deadline || d.createdAt);
      bucket.expected += convertCurrency(d.compensation, d.currency, targetCurrency);
    }
  }

  for (const ex of expenses) {
    const bucket = touchMonth(ex.expenseDate || ex.createdAt);
    bucket.expenses += convertCurrency(ex.amount, ex.currency, targetCurrency);
  }

  return Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, vals]) => ({
      month,
      confirmed: Number(vals.confirmed.toFixed(2)),
      expected: Number(vals.expected.toFixed(2)),
      expenses: Number(vals.expenses.toFixed(2)),
    }));
}

export interface DealProfitabilityRow {
  dealId: string;
  title: string;
  brandName: string;
  platform: string;
  stage: DealStage;
  agreedValue: number;
  confirmedPaid: number;
  linkedExpenses: number;
  netResult: number;
}

export function computeDealProfitability(
  deals: Deal[],
  payments: Payment[],
  expenses: Expense[],
  targetCurrency: CurrencyCode = 'BDT'
): DealProfitabilityRow[] {
  return deals
    .filter((d) => !d.archived && d.stage !== 'Cancelled')
    .map((d) => {
      const agreedValue = convertCurrency(d.compensation, d.currency, targetCurrency);
      const confirmedPaid = payments
        .filter((p) => p.dealId === d.id)
        .reduce((s, p) => s + convertCurrency(p.amount, p.currency, targetCurrency), 0);
      const linkedExpenses = expenses
        .filter((e) => e.dealId === d.id)
        .reduce((s, e) => s + convertCurrency(e.amount, e.currency, targetCurrency), 0);
      const baseRevenue = confirmedPaid > 0 ? confirmedPaid : agreedValue;
      return {
        dealId: d.id,
        title: d.title,
        brandName: d.brandName || 'Direct Brand',
        platform: d.platform,
        stage: d.stage,
        agreedValue: Number(agreedValue.toFixed(2)),
        confirmedPaid: Number(confirmedPaid.toFixed(2)),
        linkedExpenses: Number(linkedExpenses.toFixed(2)),
        netResult: Number((baseRevenue - linkedExpenses).toFixed(2)),
      };
    })
    .sort((a, b) => b.agreedValue - a.agreedValue);
}

export interface ComplianceReadinessSummary {
  total: number;
  reviewed: number;
  needsReview: number;
  actionRecommended: number;
  potentialIssue: number;
  reviewedPercent: number;
}

export function computeComplianceReadiness(
  checks: { reviewLabel: string }[]
): ComplianceReadinessSummary {
  const total = checks.length;
  const reviewed = checks.filter((c) => c.reviewLabel === 'Reviewed').length;
  const needsReview = checks.filter((c) => c.reviewLabel === 'Needs Review').length;
  const actionRecommended = checks.filter((c) => c.reviewLabel === 'Action Recommended').length;
  const potentialIssue = checks.filter((c) => c.reviewLabel === 'Potential Issue').length;
  const reviewedPercent = total > 0 ? Math.round((reviewed / total) * 100) : 0;
  return {
    total,
    reviewed,
    needsReview,
    actionRecommended,
    potentialIssue,
    reviewedPercent,
  };
}

