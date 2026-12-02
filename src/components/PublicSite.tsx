import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Menu,
  X,
  Briefcase,
  ShieldCheck,
  BarChart3,
  FileText,
  CalendarClock,
  Receipt,
  AlertTriangle,
  Globe,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import type { LegalDocument, SubscriptionPlan, SystemConfig, Language } from '../types';
import { formatMoney } from '../utils/finance';

interface PublicSiteProps {
  config: SystemConfig;
  plans: SubscriptionPlan[];
  legalDocs: LegalDocument[];
  language: Language;
  onToggleLanguage: () => void;
  onNavigateAuth: (mode: 'login' | 'register') => void;
  onOpenLegal: (slug: string) => void;
}

const SHOWCASE_TABS = [
  {
    id: 'pipeline',
    label: 'Deal Pipeline',
    title: 'Track Every Brand Deal From Pitch to Payout',
    description:
      'Move partnerships across Lead, Negotiation, Confirmed, Production, Approved, Invoiced, and Paid with zero missed handoffs.',
    previewRows: [
      { name: 'Sponsored Integration', brand: 'YouTube · Brand CRM Linked', stage: 'Paid', amount: 'Stage 08' },
      { name: 'Short-Form Campaign', brand: 'Instagram · Deliverables Active', stage: 'In Production', amount: 'Stage 04' },
      { name: 'Product Launch Brief', brand: 'AI Deal Inbox · Terms Parsed', stage: 'Negotiation', amount: 'Stage 02' },
    ],
  },
  {
    id: 'compliance',
    label: 'Compliance Center',
    title: 'Verify Disclosures, Guidelines & Usage Rights',
    description:
      'Check sponsored scripts and captions against Bangladesh, US FTC, UK ASA, and EU checklists before publishing.',
    previewRows: [
      { name: 'Paid Partnership Label', brand: 'YouTube · Regional Rules', stage: 'Action Recommended', amount: 'Script Check' },
      { name: 'Brand Prohibited Terms', brand: 'Guidelines Engine', stage: 'Reviewed', amount: 'Rule Engine' },
      { name: 'Paid Ad License Window', brand: 'Usage Rights Tracker', stage: 'Expiry Alert', amount: 'Monitored' },
    ],
  },
  {
    id: 'contracts',
    label: 'Contract Workspace',
    title: 'Review Obligations & Flag Uncertain Clauses',
    description:
      'Extract payment terms, exclusivity windows, and deliverable counts into an editable review checklist before approving.',
    previewRows: [
      { name: 'Usage Rights Scope', brand: 'Organic & Paid Licensing', stage: 'Reviewed', amount: 'Linked' },
      { name: 'Exclusivity Clause', brand: 'Category Lock Window', stage: 'Needs Review', amount: 'Flagged' },
      { name: 'Payment Terms', brand: 'Net 15 / Net 30 Schedule', stage: 'Approved', amount: 'Synced' },
    ],
  },
  {
    id: 'analytics',
    label: 'Revenue Analytics',
    title: 'Separate Confirmed Cash From Expected Pipeline',
    description:
      'Never confuse forecasted deals with money in the bank. Track confirmed payouts, pending invoices, expenses, and net profit.',
    previewRows: [
      { name: 'Confirmed Income', brand: 'Verified Payout Ledger', stage: 'Bank / MFS', amount: 'Settled' },
      { name: 'Awaiting Payment', brand: 'Issued Brand Invoices', stage: 'Net Terms', amount: 'Tracked' },
      { name: 'Net Creator Margin', brand: 'Payouts Minus Expenses', stage: 'Multi-Currency', amount: 'BDT · USD' },
    ],
  },
];

