import { useState, useEffect, useCallback } from 'react';
import { MotionConfig } from 'motion/react';
import { PublicSite } from './components/PublicSite';
import { AuthViews, OnboardingWizard } from './components/AuthViews';
import { DashboardLayout } from './components/DashboardLayout';
import { OverviewPage } from './components/OverviewPage';
import { DealsPage } from './components/DealsPage';
import { BrandsPage } from './components/BrandsPage';
import { ContractsPage } from './components/ContractsPage';
import { DeliverablesPage } from './components/DeliverablesPage';
import { CompliancePage } from './components/CompliancePage';
import {
  InvoicesPage,
  PaymentsPage,
  AnalyticsPage,
  RateCardsPage,
} from './components/FinancePages';
import {
  DocumentsPage,
  AutomationsPage,
  IntegrationsPage,
  SettingsPage,
} from './components/OperationsPages';
import { ControlCenter } from './components/ControlCenter';
import { LegalModal } from './components/LegalModal';
import { apiRequest, getCreatorToken, setCreatorToken } from './utils/api';
import type {
  AppNotification,
  AutomationRule,
  Brand,
  BrandGuideline,
  ComplianceCheck,
  ComplianceRule,
  Contract,
  DashboardModule,
  Deal,
  DealActivity,
  Deliverable,
  Expense,
  Invoice,
  Language,
  LegalDocument,
  Payment,
  PaymentTransaction,
  RateCard,
  Revision,
  Subscription,
  SubscriptionPlan,
  SupportTicket,
  SystemConfig,
  UploadedDocument,
  UsageRight,
  UserProfile,
  Workspace,
  IntegrationsStatus,
} from './types';

interface PublicBootstrap {
  systemConfig: SystemConfig;
  plans: SubscriptionPlan[];
  legalDocs: LegalDocument[];
  integrationsStatus: IntegrationsStatus;
}

interface WorkspaceState {
  brands: Brand[];
  deals: Deal[];
  dealActivities: DealActivity[];
  contracts: Contract[];
  deliverables: Deliverable[];
  revisions: Revision[];
  invoices: Invoice[];
  payments: Payment[];
  expenses: Expense[];
  rateCards: RateCard[];
  complianceRules: ComplianceRule[];
  brandGuidelines: BrandGuideline[];
  complianceChecks: ComplianceCheck[];
  usageRights: UsageRight[];
  automations: AutomationRule[];
  notifications: AppNotification[];
  documents: UploadedDocument[];
  transactions: PaymentTransaction[];
  tickets: SupportTicket[];
}

const DEFAULT_CONFIG: SystemConfig = {
  brandName: 'Kordia',
  tagline: 'Run Your Creator Business. Not Just Your Content.',
  primaryColor: '#06382D',
  accentColor: '#A5E52D',
  supportEmail: 'support@kordia.app',
  defaultLanguage: 'en',
  maintenanceMode: false,
  registrationOpen: true,
  announcementBanner: '',
  heroHeadline: 'Your Creator Business. Under Control.',
  heroSubheadline:
    'Run sponsorships, contracts, compliance, deliverables, and creator revenue from one connected system.',
  primaryCtaLabel: 'Start Free',
  secondaryCtaLabel: 'Explore Platform',
  faqs: [],
};

