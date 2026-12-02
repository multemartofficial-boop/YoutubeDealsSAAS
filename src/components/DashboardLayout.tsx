import { useState, useEffect, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  LayoutDashboard,
  Briefcase,
  Building2,
  FileText,
  CheckSquare,
  ShieldCheck,
  Receipt,
  CreditCard,
  BarChart3,
  Tag,
  FolderOpen,
  Zap,
  Plug,
  Settings,
  Search,
  Bell,
  Plus,
  HelpCircle,
  LogOut,
  Menu,
  X,
  ArrowRight,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronRight,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import { AnimatedModal } from './ui/DesignSystem';
import { TRANSLATIONS } from '../i18n/translations';
import { apiRequest } from '../utils/api';
import type {
  AppNotification,
  DashboardModule,
  Language,
  Subscription,
  SystemConfig,
  UserProfile,
} from '../types';

interface DashboardLayoutProps {
  activeModule: DashboardModule;
  onSelectModule: (mod: DashboardModule, focusDealId?: string) => void;
  onQuickCreate: (action: 'deal' | 'brand' | 'contract' | 'deliverable' | 'invoice' | 'expense') => void;
  user: UserProfile;
  subscription: Subscription | null;
  notifications: AppNotification[];
  onMarkNotificationRead: (id: string) => Promise<void>;
  language: Language;
  onToggleLanguage: () => void;
  systemConfig: SystemConfig;
  onLogout: () => void;
  children: ReactNode;
}

const NAV_GROUPS: { groupLabel: string; items: { id: DashboardModule; icon: any }[] }[] = [
  {
    groupLabel: 'Core',
    items: [{ id: 'overview', icon: LayoutDashboard }],
  },
  {
    groupLabel: 'Campaign Pipeline',
    items: [
      { id: 'deals', icon: Briefcase },
      { id: 'brands', icon: Building2 },
      { id: 'contracts', icon: FileText },
      { id: 'deliverables', icon: CheckSquare },
      { id: 'compliance', icon: ShieldCheck },
    ],
  },
  {
    groupLabel: 'Finance',
    items: [
      { id: 'invoices', icon: Receipt },
      { id: 'payments', icon: CreditCard },
      { id: 'analytics', icon: BarChart3 },
      { id: 'rate-cards', icon: Tag },
    ],
  },
  {
    groupLabel: 'Operations',
    items: [
      { id: 'documents', icon: FolderOpen },
      { id: 'automations', icon: Zap },
      { id: 'integrations', icon: Plug },
      { id: 'settings', icon: Settings },
    ],
  },
];

export function DashboardLayout({
  activeModule,
  onSelectModule,
  onQuickCreate,
  user,
  subscription,
  notifications,
  onMarkNotificationRead,
  language,
  onToggleLanguage,
  systemConfig,
  onLogout,
  children,
}: DashboardLayoutProps) {
  const t = TRANSLATIONS[language];
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const activeGroup = NAV_GROUPS.find((g) => g.items.some((i) => i.id === activeModule))?.groupLabel || 'Workspace';

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiRequest(`/api/search?q=${encodeURIComponent(q)}`);
        setSearchResults(res);
      } catch {
        setSearchResults(null);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const renderSidebar = (isMobile = false) => {
    const isRail = !isMobile && collapsed;
    return (
      <div className="flex h-full flex-col justify-between bg-white px-3 py-4">
        <div>
          <div className={`mb-5 flex items-center ${isRail ? 'justify-center' : 'justify-between px-1.5'}`}>
            {isRail ? (
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                title="Expand sidebar"
                aria-label="Expand sidebar"
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#06382D] text-[#A5E52D] hover:bg-[#042D24]"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            ) : (
              <>
                <BrandMark brandName={systemConfig.brandName} variant="light" />
                {isMobile ? (
                  <button
                    type="button"
                    onClick={() => setMobileNavOpen(false)}
                    aria-label="Close navigation menu"
                    className="rounded-lg p-1.5 text-[#69756F] hover:bg-[#F4F6F3]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCollapsed(true)}
                    title="Collapse sidebar"
                    aria-label="Collapse sidebar"
                    className="rounded-lg p-1.5 text-[#69756F] hover:bg-[#F4F6F3] hover:text-[#12241E]"
                  >
                    <PanelLeftClose className="h-4 w-4" />
                  </button>
                )}
              </>
            )}
          </div>

          <nav className="space-y-4" aria-label="Creator workspace navigation">
            {NAV_GROUPS.map((group) => (
              <div key={group.groupLabel}>
                {!isRail && (
                  <p className="mb-1 px-2.5 text-[10px] font-bold uppercase tracking-wider text-[#69756F]/75">
                    {group.groupLabel}
                  </p>
                )}
                <div className="space-y-0.5">
                  {group.items.map(({ id, icon: Icon }) => {
                    const active = activeModule === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        title={isRail ? t.nav[id] : undefined}
                        onClick={() => {
                          onSelectModule(id);
                          setMobileNavOpen(false);
                        }}
                        className={`relative flex w-full items-center ${
                          isRail ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-3 py-2'
                        } rounded-lg text-left text-[13px] font-medium transition-colors whitespace-nowrap ${
                          active ? 'text-[#042D24] font-semibold' : 'text-[#69756F] hover:bg-[#F4F6F3] hover:text-[#12241E]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId={isMobile ? 'creator-nav-mobile' : 'creator-nav-desktop'}
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-lg bg-[#A5E52D]"
                          />
                        )}
                        <Icon className="relative z-10 h-4 w-4 shrink-0" />
                        {!isRail && <span className="relative z-10 truncate">{t.nav[id]}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Dark Emerald Plan Card */}
        {!isRail ? (
          <div className="mt-6 rounded-xl bg-[#06382D] p-4 text-white">
            <p className="text-xs font-semibold text-[#A5E52D]">
              {subscription?.planName || 'Starter'} Plan
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-white/80">
              {subscription?.status === 'trialing'
                ? 'Trial active. Upgrade via UddoktaPay anytime.'
                : `Status: ${subscription?.status || 'active'}`}
            </p>
            <button
              type="button"
              onClick={() => {
                onSelectModule('payments');
                setMobileNavOpen(false);
              }}
              className="btn-tactile mt-3 w-full rounded-lg bg-[#A5E52D] py-1.5 text-xs font-semibold text-[#042D24] hover:bg-[#8FCB20]"
            >
              Manage Plan
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onSelectModule('payments')}
            title="Manage Subscription Plan"
            aria-label="Manage Subscription Plan"
            className="mt-4 flex h-10 w-full items-center justify-center rounded-xl bg-[#06382D] text-[#A5E52D] hover:bg-[#042D24]"
          >
            <CreditCard className="h-4 w-4" />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="flex min-h-screen bg-[#F4F6F3] text-[#12241E]">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-[#E4EAE5] bg-white lg:block transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[72px]' : 'w-60'
        }`}
      >
        <div className="sticky top-0 h-screen overflow-y-auto">{renderSidebar(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileNavOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex lg:hidden"
          >
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 35 }}
              className="w-64 border-r border-[#E4EAE5] bg-white h-full overflow-y-auto shadow-xl"
            >
              {renderSidebar(true)}
            </motion.div>
            <button
              type="button"
              aria-label="Close overlay"
              onClick={() => setMobileNavOpen(false)}
              className="flex-1 bg-[#042D24]/50"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[#E4EAE5] bg-white/95 backdrop-blur-sm px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-[#E4EAE5] p-2 text-[#12241E] lg:hidden shrink-0"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="hidden lg:flex items-center gap-1 text-[11px] text-[#69756F] leading-none">
                <span className="truncate max-w-[140px]">{user.businessName || systemConfig.brandName}</span>
                <ChevronRight className="h-3 w-3 shrink-0" />
                <span>{activeGroup}</span>
              </div>
              <h1 className="font-display text-base sm:text-lg font-bold text-[#12241E] truncate leading-tight whitespace-nowrap">
                {t.nav[activeModule]}
              </h1>
            </div>
          </div>

          {/* Global Search */}
          <div className="relative hidden md:block w-48 lg:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#69756F]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label="Global workspace search"
              className="w-full rounded-lg border border-[#E4EAE5] bg-[#FAFBF9] py-2 pl-9 pr-3 text-xs focus:border-[#06382D] focus:bg-white focus:outline-none"
            />
            <AnimatePresence>
              {searchResults && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={{ duration: 0.14 }}
                  className="absolute left-0 right-0 top-full mt-1.5 max-h-80 overflow-y-auto rounded-xl border border-[#E4EAE5] bg-white p-2 shadow-xl z-50"
                >
                  {(['deals', 'brands', 'contracts', 'invoices', 'deliverables', 'documents'] as const).every(
                    (k) => (searchResults[k] || []).length === 0
                  ) ? (
                    <p className="p-3 text-xs text-[#69756F]">No matching workspace records found.</p>
                  ) : (
                    (['deals', 'brands', 'contracts', 'invoices', 'deliverables', 'documents'] as const).map((cat) => {
                      const list = searchResults[cat] || [];
                      if (list.length === 0) return null;
                      return (
                        <div key={cat} className="mb-2">
                          <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#69756F]">
                            {cat}
                          </p>
                          {list.map((item: any) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setSearchQuery('');
                                setSearchResults(null);
                                if (cat === 'deals') onSelectModule('deals', item.id);
                                else if (cat === 'brands') onSelectModule('brands');
                                else if (cat === 'contracts') onSelectModule('contracts');
                                else if (cat === 'invoices') onSelectModule('invoices');
                                else if (cat === 'deliverables') onSelectModule('deliverables');
                                else onSelectModule('documents');
                              }}
                              className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[#F4F6F3]"
                            >
                              <span className="font-medium text-[#12241E] truncate">
                                {item.title || item.name || item.invoice_number || item.file_name}
                              </span>
                              <ArrowRight className="h-3 w-3 shrink-0 text-[#69756F]" />
                            </button>
                          ))}
                        </div>
                      );
                    })
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleLanguage}
              className="rounded-lg border border-[#E4EAE5] px-2.5 py-1.5 text-xs font-semibold text-[#06382D] hover:bg-[#FAFBF9] whitespace-nowrap"
            >
              {t.langSwitch}
            </button>

            {/* Quick Create Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setQuickOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="btn-tactile inline-flex items-center gap-1.5 rounded-lg bg-[#A5E52D] px-3 py-1.5 text-xs font-semibold text-[#042D24] hover:bg-[#8FCB20] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t.quickCreate}</span>
                <ChevronDown className="h-3 w-3" />
              </button>
              <AnimatePresence>
                {quickOpen && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96, y: 4 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: 4 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 top-full mt-1.5 w-48 rounded-xl border border-[#E4EAE5] bg-white p-1.5 shadow-xl z-50"
                  >
                    {[
                      { id: 'deal', label: 'New Brand Deal' },
                      { id: 'brand', label: 'Add Brand' },
                      { id: 'contract', label: 'Upload Contract' },
                      { id: 'deliverable', label: 'Add Deliverable' },
                      { id: 'invoice', label: 'Create Invoice' },
                      { id: 'expense', label: 'Record Expense' },
                    ].map((act) => (
                      <button
                        key={act.id}
                        type="button"
                        onClick={() => {
                          setQuickOpen(false);
                          onQuickCreate(act.id as any);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#12241E] hover:bg-[#F4F6F3]"
                      >
                        <Plus className="h-3.5 w-3.5 text-[#06382D]" />
                        <span>{act.label}</span>
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                aria-label={`Notifications (${unreadCount} unread)`}
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setQuickOpen(false);
                }}
                className="relative rounded-lg border border-[#E4EAE5] p-2 text-[#12241E] hover:bg-[#FAFBF9]"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#DC5C5C] px-1 text-[10px] font-bold text-white font-mono-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96, y: 4 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: 4 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 top-full mt-1.5 w-80 max-w-[90vw] rounded-xl border border-[#E4EAE5] bg-white p-3 shadow-xl z-50"
                  >
                    <div className="mb-2 flex items-center justify-between border-b border-[#E4EAE5] pb-2">
                      <span className="text-xs font-bold text-[#12241E]">Actionable Alerts</span>
                      <span className="font-mono-nums text-[11px] text-[#69756F]">{unreadCount} unread</span>
                    </div>
                    <div className="max-h-72 overflow-y-auto space-y-2">
                      {notifications.length === 0 ? (
                        <p className="py-4 text-center text-xs text-[#69756F]">No alerts right now.</p>
                      ) : (
                        notifications.slice(0, 8).map((n) => (
                          <div
                            key={n.id}
                            className={`rounded-lg border p-2.5 text-xs ${
                              n.isRead ? 'border-[#E4EAE5] bg-white opacity-70' : 'border-[#06382D]/20 bg-[#FAFBF9]'
                            }`}
                          >
                            <p className="font-semibold text-[#12241E]">{n.title}</p>
                            <p className="mt-0.5 text-[#69756F]">{n.whyItMatters}</p>
                            <div className="mt-2 flex items-center justify-between">
                              <button
                                type="button"
                                onClick={async () => {
                                  await onMarkNotificationRead(n.id);
                                  setNotifOpen(false);
                                  onSelectModule(n.linkModule as DashboardModule, n.dealId || undefined);
                                }}
                                className="font-semibold text-[#06382D] hover:underline"
                              >
                                {n.nextAction.slice(0, 32)} →
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label={t.helpTitle}
              className="rounded-lg border border-[#E4EAE5] p-2 text-[#69756F] hover:bg-[#FAFBF9] hover:text-[#12241E]"
            >
              <HelpCircle className="h-4 w-4" />
            </button>

            <div className="hidden sm:flex items-center gap-2 border-l border-[#E4EAE5] pl-3">
              <div className="text-right">
                <p className="text-xs font-semibold text-[#12241E] leading-none">{user.fullName || 'Creator'}</p>
                <p className="mt-0.5 text-[11px] text-[#69756F] leading-none">{user.businessName}</p>
              </div>
              <button
                type="button"
                onClick={onLogout}
                aria-label="Sign out"
                title="Sign out"
                className="rounded-lg p-1.5 text-[#69756F] hover:bg-[#F4F6F3] hover:text-[#DC5C5C]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Main Scrollable Workspace with Page Transition */}
        <main className="flex-1 p-4 sm:p-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeModule}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="mx-auto max-w-[1440px]"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Plain-Language Creator Glossary & Help Modal */}
      <AnimatedModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title={t.helpTitle}
        subtitle="Plain-language explanations of contracts, usage rights, invoices, and compliance."
      >
        <div className="space-y-3 text-xs leading-relaxed text-[#12241E]">
          <div className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3.5">
            <p className="font-semibold text-[#06382D]">Contracts & Usage Rights</p>
            <p className="mt-1 text-[#69756F]">{t.glossary.contractTermHint}</p>
          </div>
          <div className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3.5">
            <p className="font-semibold text-[#06382D]">Paid Ads vs Organic Rights</p>
            <p className="mt-1 text-[#69756F]">{t.glossary.usageRightsHint}</p>
          </div>
          <div className="rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] p-3.5">
            <p className="font-semibold text-[#06382D]">Invoices & Confirmed Payments</p>
            <p className="mt-1 text-[#69756F]">{t.glossary.invoiceHint}</p>
          </div>
          <div className="rounded-xl border border-[#E6A83A]/40 bg-[#E6A83A]/10 p-3.5">
            <p className="font-semibold text-[#12241E]">Compliance Disclaimer</p>
            <p className="mt-1 text-[#69756F]">{t.glossary.complianceHint}</p>
          </div>
        </div>
      </AnimatedModal>
    </div>
  );
}
