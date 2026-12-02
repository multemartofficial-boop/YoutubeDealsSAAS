import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertCurrency,
  computeInvoiceTotals,
  generateNextInvoiceNumber,
  computeBusinessMetrics,
  evaluateDeterministicCompliance,
  getCreatorStageLabel,
  computeMonthlySeries,
  computeDealProfitability,
  computeComplianceReadiness,
} from './finance';
import type { Deal, Invoice, Payment, Expense } from '../types';

test('convertCurrency converts USD to BDT and back accurately', () => {
  assert.equal(convertCurrency(100, 'USD', 'BDT'), 12000);
  assert.equal(convertCurrency(12000, 'BDT', 'USD'), 100);
  assert.equal(convertCurrency(500, 'BDT', 'BDT'), 500);
});

test('computeInvoiceTotals calculates subtotal, tax, and total without inventing hidden rates', () => {
  const result = computeInvoiceTotals(
    [
      { quantity: 1, unitPrice: 25000 },
      { quantity: 2, unitPrice: 5000 },
    ],
    15
  );
  assert.equal(result.subtotal, 35000);
  assert.equal(result.taxAmount, 5250);
  assert.equal(result.totalAmount, 40250);
});

test('generateNextInvoiceNumber increments sequence safely', () => {
  assert.equal(generateNextInvoiceNumber([], 2026), 'KRD-2026-101');
  assert.equal(generateNextInvoiceNumber(['KRD-2026-101', 'KRD-2026-104'], 2026), 'KRD-2026-105');
});

test('computeBusinessMetrics strictly separates confirmed income from expected income and outstanding payments', () => {
  const deals: Deal[] = [
    {
      id: 'd1',
      workspaceId: 'w1',
      brandId: 'b1',
      brandName: 'Brand A',
      title: 'Paid Deal',
      campaignName: 'Launch',
      platform: 'YouTube',
      stage: 'Paid',
      compensation: 50000,
      currency: 'BDT',
      deadline: '2026-12-10',
      paymentTerms: 'Net 15',
      exclusivityTerms: '',
      usageRightsSummary: '',
      disclosureRequirements: '',
      revisionLimit: 2,
      notes: '',
      source: 'manual',
      archived: false,
      createdAt: '2026-11-01',
      updatedAt: '2026-11-10',
    },
    {
      id: 'd2',
      workspaceId: 'w1',
      brandId: 'b1',
      brandName: 'Brand A',
      title: 'Active Production Deal',
      campaignName: 'Winter',
      platform: 'Instagram',
      stage: 'In Production',
      compensation: 30000,
      currency: 'BDT',
      deadline: '2026-12-20',
      paymentTerms: 'Net 15',
      exclusivityTerms: '',
      usageRightsSummary: '',
      disclosureRequirements: '',
      revisionLimit: 2,
      notes: '',
      source: 'manual',
      archived: false,
      createdAt: '2026-11-05',
      updatedAt: '2026-11-15',
    },
  ];
  const invoices: Invoice[] = [
    {
      id: 'inv1',
      workspaceId: 'w1',
      dealId: 'd2',
      brandId: 'b1',
      invoiceNumber: 'KRD-2026-101',
      creatorBusinessName: 'Creator',
      creatorEmail: 'c@example.com',
      brandName: 'Brand A',
      brandEmail: 'b@example.com',
      currency: 'BDT',
      subtotal: 20000,
      taxLabel: 'VAT',
      taxRate: 0,
      taxAmount: 0,
      totalAmount: 20000,
      dueDate: '2026-12-25',
      paymentTerms: 'Net 15',
      notes: '',
      status: 'Awaiting Payment',
      items: [],
      paidAt: null,
      createdAt: '2026-11-15',
    },
  ];
  const payments: Payment[] = [
    {
      id: 'p1',
      workspaceId: 'w1',
      invoiceId: null,
      dealId: 'd1',
      amount: 50000,
      currency: 'BDT',
      paymentMethod: 'Bank Transfer',
      transactionReference: 'TX-900',
      receivedDate: '2026-11-10',
      notes: '',
      createdAt: '2026-11-10',
    },
  ];
  const expenses: Expense[] = [
    {
      id: 'e1',
      workspaceId: 'w1',
      dealId: 'd1',
      category: 'Editing',
      description: 'Video editor',
      amount: 8000,
      currency: 'BDT',
      expenseDate: '2026-11-08',
      source: 'manual',
      createdAt: '2026-11-08',
    },
  ];

  const metrics = computeBusinessMetrics(deals, invoices, payments, expenses, 'BDT');
  assert.equal(metrics.confirmedIncome, 50000);
  assert.equal(metrics.expectedIncome, 30000);
  assert.equal(metrics.outstandingPayments, 20000);
  assert.equal(metrics.totalExpenses, 8000);
  assert.equal(metrics.estimatedProfit, 42000);
  assert.equal(metrics.activeDealsCount, 1);
  assert.equal(metrics.completedCampaignsCount, 1);

  const series = computeMonthlySeries(deals, payments, expenses, 'BDT');
  assert.equal(series.length, 2);
  assert.equal(series[0].month, '2026-11');
  assert.equal(series[0].confirmed, 50000);
  assert.equal(series[0].expenses, 8000);
  assert.equal(series[1].month, '2026-12');
  assert.equal(series[1].expected, 30000);

  const profitability = computeDealProfitability(deals, payments, expenses, 'BDT');
  assert.equal(profitability[0].dealId, 'd1');
  assert.equal(profitability[0].netResult, 42000);
});

test('evaluateDeterministicCompliance catches missing disclosures and prohibited terms', () => {
  const findings = evaluateDeterministicCompliance(
    'Check out this cheap phone today!',
    'YouTube',
    'Bangladesh',
    {
      id: 'g1',
      workspaceId: 'w1',
      brandId: 'b1',
      title: 'TechBrand Rules',
      rawText: '',
      prohibitedWords: ['cheap'],
      requiredPhrases: ['Official Warranty'],
      mandatoryDisclosures: ['#Ad'],
      visualRequirements: '',
      contentRestrictions: '',
      createdAt: '2026-11-01',
    }
  );
  assert.equal(findings.length, 3);
  assert.equal(findings[0].severity, 'Action Recommended');
  assert.equal(findings[1].severity, 'Potential Issue');
  assert.equal(findings[2].severity, 'Needs Review');
});

test('getCreatorStageLabel and computeComplianceReadiness calculate accurately', () => {
  assert.equal(getCreatorStageLabel(0, 0), 'new');
  assert.equal(getCreatorStageLabel(2, 0), 'active');
  assert.equal(getCreatorStageLabel(5, 3), 'established');

  const readiness = computeComplianceReadiness([
    { reviewLabel: 'Reviewed' },
    { reviewLabel: 'Action Recommended' },
    { reviewLabel: 'Potential Issue' },
    { reviewLabel: 'Reviewed' },
  ]);
  assert.equal(readiness.total, 4);
  assert.equal(readiness.reviewed, 2);
  assert.equal(readiness.reviewedPercent, 50);
});