export default function App() {
  const [routeView, setRouteView] = useState<'public' | 'auth' | 'dashboard' | 'control-center'>(() =>
    window.location.pathname === '/control-center' ? 'control-center' : 'public'
  );
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot' | 'reset' | 'verify'>('login');
  const [authTokenParam, setAuthTokenParam] = useState<string>('');
  const [language, setLanguage] = useState<Language>('en');
  const [legalSlug, setLegalSlug] = useState<string | null>(null);

  const [publicData, setPublicData] = useState<PublicBootstrap>({
    systemConfig: DEFAULT_CONFIG,
    plans: [],
    legalDocs: [],
    integrationsStatus: {
      supabaseConfigured: false,
      aiConfigured: false,
      aiProvider: 'FreeLLMAPI',
      smtpConfigured: false,
      uddoktaPayConfigured: false,
      uddoktaPayMode: 'sandbox',
    },
  });
  const [bootLoading, setBootLoading] = useState(true);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [wsState, setWsState] = useState<WorkspaceState | null>(null);

  const [activeModule, setActiveModule] = useState<DashboardModule>('overview');
  const [focusDealId, setFocusDealId] = useState<string | undefined>(undefined);
  const [quickCreateTarget, setQuickCreateTarget] = useState<
    'deal' | 'brand' | 'contract' | 'deliverable' | 'invoice' | 'expense' | null
  >(null);

  const loadPublicBootstrap = useCallback(async () => {
    const data = await apiRequest<PublicBootstrap>('/api/public/bootstrap', { authMode: 'none' });
    setPublicData(data);
    if (data.systemConfig?.defaultLanguage) {
      setLanguage((prev) => prev || data.systemConfig.defaultLanguage);
    }
  }, []);

  const loadAuthenticatedWorkspace = useCallback(async () => {
    const me = await apiRequest<{
      user: UserProfile;
      workspace: Workspace;
      subscription: Subscription | null;
    }>('/api/auth/me');
    const state = await apiRequest<WorkspaceState>('/api/workspace/state');
    setUser(me.user);
    setWorkspace(me.workspace);
    setSubscription(me.subscription);
    setWsState(state);
    if (me.user.preferredLanguage) {
      setLanguage(me.user.preferredLanguage);
    }
    setRouteView('dashboard');
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await loadPublicBootstrap();
        const params = new URLSearchParams(window.location.search);
        const resetToken = params.get('reset_token');
        const verifyToken = params.get('verify_token');
        if (window.location.pathname === '/control-center') {
          if (active) setRouteView('control-center');
        } else if (resetToken) {
          if (active) {
            setAuthTokenParam(resetToken);
            setAuthMode('reset');
            setRouteView('auth');
          }
        } else if (verifyToken) {
          if (active) {
            setAuthTokenParam(verifyToken);
            setAuthMode('verify');
            setRouteView('auth');
          }
        } else if (getCreatorToken()) {
          await loadAuthenticatedWorkspace();
        }
      } catch {
        // Stay on public landing if unauthenticated or bootstrap fails gracefully
      } finally {
        if (active) setBootLoading(false);
      }
    })();

    const onPopState = () => {
      if (window.location.pathname === '/control-center') {
        setRouteView('control-center');
      } else if (getCreatorToken() && user) {
        setRouteView('dashboard');
      } else {
        setRouteView('public');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      active = false;
      window.removeEventListener('popstate', onPopState);
    };
  }, [loadPublicBootstrap, loadAuthenticatedWorkspace]);

  const handleExitAdmin = () => {
    if (window.location.pathname === '/control-center') {
      window.history.pushState({}, '', '/');
    }
    setRouteView(user ? 'dashboard' : 'public');
  };

  const handleSelectModule = (mod: DashboardModule, dealId?: string) => {
    setActiveModule(mod);
    setFocusDealId(dealId);
  };

  const handleQuickCreate = (
    action: 'deal' | 'brand' | 'contract' | 'deliverable' | 'invoice' | 'expense'
  ) => {
    setFocusDealId(undefined);
    setQuickCreateTarget(action);
    if (action === 'deal') setActiveModule('deals');
    else if (action === 'brand') setActiveModule('brands');
    else if (action === 'contract') setActiveModule('contracts');
    else if (action === 'deliverable') setActiveModule('deliverables');
    else if (action === 'invoice') setActiveModule('invoices');
    else if (action === 'expense') setActiveModule('analytics');
  };

  const handleMarkNotificationRead = async (id: string) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
    await loadAuthenticatedWorkspace();
  };

  const handleLogout = async () => {
    if (getCreatorToken()) {
      try {
        await apiRequest('/api/auth/logout', { method: 'POST' });
      } catch {
        // Proceed with local token removal even if network fails
      }
    }
    setCreatorToken(null);
    setUser(null);
    setWorkspace(null);
    setSubscription(null);
    setWsState(null);
    setActiveModule('overview');
    setRouteView('public');
  };

  const handleToggleLanguage = async () => {
    const next: Language = language === 'en' ? 'bn' : 'en';
    setLanguage(next);
    if (user && getCreatorToken()) {
      try {
        await apiRequest('/api/settings', {
          method: 'PATCH',
          body: JSON.stringify({ preferredLanguage: next }),
        });
      } catch {
        // Non-blocking language toggle
      }
    }
  };

  if (routeView === 'control-center') {
    return (
      <MotionConfig reducedMotion="user">
        <ControlCenter
          onExit={handleExitAdmin}
          onPublicDataUpdated={loadPublicBootstrap}
        />
      </MotionConfig>
    );
  }

  if (bootLoading) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="flex min-h-screen items-center justify-center bg-[#05271F] text-white">
          <div className="text-center space-y-2">
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#A5E52D] border-t-transparent" />
            <p className="text-xs text-white/75">Loading {publicData.systemConfig.brandName}...</p>
          </div>
        </div>
      </MotionConfig>
    );
  }

  if (routeView === 'auth') {
    return (
      <MotionConfig reducedMotion="user">
        <AuthViews
          mode={authMode}
          initialToken={authTokenParam}
          config={publicData.systemConfig}
          onChangeMode={setAuthMode}
          onBackHome={() => {
            if (window.location.search) {
              window.history.replaceState({}, '', '/');
            }
            setRouteView('public');
          }}
          onAuthenticated={async () => {
            if (window.location.search) {
              window.history.replaceState({}, '', '/');
            }
            await loadAuthenticatedWorkspace();
          }}
          onOpenLegal={setLegalSlug}
        />
        <LegalModal
          documents={publicData.legalDocs}
          activeSlug={legalSlug}
          onSelectSlug={setLegalSlug}
          onClose={() => setLegalSlug(null)}
        />
      </MotionConfig>
    );
  }

  if (routeView === 'dashboard' && user && workspace && wsState) {
    if (!user.onboardingCompleted) {
      return (
        <MotionConfig reducedMotion="user">
          <OnboardingWizard
            initialName={user.fullName}
            onComplete={loadAuthenticatedWorkspace}
          />
        </MotionConfig>
      );
    }

    return (
      <MotionConfig reducedMotion="user">
        <DashboardLayout
          activeModule={activeModule}
          onSelectModule={handleSelectModule}
          onQuickCreate={handleQuickCreate}
          user={user}
          subscription={subscription}
          notifications={wsState.notifications}
          onMarkNotificationRead={handleMarkNotificationRead}
          language={language}
          onToggleLanguage={handleToggleLanguage}
          systemConfig={publicData.systemConfig}
          onLogout={handleLogout}
        >
          {activeModule === 'overview' && (
            <OverviewPage
              user={user}
              language={language}
              brands={wsState.brands}
              deals={wsState.deals}
              contracts={wsState.contracts}
              deliverables={wsState.deliverables}
              invoices={wsState.invoices}
              payments={wsState.payments}
              expenses={wsState.expenses}
              complianceChecks={wsState.complianceChecks}
              dealActivities={wsState.dealActivities}
              onNavigate={handleSelectModule}
              onQuickCreate={handleQuickCreate}
            />
          )}

          {activeModule === 'deals' && (
            <DealsPage
              brands={wsState.brands}
              deals={wsState.deals}
              contracts={wsState.contracts}
              deliverables={wsState.deliverables}
              complianceChecks={wsState.complianceChecks}
              invoices={wsState.invoices}
              payments={wsState.payments}
              language={language}
              defaultCurrency={user.currencyPreference || workspace.defaultCurrency || 'BDT'}
              initialFocusDealId={focusDealId}
              openCreateInitially={quickCreateTarget === 'deal'}
              onResetCreateFlag={() => setQuickCreateTarget(null)}
              onRefresh={loadAuthenticatedWorkspace}
              onNavigateModule={(mod) => handleSelectModule(mod)}
            />
          )}

          {activeModule === 'brands' && (
            <BrandsPage
              brands={wsState.brands}
              deals={wsState.deals}
              invoices={wsState.invoices}
              payments={wsState.payments}
              language={language}
              defaultCurrency={user.currencyPreference || workspace.defaultCurrency || 'BDT'}
              openCreateInitially={quickCreateTarget === 'brand'}
              onResetCreateFlag={() => setQuickCreateTarget(null)}
              onRefresh={loadAuthenticatedWorkspace}
            />
          )}

          {activeModule === 'contracts' && (
            <ContractsPage
              contracts={wsState.contracts}
              deals={wsState.deals}
              openCreateInitially={quickCreateTarget === 'contract'}
              onResetCreateFlag={() => setQuickCreateTarget(null)}
              onRefresh={loadAuthenticatedWorkspace}
            />
          )}

          {activeModule === 'deliverables' && (
            <DeliverablesPage
              deliverables={wsState.deliverables}
              revisions={wsState.revisions}
              deals={wsState.deals}
              openCreateInitially={quickCreateTarget === 'deliverable'}
              onResetCreateFlag={() => setQuickCreateTarget(null)}
              onRefresh={loadAuthenticatedWorkspace}
            />
          )}

          {activeModule === 'compliance' && (
            <CompliancePage
              deals={wsState.deals}
              brands={wsState.brands}
              complianceRules={wsState.complianceRules}
              brandGuidelines={wsState.brandGuidelines}
              complianceChecks={wsState.complianceChecks}
              usageRights={wsState.usageRights}
              onRefresh={loadAuthenticatedWorkspace}
            />
          )}

          {activeModule === 'invoices' && (
            <InvoicesPage
              invoices={wsState.invoices}
              deals={wsState.deals}
              brands={wsState.brands}
              user={user}
              workspace={workspace}
              language={language}
              openCreateInitially={quickCreateTarget === 'invoice'}
              onResetCreateFlag={() => setQuickCreateTarget(null)}
              onRefresh={loadAuthenticatedWorkspace}
            />
          )}

          {activeModule === 'payments' && (
            <PaymentsPage
              payments={wsState.payments}
              invoices={wsState.invoices}
              plans={publicData.plans}
              subscription={subscription}
              transactions={wsState.transactions}
              uddoktaPayConfigured={publicData.integrationsStatus.uddoktaPayConfigured}
              uddoktaPayMode={publicData.integrationsStatus.uddoktaPayMode}
              language={language}
              onRefresh={loadAuthenticatedWorkspace}
            />
          )}

          {activeModule === 'analytics' && (
            <AnalyticsPage
              deals={wsState.deals}
              brands={wsState.brands}
              invoices={wsState.invoices}
              payments={wsState.payments}
              expenses={wsState.expenses}
              defaultCurrency={user.currencyPreference || workspace.defaultCurrency || 'BDT'}
              language={language}
              openExpenseInitially={quickCreateTarget === 'expense'}
              onResetExpenseFlag={() => setQuickCreateTarget(null)}
              onRefresh={loadAuthenticatedWorkspace}
            />
          )}

          {activeModule === 'rate-cards' && (
            <RateCardsPage
              rateCards={wsState.rateCards}
              businessName={workspace.name || user.businessName}
              defaultCurrency={user.currencyPreference || workspace.defaultCurrency || 'BDT'}
              language={language}
              onRefresh={loadAuthenticatedWorkspace}
            />
          )}

          {activeModule === 'documents' && (
            <DocumentsPage
              documents={wsState.documents}
              deals={wsState.deals}
              onRefresh={loadAuthenticatedWorkspace}
            />
          )}

          {activeModule === 'automations' && (
            <AutomationsPage
              automations={wsState.automations}
              notifications={wsState.notifications}
              onRefresh={loadAuthenticatedWorkspace}
            />
          )}

          {activeModule === 'integrations' && (
            <IntegrationsPage integrationsStatus={publicData.integrationsStatus} />
          )}

          {activeModule === 'settings' && (
            <SettingsPage
              user={user}
              workspace={workspace}
              tickets={wsState.tickets}
              smtpConfigured={publicData.integrationsStatus.smtpConfigured}
              onRefresh={loadAuthenticatedWorkspace}
            />
          )}
        </DashboardLayout>
        <LegalModal
          documents={publicData.legalDocs}
          activeSlug={legalSlug}
          onSelectSlug={setLegalSlug}
          onClose={() => setLegalSlug(null)}
        />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <PublicSite
        config={publicData.systemConfig}
        plans={publicData.plans}
        legalDocs={publicData.legalDocs}
        language={language}
        onToggleLanguage={handleToggleLanguage}
        onNavigateAuth={(mode) => {
          setAuthMode(mode);
          setRouteView('auth');
        }}
        onOpenLegal={setLegalSlug}
      />
      <LegalModal
        documents={publicData.legalDocs}
        activeSlug={legalSlug}
        onSelectSlug={setLegalSlug}
        onClose={() => setLegalSlug(null)}
      />
    </MotionConfig>
  );
}