export function PublicSite({
  config,
  plans,
  legalDocs,
  language,
  onToggleLanguage,
  onNavigateAuth,
  onOpenLegal,
}: PublicSiteProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeShowcase, setActiveShowcase] = useState('pipeline');
  const [pricingCurrency, setPricingCurrency] = useState<'BDT' | 'USD'>('BDT');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const activeTab = SHOWCASE_TABS.find((t) => t.id === activeShowcase) || SHOWCASE_TABS[0];
  const faqs = config.faqs || [];
  const headlineParts = (config.heroHeadline || 'Your Creator Business. Under Control.').split('Under Control.');

  return (
    <div className="min-h-screen bg-white text-[#12241E]">
      {config.announcementBanner ? (
        <div className="bg-[#A5E52D] px-4 py-2 text-center text-xs font-semibold text-[#042D24]">
          {config.announcementBanner}
        </div>
      ) : null}

      {/* Top Sticky Bar — 3-Zone Contract */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#05271F]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          <a href="#top" className="shrink-0">
            <BrandMark brandName={config.brandName} variant="dark" />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-white/80">
            <a href="#pillars" className="hover:text-[#A5E52D] transition-colors whitespace-nowrap shrink-0">
              {language === 'bn' ? 'প্রোডাক্ট' : 'Product'}
            </a>
            <a href="#showcase" className="hover:text-[#A5E52D] transition-colors whitespace-nowrap shrink-0">
              {language === 'bn' ? 'ফিচারসমূহ' : 'Features'}
            </a>
            <a href="#workflow" className="hover:text-[#A5E52D] transition-colors whitespace-nowrap shrink-0">
              {language === 'bn' ? 'ওয়ার্কফ্লো' : 'Workflow'}
            </a>
            <a href="#pricing" className="hover:text-[#A5E52D] transition-colors whitespace-nowrap shrink-0">
              {language === 'bn' ? 'মূল্য তালিকা' : 'Pricing'}
            </a>
            <a href="#faq" className="hover:text-[#A5E52D] transition-colors whitespace-nowrap shrink-0">
              {language === 'bn' ? 'প্রশ্নোত্তর' : 'FAQ'}
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onToggleLanguage}
              className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-white/75 hover:bg-white/10 hover:text-white whitespace-nowrap shrink-0"
            >
              {language === 'bn' ? 'EN' : 'বাংলা'}
            </button>
            <button
              type="button"
              onClick={() => onNavigateAuth('login')}
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              {language === 'bn' ? 'লগইন' : 'Login'}
            </button>
            <button
              type="button"
              onClick={() => onNavigateAuth('register')}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-lg bg-[#A5E52D] px-4 py-2 text-sm font-semibold text-[#042D24] hover:bg-[#8FCB20] whitespace-nowrap shrink-0"
            >
              <span>{language === 'bn' ? 'শুরু করুন' : 'Get Started'}</span>
              <ArrowUpRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="rounded-lg p-2 text-white hover:bg-white/10 md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="overflow-hidden border-t border-white/10 bg-[#042D24] md:hidden"
            >
              <div className="px-4 py-4 space-y-3">
                <div className="flex flex-col gap-2 text-sm text-white/85">
                  <a href="#pillars" onClick={() => setMobileMenuOpen(false)} className="py-1.5">Product</a>
                  <a href="#showcase" onClick={() => setMobileMenuOpen(false)} className="py-1.5">Features</a>
                  <a href="#workflow" onClick={() => setMobileMenuOpen(false)} className="py-1.5">Workflow</a>
                  <a href="#pricing" onClick={() => setMobileMenuOpen(false)} className="py-1.5">Pricing</a>
                  <a href="#faq" onClick={() => setMobileMenuOpen(false)} className="py-1.5">FAQ</a>
                </div>
                <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => onNavigateAuth('login')}
                    className="flex-1 rounded-lg border border-white/20 py-2.5 text-sm font-medium text-white"
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateAuth('register')}
                    className="flex-1 rounded-lg bg-[#A5E52D] py-2.5 text-sm font-semibold text-[#042D24]"
                  >
                    Get Started
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Hero Section */}
      <section id="top" className="relative overflow-hidden bg-gradient-to-b from-[#05271F] via-[#06382D] to-[#042D24] pt-14 pb-0 text-white">
        <div className="hero-grid-bg pointer-events-none absolute inset-0 opacity-65" />
        <div
          className="pointer-events-none absolute -top-24 right-1/4 h-96 w-96 rounded-full opacity-20 blur-3xl"
          style={{ background: 'radial-gradient(circle, #A5E52D 0%, transparent 70%)' }}
        />
        <div
          className="pointer-events-none absolute top-32 left-1/6 h-72 w-72 rounded-full opacity-10 blur-3xl"
          style={{ background: 'radial-gradient(circle, #36A86C 0%, transparent 70%)' }}
        />

        <div className="relative mx-auto max-w-6xl px-4 text-center sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          >
            <h1 className="mx-auto max-w-3xl font-display text-4xl font-bold tracking-tight leading-[1.1] sm:text-5xl lg:text-[3.5rem] text-balance">
              {headlineParts.length > 1 ? (
                <>
                  {headlineParts[0]}
                  <span className="text-[#A5E52D]">Under Control.</span>
                  {headlineParts[1]}
                </>
              ) : (
                config.heroHeadline
              )}
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-white/80 sm:text-lg">
              {language === 'bn'
                ? 'ব্র্যান্ড পার্টনারশিপ, চুক্তি, কমপ্লায়েন্স, ডেলিভারেবল এবং আয়—সবকিছু একটি সমন্বিত ওয়ার্কস্পেস থেকে পরিচালনা করুন।'
                : config.heroSubheadline}
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigateAuth('register')}
                className="btn-tactile rounded-lg bg-[#A5E52D] px-6 py-3 text-sm font-semibold text-[#042D24] hover:bg-[#8FCB20] whitespace-nowrap"
              >
                {language === 'bn' ? 'বিনামূল্যে শুরু করুন' : config.primaryCtaLabel || 'Start Free'}
              </button>
              <a
                href="#showcase"
                className="btn-tactile rounded-lg border border-white/25 bg-white/5 px-6 py-3 text-sm font-medium text-white hover:bg-white/10 whitespace-nowrap"
              >
                {config.secondaryCtaLabel || 'Explore Platform'}
              </a>
            </div>
          </motion.div>

          {/* 3D Perspective Embedded Dashboard Preview Frame */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="hero-perspective mx-auto mt-12 max-w-5xl"
          >
            <div className="hero-tilt-frame rounded-t-2xl border border-white/15 bg-white p-2 shadow-2xl">
              <div className="grid grid-cols-1 overflow-hidden rounded-xl border border-[#E4EAE5] bg-[#F4F6F3] text-left md:grid-cols-[200px_1fr]">
                {/* Preview Sidebar */}
                <div className="hidden border-r border-[#E4EAE5] bg-white p-4 md:flex flex-col justify-between">
                  <div>
                    <div className="mb-5 px-2">
                      <BrandMark brandName={config.brandName} variant="light" size="sm" />
                    </div>
                    <div className="space-y-1 text-xs font-medium">
                      <div className="flex items-center gap-2.5 rounded-lg bg-[#A5E52D] px-3 py-2 text-[#042D24] font-semibold">
                        <BarChart3 className="h-3.5 w-3.5" />
                        <span>Overview</span>
                      </div>
                      <div className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[#69756F]">
                        <Briefcase className="h-3.5 w-3.5" />
                        <span>Brand Deals</span>
                      </div>
                      <div className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[#69756F]">
                        <FileText className="h-3.5 w-3.5" />
                        <span>Contracts</span>
                      </div>
                      <div className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[#69756F]">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>Compliance</span>
                      </div>
                      <div className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[#69756F]">
                        <Receipt className="h-3.5 w-3.5" />
                        <span>Invoices</span>
                      </div>
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#06382D] p-3 text-[11px] text-white/90">
                    <p className="font-semibold text-[#A5E52D]">Creator OS</p>
                    <p className="mt-1 leading-snug text-white/75">
                      Unified sponsorship pipeline, contracts, compliance, and payouts.
                    </p>
                  </div>
                </div>

                {/* Preview Main Canvas */}
                <div className="p-4 sm:p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-base font-bold text-[#12241E]">Connected Creator Workspace</span>
                    <span className="text-xs text-[#69756F]">BDT · USD · EUR · GBP</span>
                  </div>

                  {/* Top KPI Row — Architectural overview without fabricated financials */}
                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <div className="rounded-xl bg-[#06382D] p-3.5 text-white">
                      <p className="text-[11px] text-white/70">Confirmed Income</p>
                      <p className="mt-2 font-display text-base font-bold text-[#A5E52D]">Verified Ledger</p>
                      <p className="mt-1 text-[11px] text-white/75">Confirmed payouts only</p>
                    </div>
                    <div className="rounded-xl border border-[#E4EAE5] bg-white p-3.5">
                      <p className="text-[11px] text-[#69756F]">Deal Pipeline</p>
                      <p className="mt-2 font-display text-base font-bold text-[#12241E]">8 Lifecycle Stages</p>
                      <p className="mt-1 text-[11px] text-[#36A86C]">Lead to Paid</p>
                    </div>
                    <div className="rounded-xl border border-[#E4EAE5] bg-white p-3.5">
                      <p className="text-[11px] text-[#69756F]">Compliance Engine</p>
                      <p className="mt-2 font-display text-base font-bold text-[#12241E]">4 Regions + AI</p>
                      <p className="mt-1 text-[11px] text-[#E6A83A]">Pre-publish checks</p>
                    </div>
                    <div className="rounded-xl border border-[#E4EAE5] bg-white p-3.5">
                      <p className="text-[11px] text-[#69756F]">Invoices & Tax</p>
                      <p className="mt-2 font-display text-base font-bold text-[#12241E]">PDF + Net Profit</p>
                      <p className="mt-1 text-[11px] text-[#69756F]">Auto-numbered & tracked</p>
                    </div>
                  </div>

                  {/* Middle Workflow & Connected Actions */}
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1.6fr_1fr]">
                    <div className="rounded-xl border border-[#E4EAE5] bg-white p-4">
                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#12241E]">Single-Entry Module Sync</span>
                        <span className="text-[11px] text-[#69756F]">Workspace Architecture</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                        {[
                          'Deals → Deliverables',
                          'Contracts → Obligations',
                          'Compliance → Approvals',
                          'Approvals → Invoices',
                          'Invoices → Cashflow',
                          'Licenses → Expiry Alerts',
                        ].map((item) => (
                          <div key={item} className="rounded-lg border border-[#E4EAE5] bg-[#FAFBF9] px-2.5 py-2 font-medium text-[#12241E]">
                            {item}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#E4EAE5] bg-white p-4 flex flex-col justify-between">
                      <span className="text-xs font-semibold text-[#12241E]">Automated Guardrails</span>
                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between border-b border-[#E4EAE5] pb-1.5">
                          <span className="text-[#12241E]">Deliverable Deadlines</span>
                          <span className="text-[#E6A83A] font-medium">Auto-Alert</span>
                        </div>
                        <div className="flex items-center justify-between border-b border-[#E4EAE5] pb-1.5">
                          <span className="text-[#12241E]">Disclosure Check</span>
                          <span className="text-[#36A86C] font-medium">BD · US · UK · EU</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[#12241E]">Invoice Follow-ups</span>
                          <span className="font-medium text-[#12241E]">Overdue Watch</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Section 2 — Operational Problems Creators Face */}
      <section className="border-b border-[#E4EAE5] bg-[#FAFBF9] py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.35 }}
            className="max-w-2xl"
          >
            <p className="text-xs font-semibold tracking-wide text-[#06382D]">Why Creators Need Operations Software</p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#12241E] sm:text-4xl">
              Stop running brand sponsorships out of scattered chats and spreadsheets.
            </h2>
          </motion.div>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: AlertTriangle,
                title: 'Lost Brand Opportunities',
                desc: 'Sponsorship emails get buried in DMs and threads without structured follow-up or a reusable brand CRM.',
              },
              {
                icon: CalendarClock,
                title: 'Forgotten Deliverables',
                desc: 'Missing draft dates, script approvals, or revision rounds puts brand relationships and payouts at risk.',
              },
              {
                icon: Receipt,
                title: 'Delayed & Unverified Payments',
                desc: 'Creators lose track of which invoices are Draft, Awaiting Payment, Overdue, or actually confirmed in the bank.',
              },
              {
                icon: FileText,
                title: 'Unorganized Contracts',
                desc: 'Exclusivity locks and perpetual ad-usage rights stay hidden in PDFs without reminders or clear review.',
              },
              {
                icon: ShieldCheck,
                title: 'Missing Disclosures',
                desc: 'Publishing sponsored or AI-assisted content without clear regional labels creates avoidable platform risk.',
              },
              {
                icon: BarChart3,
                title: 'Unclear Business Profit',
                desc: 'Mixing expected pipeline with actual cash received hides real margins after editing and production costs.',
              },
            ].map((item, idx) => (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.3, delay: idx * 0.04 }}
                className="rounded-xl border border-[#E4EAE5] bg-white p-6 transition-all duration-150 hover:border-[#06382D]/30 hover:shadow-sm"
              >
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#F4F6F3] text-[#06382D]">
                  <item.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-display text-base font-bold text-[#12241E]">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#69756F]">{item.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 3 — Three Integrated Pillars */}
      <section id="pillars" className="bg-white py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#12241E] sm:text-4xl text-balance">
              Three Integrated Systems in One Operating Platform
            </h2>
            <p className="mt-3 text-base text-[#69756F]">
              Every brand, contract, deliverable, compliance check, and invoice shares the exact same underlying records.
            </p>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.35 }}
            className="relative mt-12 rounded-2xl border border-[#E4EAE5] bg-white overflow-hidden"
          >
            <div className="pointer-events-none absolute left-1/2 top-1/2 hidden h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-[#06382D] lg:block" />

            <div className="grid grid-cols-1 lg:grid-cols-2">
              <div className="border-b border-[#E4EAE5] p-8 lg:border-r">
                <h3 className="font-display text-xl font-bold text-[#12241E]">A. Brand Deal Operations</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#69756F]">
                  Manage brand contacts, Kanban & table pipelines, AI Deal Inbox extraction, contracts, deliverables, revisions, and invoices in one flow.
                </p>
                <div className="mt-6 rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-5">
                  <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#12241E]">
                    <span className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-2">Lead</span>
                    <span className="text-[#69756F]">→</span>
                    <span className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-2">Contract</span>
                    <span className="text-[#69756F]">→</span>
                    <span className="rounded-lg bg-[#A5E52D] px-3 py-2 font-semibold text-[#042D24]">Paid</span>
                  </div>
                </div>
              </div>

              <div className="border-b border-[#E4EAE5] p-8">
                <h3 className="font-display text-xl font-bold text-[#12241E]">B. Compliance Intelligence</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#69756F]">
                  Screen captions and scripts for sponsorship disclosures, AI-generated content labels, brand guideline violations, and license expiry alerts.
                </p>
                <div className="mt-6 rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-5 space-y-2 text-xs">
                  <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2 border border-[#E4EAE5]">
                    <span>Bangladesh & Global Rules</span>
                    <span className="font-semibold text-[#36A86C]">Checklist Ready</span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2 border border-[#E4EAE5]">
                    <span>AI Content Disclosure Review</span>
                    <span className="font-semibold text-[#E6A83A]">Manual Override</span>
                  </div>
                </div>
              </div>

              <div className="border-b border-[#E4EAE5] p-8 lg:border-b-0 lg:border-r">
                <h3 className="font-display text-xl font-bold text-[#12241E]">C. Creator Business Intelligence</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#69756F]">
                  Track confirmed payouts separately from expected deals, record production expenses, export PDF rate cards, and monitor real profit.
                </p>
                <div className="mt-6 rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-5">
                  <div className="flex items-end gap-3 h-20">
                    <div className="flex-1 rounded-t bg-[#E4EAE5] h-1/2" />
                    <div className="flex-1 rounded-t bg-[#E4EAE5] h-2/3" />
                    <div className="flex-1 rounded-t bg-[#A5E52D] h-full" />
                    <div className="flex-1 rounded-t bg-[#06382D] h-3/4" />
                  </div>
                </div>
              </div>

              <div className="p-8">
                <h3 className="font-display text-xl font-bold text-[#12241E]">Bangladesh & Global Readiness</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#69756F]">
                  Switch seamlessly between English and বাংলা, invoice in BDT or USD/EUR/GBP, and subscribe via UddoktaPay with server-verified billing.
                </p>
                <div className="mt-6 rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-5 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-[#12241E]">Bilingual UI · EN / বাংলা</p>
                    <p className="mt-1 text-[#69756F]">Plain-language contract & tax tooltips</p>
                  </div>
                  <Globe className="h-8 w-8 text-[#06382D]" />
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Section 4 — Interactive Product Showcase */}
      <section id="showcase" className="border-y border-[#E4EAE5] bg-[#F4F6F3] py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 className="font-display text-3xl font-bold tracking-tight text-[#12241E]">
                Inside the Creator Workspace
              </h2>
              <p className="mt-2 max-w-xl text-sm text-[#69756F]">
                Explore how each module connects without duplicate data entry.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#E4EAE5] bg-white p-1.5">
              {SHOWCASE_TABS.map((tab) => {
                const isActive = activeShowcase === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveShowcase(tab.id)}
                    className={`relative rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                      isActive ? 'text-white' : 'text-[#69756F] hover:text-[#12241E]'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="public-showcase-tab"
                        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                        className="absolute inset-0 rounded-lg bg-[#06382D]"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="mt-8 grid grid-cols-1 gap-8 rounded-2xl border border-[#E4EAE5] bg-white p-6 sm:p-8 lg:grid-cols-[1fr_1.3fr] items-center"
            >
              <div>
                <h3 className="font-display text-2xl font-bold text-[#12241E]">{activeTab.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-[#69756F]">{activeTab.description}</p>
                <button
                  type="button"
                  onClick={() => onNavigateAuth('register')}
                  className="btn-tactile mt-6 inline-flex items-center gap-2 rounded-lg bg-[#A5E52D] px-5 py-2.5 text-sm font-semibold text-[#042D24] hover:bg-[#8FCB20]"
                >
                  <span>Start Free Workspace</span>
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              </div>

              <div className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-4 space-y-2.5">
                {activeTab.previewRows.map((row) => (
                  <div
                    key={row.name}
                    className="flex items-center justify-between rounded-lg border border-[#E4EAE5] bg-white px-4 py-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-[#12241E]">{row.name}</p>
                      <p className="text-xs text-[#69756F]">{row.brand}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono-nums font-semibold text-[#12241E]">{row.amount}</p>
                      <p className="text-xs text-[#06382D]">{row.stage}</p>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      {/* Section 5 — Connected End-to-End Workflow */}
      <section id="workflow" className="bg-white py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#12241E]">
              One Connected Campaign Lifecycle
            </h2>
            <p className="mt-2 text-sm text-[#69756F]">
              Enter deal details once. Every downstream module updates automatically.
            </p>
          </div>
          <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {[
              '01. Opportunity',
              '02. Deal Created',
              '03. Contract Review',
              '04. Deliverables',
              '05. Compliance',
              '06. Approval',
              '07. Invoice Sent',
              '08. Payment Paid',
            ].map((step, idx) => (
              <motion.div
                key={step}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.25, delay: idx * 0.04 }}
                className={`rounded-xl border p-4 text-center transition-transform hover:-translate-y-0.5 ${
                  idx === 7
                    ? 'border-[#06382D] bg-[#06382D] text-white'
                    : 'border-[#E4EAE5] bg-[#FAFBF9] text-[#12241E]'
                }`}
              >
                <p className={`font-mono-nums text-xs font-semibold ${idx === 7 ? 'text-[#A5E52D]' : 'text-[#06382D]'}`}>
                  {step.split('. ')[0]}
                </p>
                <p className="mt-1.5 text-xs font-medium">{step.split('. ')[1]}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 6 — Integrations */}
      <section className="border-t border-[#E4EAE5] bg-[#FAFBF9] py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#12241E]">Integrations & Ecosystem</h2>
              <p className="mt-1 text-sm text-[#69756F]">
                External connectors require workspace authorization or server credentials—never simulated.
              </p>
            </div>
          </div>
          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
            {['Gmail', 'Google Calendar', 'YouTube', 'Instagram', 'TikTok', 'Google Drive', 'Dropbox'].map((name) => (
              <div key={name} className="rounded-xl border border-[#E4EAE5] bg-white p-4 text-center">
                <p className="text-sm font-semibold text-[#12241E]">{name}</p>
                <p className="mt-1 text-[11px] text-[#69756F]">Setup in Workspace</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 7 — Dynamic Configurable Pricing */}
      <section id="pricing" className="border-t border-[#E4EAE5] bg-white py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-display text-3xl font-bold tracking-tight text-[#12241E]">
                Simple, Transparent Pricing
              </h2>
              <p className="mt-2 text-sm text-[#69756F]">
                Start free with a 14-day trial. Upgrade anytime via UddoktaPay (BDT) or card.
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-[#E4EAE5] bg-[#FAFBF9] p-1">
              <button
                type="button"
                onClick={() => setPricingCurrency('BDT')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  pricingCurrency === 'BDT' ? 'bg-[#06382D] text-white' : 'text-[#69756F]'
                }`}
              >
                BDT (৳)
              </button>
              <button
                type="button"
                onClick={() => setPricingCurrency('USD')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  pricingCurrency === 'USD' ? 'bg-[#06382D] text-white' : 'text-[#69756F]'
                }`}
              >
                USD ($)
              </button>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {plans.map((plan) => {
              const isFeatured = plan.code === 'pro';
              const price = pricingCurrency === 'BDT' ? plan.priceBdt : plan.priceUsd;
              return (
                <div
                  key={plan.id}
                  className={`flex flex-col justify-between rounded-2xl border p-7 transition-shadow ${
                    isFeatured
                      ? 'border-[#06382D] bg-[#06382D] text-white shadow-lg'
                      : 'border-[#E4EAE5] bg-white text-[#12241E] hover:shadow-sm'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-xl font-bold">{plan.name}</h3>
                      {plan.promoBadge && (
                        <span className="text-xs font-semibold text-[#A5E52D]">{plan.promoBadge}</span>
                      )}
                    </div>
                    <p className={`mt-1 text-xs ${isFeatured ? 'text-white/75' : 'text-[#69756F]'}`}>
                      {plan.targetAudience}
                    </p>
                    <div className="mt-5 flex items-baseline gap-1.5">
                      <span className="font-mono-nums text-3xl font-bold">
                        {price === 0 ? 'Free' : formatMoney(price, pricingCurrency)}
                      </span>
                      {price > 0 && (
                        <span className={`text-xs ${isFeatured ? 'text-white/70' : 'text-[#69756F]'}`}>
                          / {plan.billingInterval}
                        </span>
                      )}
                    </div>
                    <p className={`mt-3 text-sm ${isFeatured ? 'text-white/80' : 'text-[#69756F]'}`}>
                      {plan.description}
                    </p>

                    <ul className="mt-6 space-y-2.5 text-sm">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2.5">
                          <Check
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                              isFeatured ? 'text-[#A5E52D]' : 'text-[#36A86C]'
                            }`}
                          />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigateAuth('register')}
                    className={`btn-tactile mt-8 w-full rounded-lg py-2.5 text-sm font-semibold ${
                      isFeatured
                        ? 'bg-[#A5E52D] text-[#042D24] hover:bg-[#8FCB20]'
                        : 'border border-[#E4EAE5] bg-[#FAFBF9] text-[#12241E] hover:bg-[#E4EAE5]'
                    }`}
                  >
                    {price === 0 ? 'Start Free' : `Choose ${plan.name}`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 8 — FAQ */}
      <section id="faq" className="border-t border-[#E4EAE5] bg-[#FAFBF9] py-20">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <h2 className="text-center font-display text-3xl font-bold text-[#12241E]">
            Frequently Asked Questions
          </h2>
          <div className="mt-10 divide-y divide-[#E4EAE5] rounded-2xl border border-[#E4EAE5] bg-white overflow-hidden">
            {faqs.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={item.question}>
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between px-6 py-4 text-left text-sm font-semibold text-[#12241E] hover:bg-[#FAFBF9]"
                  >
                    <span>{item.question}</span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-[#69756F] transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                      >
                        <div className="px-6 pb-5 text-sm leading-relaxed text-[#69756F]">{item.answer}</div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 9 — Final Dark-Green CTA */}
      <section className="bg-[#06382D] py-16 text-white">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
          <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl text-balance">
            Build a More Organized Creator Business.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-white/80">
            Keep every brand brief, contract obligation, compliance review, and payout in one structured system.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigateAuth('register')}
              className="btn-tactile rounded-lg bg-[#A5E52D] px-6 py-3 text-sm font-semibold text-[#042D24] hover:bg-[#8FCB20]"
            >
              Get Started
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#E4EAE5] bg-white py-12">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 sm:grid-cols-2 lg:grid-cols-4 sm:px-6">
          <div>
            <BrandMark brandName={config.brandName} variant="light" />
            <p className="mt-3 text-xs leading-relaxed text-[#69756F]">{config.tagline}</p>
            <p className="mt-3 text-xs text-[#69756F]">Support: {config.supportEmail}</p>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-[#12241E]">Platform</h4>
            <ul className="mt-3 space-y-2 text-xs text-[#69756F]">
              <li><a href="#pillars" className="hover:text-[#12241E]">Product</a></li>
              <li><a href="#showcase" className="hover:text-[#12241E]">Features</a></li>
              <li><a href="#pricing" className="hover:text-[#12241E]">Pricing</a></li>
              <li><a href="#faq" className="hover:text-[#12241E]">Help Center / FAQ</a></li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-[#12241E]">Legal & Policies</h4>
            <ul className="mt-3 space-y-2 text-xs text-[#69756F]">
              {legalDocs.slice(0, 5).map((doc) => (
                <li key={doc.slug}>
                  <button type="button" onClick={() => onOpenLegal(doc.slug)} className="hover:text-[#12241E] text-left">
                    {doc.title}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-[#12241E]">Compliance & Governance</h4>
            <ul className="mt-3 space-y-2 text-xs text-[#69756F]">
              {legalDocs.slice(5).map((doc) => (
                <li key={doc.slug}>
                  <button type="button" onClick={() => onOpenLegal(doc.slug)} className="hover:text-[#12241E] text-left">
                    {doc.title}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="mx-auto mt-10 max-w-6xl border-t border-[#E4EAE5] px-4 pt-6 text-xs text-[#69756F] sm:px-6 flex flex-col sm:flex-row justify-between gap-2">
          <span>© 2026 {config.brandName}. Creator Business Operating System.</span>
          <span>Compliance tools are informational only and do not constitute legal advice.</span>
        </div>
      </footer>
    </div>
  );
}
