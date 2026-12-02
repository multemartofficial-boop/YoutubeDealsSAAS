import { useState, useEffect, type FormEvent } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, CheckCircle2, AlertCircle, Loader2, ShieldCheck, Briefcase, Receipt } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { apiRequest, setCreatorToken } from '../utils/api';
import type { CreatorType, CurrencyCode, Language, SystemConfig } from '../types';

interface AuthViewsProps {
  mode: 'login' | 'register' | 'forgot' | 'reset' | 'verify';
  initialToken?: string;
  config: SystemConfig;
  onChangeMode: (mode: 'login' | 'register' | 'forgot' | 'reset' | 'verify') => void;
  onBackHome: () => void;
  onAuthenticated: () => Promise<void>;
  onOpenLegal: (slug: string) => void;
}

export function AuthViews({
  mode,
  initialToken = '',
  config,
  onChangeMode,
  onBackHome,
  onAuthenticated,
  onOpenLegal,
}: AuthViewsProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');

  useEffect(() => {
    if (mode !== 'verify' || !initialToken) return;
    let active = true;
    (async () => {
      setLoading(true);
      setError('');
      setInfoMessage('');
      try {
        const res = await apiRequest<{ message: string }>('/api/auth/verify-email', {
          method: 'POST',
          authMode: 'none',
          body: JSON.stringify({ token: initialToken }),
        });
        if (active) setInfoMessage(res.message);
      } catch (err: any) {
        if (active) setError(err.message || 'Email verification failed.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [mode, initialToken]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    if (mode === 'forgot') {
      setLoading(true);
      try {
        const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
          method: 'POST',
          authMode: 'none',
          body: JSON.stringify({ email }),
        });
        setInfoMessage(res.message);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'reset') {
      setLoading(true);
      try {
        const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
          method: 'POST',
          authMode: 'none',
          body: JSON.stringify({ token: initialToken, newPassword: password }),
        });
        setInfoMessage(res.message);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'register' && !acceptedTerms) {
      setError('Please accept the Terms of Service, Privacy Policy, and Compliance Disclaimer.');
      return;
    }

    setLoading(true);
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        mode === 'register'
          ? {
              email,
              password,
              fullName,
              acceptedLegalSlugs: ['terms-of-service', 'privacy-policy', 'compliance-disclaimer'],
            }
          : { email, password };
      const res = await apiRequest<{ token: string }>(endpoint, {
        method: 'POST',
        authMode: 'none',
        body: JSON.stringify(payload),
      });
      setCreatorToken(res.token);
      await onAuthenticated();
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F6F3] flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-4xl">
        <button
          type="button"
          onClick={onBackHome}
          className="mb-5 inline-flex items-center gap-2 text-xs font-medium text-[#69756F] hover:text-[#12241E]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to {config.brandName}</span>
        </button>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="grid grid-cols-1 overflow-hidden rounded-2xl border border-[#E4EAE5] bg-white shadow-sm lg:grid-cols-[1.05fr_0.95fr]"
        >
          {/* Form Column */}
          <div className="p-7 sm:p-9">
            <div className="mb-6">
              <BrandMark brandName={config.brandName} variant="light" />
              <h1 className="mt-5 font-display text-2xl font-bold text-[#12241E]">
                {mode === 'login'
                  ? 'Welcome back'
                  : mode === 'register'
                    ? 'Create your creator workspace'
                    : mode === 'reset'
                      ? 'Set a new password'
                      : mode === 'verify'
                        ? 'Email verification'
                        : 'Reset your password'}
              </h1>
              <p className="mt-1 text-sm text-[#69756F]">
                {mode === 'login'
                  ? 'Sign in to manage brand deals, compliance, and payouts.'
                  : mode === 'register'
                    ? 'Start organizing sponsorships, contracts, and invoices in minutes.'
                    : mode === 'reset'
                      ? 'Enter a strong new password (minimum 8 characters) for your creator account.'
                      : mode === 'verify'
                        ? 'Confirming your email verification token.'
                        : 'Enter your account email to request a password reset link.'}
              </p>
            </div>

            {error && (
              <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#DC5C5C]/40 bg-[#DC5C5C]/10 p-3 text-xs text-[#9C2B2B]">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {infoMessage && (
              <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#36A86C]/40 bg-[#36A86C]/10 p-3 text-xs text-[#12241E]">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#36A86C] mt-0.5" />
                <span>{infoMessage}</span>
              </div>
            )}

            {mode !== 'verify' && (
              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'register' && (
                  <div>
                    <label htmlFor="auth-name" className="block text-xs font-semibold text-[#12241E] mb-1.5">
                      Creator or Studio Name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Arafat Studio"
                      className="w-full rounded-lg border border-[#E4EAE5] px-3.5 py-2.5 text-sm focus:border-[#06382D] focus:outline-none"
                    />
                  </div>
                )}

                {mode !== 'reset' && (
                  <div>
                    <label htmlFor="auth-email" className="block text-xs font-semibold text-[#12241E] mb-1.5">
                      Email Address
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@studio.com"
                      className="w-full rounded-lg border border-[#E4EAE5] px-3.5 py-2.5 text-sm focus:border-[#06382D] focus:outline-none"
                    />
                  </div>
                )}

                {mode !== 'forgot' && (
                  <div>
                    <label htmlFor="auth-password" className="block text-xs font-semibold text-[#12241E] mb-1.5">
                      {mode === 'reset' ? 'New Password' : 'Password'}
                    </label>
                    <input
                      id="auth-password"
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="w-full rounded-lg border border-[#E4EAE5] px-3.5 py-2.5 text-sm focus:border-[#06382D] focus:outline-none"
                    />
                  </div>
                )}

                {mode === 'register' && (
                  <label className="flex items-start gap-2.5 text-xs text-[#69756F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => setAcceptedTerms(e.target.checked)}
                      className="mt-0.5 rounded border-[#E4EAE5]"
                    />
                    <span>
                      I accept the{' '}
                      <button
                        type="button"
                        onClick={() => onOpenLegal('terms-of-service')}
                        className="font-semibold text-[#06382D] underline"
                      >
                        Terms of Service
                      </button>
                      ,{' '}
                      <button
                        type="button"
                        onClick={() => onOpenLegal('privacy-policy')}
                        className="font-semibold text-[#06382D] underline"
                      >
                        Privacy Policy
                      </button>
                      , and{' '}
                      <button
                        type="button"
                        onClick={() => onOpenLegal('compliance-disclaimer')}
                        className="font-semibold text-[#06382D] underline"
                      >
                        Compliance Disclaimer
                      </button>
                      .
                    </span>
                  </label>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="btn-tactile flex w-full items-center justify-center gap-2 rounded-lg bg-[#06382D] py-2.5 text-sm font-semibold text-white hover:bg-[#042D24] disabled:opacity-60"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>
                    {mode === 'login'
                      ? 'Sign In'
                      : mode === 'register'
                        ? 'Create Account'
                        : mode === 'reset'
                          ? 'Update Password'
                          : 'Send Reset Link'}
                  </span>
                </button>
              </form>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#69756F]">
              {mode === 'login' ? (
                <>
                  <button type="button" onClick={() => onChangeMode('forgot')} className="hover:text-[#12241E]">
                    Forgot password?
                  </button>
                  <button type="button" onClick={() => onChangeMode('register')} className="font-semibold text-[#06382D] hover:underline">
                    Need an account? Sign up
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => onChangeMode('login')} className="font-semibold text-[#06382D] hover:underline">
                  Already have an account? Sign in
                </button>
              )}
            </div>
          </div>

          {/* Side Context Panel */}
          <div className="hidden lg:flex flex-col justify-between bg-[#05271F] p-8 text-white">
            <div>
              <p className="text-xs font-semibold text-[#A5E52D]">Creator Business Operating System</p>
              <h2 className="mt-2 font-display text-2xl font-bold leading-snug">
                Everything connected from first pitch to confirmed payout.
              </h2>
              <div className="mt-7 space-y-4 text-xs">
                <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5">
                  <Briefcase className="h-4 w-4 shrink-0 text-[#A5E52D] mt-0.5" />
                  <div>
                    <p className="font-semibold text-white">Single-Entry Pipeline</p>
                    <p className="mt-0.5 text-white/75">Create a deal once to sync deliverables, contracts, and revenue forecasts.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#A5E52D] mt-0.5" />
                  <div>
                    <p className="font-semibold text-white">Disclosure & AI Screening</p>
                    <p className="mt-0.5 text-white/75">Verify Bangladesh & global ad disclosures and brand guidelines pre-publish.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5">
                  <Receipt className="h-4 w-4 shrink-0 text-[#A5E52D] mt-0.5" />
                  <div>
                    <p className="font-semibold text-white">Honest Cash Accounting</p>
                    <p className="mt-0.5 text-white/75">Confirmed payouts stay strictly separate from expected pipeline totals.</p>
                  </div>
                </div>
              </div>
            </div>
            <p className="text-[11px] text-white/60">
              Supports English & বাংলা workspaces · Multi-currency BDT, USD, EUR, GBP
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

interface OnboardingWizardProps {
  initialName: string;
  onComplete: () => Promise<void>;
}

const CREATOR_TYPES: CreatorType[] = [
  'YouTuber',
  'Instagram Creator',
  'TikTok Creator',
  'UGC Creator',
  'Podcaster',
  'Influencer',
  'Educator',
  'Creator Agency',
  'Other',
];

export function OnboardingWizard({ initialName, onComplete }: OnboardingWizardProps) {
  const [fullName, setFullName] = useState(initialName);
  const [businessName, setBusinessName] = useState(initialName ? `${initialName} Studio` : '');
  const [country, setCountry] = useState('Bangladesh');
  const [timezone, setTimezone] = useState('Asia/Dhaka');
  const [preferredLanguage, setPreferredLanguage] = useState<Language>('en');
  const [creatorType, setCreatorType] = useState<CreatorType>('YouTuber');
  const [platforms, setPlatforms] = useState<string[]>(['YouTube']);
  const [audienceSize, setAudienceSize] = useState('');
  const [businessGoals, setBusinessGoals] = useState<string[]>(['Track brand deals', 'Automate invoices']);
  const [currencyPreference, setCurrencyPreference] = useState<CurrencyCode>('BDT');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function toggleItem(list: string[], value: string, setter: (v: string[]) => void) {
    setter(list.includes(value) ? list.filter((i) => i !== value) : [...list, value]);
  }

  async function handleFinish(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiRequest('/api/onboarding', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          businessName,
          country,
          timezone,
          preferredLanguage,
          creatorType,
          platforms,
          audienceSize,
          businessGoals,
          currencyPreference,
        }),
      });
      await onComplete();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F6F3] px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="mx-auto max-w-2xl rounded-2xl border border-[#E4EAE5] bg-white p-6 sm:p-8 shadow-sm"
      >
        <div className="flex items-center justify-between border-b border-[#E4EAE5] pb-5">
          <div>
            <BrandMark variant="light" size="sm" />
            <h1 className="mt-3 font-display text-2xl font-bold text-[#12241E]">
              {preferredLanguage === 'bn' ? 'আপনার ক্রিয়েটর ওয়ার্কস্পেস সেটআপ করুন' : 'Set up your creator workspace'}
            </h1>
            <p className="mt-1 text-sm text-[#69756F]">
              {preferredLanguage === 'bn'
                ? 'কয়েকটি তথ্য দিন যাতে মুদ্রা, ভাষা ও কমপ্লায়েন্স চেকলিস্ট আপনার জন্য প্রস্তুত হয়।'
                : 'Personalize your currency, language, and workflow defaults. Takes under 1 minute.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPreferredLanguage((l) => (l === 'en' ? 'bn' : 'en'))}
            className="rounded-lg border border-[#E4EAE5] px-3 py-1.5 text-xs font-semibold text-[#06382D] hover:bg-[#FAFBF9]"
          >
            {preferredLanguage === 'en' ? 'বাংলায় দেখুন' : 'Switch to English'}
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-[#DC5C5C]/40 bg-[#DC5C5C]/10 p-3 text-xs text-[#9C2B2B]">
            {error}
          </div>
        )}

        <form onSubmit={handleFinish} className="mt-6 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[#12241E] mb-1.5">
                {preferredLanguage === 'bn' ? 'আপনার নাম' : 'Your Name'}
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#12241E] mb-1.5">
                {preferredLanguage === 'bn' ? 'ব্র্যান্ড / স্টুডিওর নাম' : 'Creator Business Name'}
              </label>
              <input
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#12241E] mb-1.5">Country</label>
              <select
                value={country}
                onChange={(e) => {
                  setCountry(e.target.value);
                  if (e.target.value === 'Bangladesh') {
                    setTimezone('Asia/Dhaka');
                    setCurrencyPreference('BDT');
                  }
                }}
                className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2 text-sm bg-white"
              >
                <option value="Bangladesh">Bangladesh</option>
                <option value="United States">United States</option>
                <option value="United Kingdom">United Kingdom</option>
                <option value="European Union">European Union</option>
                <option value="India">India</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#12241E] mb-1.5">Preferred Currency</label>
              <select
                value={currencyPreference}
                onChange={(e) => setCurrencyPreference(e.target.value as CurrencyCode)}
                className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2 text-sm bg-white"
              >
                <option value="BDT">BDT (৳ — Bangladeshi Taka)</option>
                <option value="USD">USD ($ — US Dollar)</option>
                <option value="EUR">EUR (€ — Euro)</option>
                <option value="GBP">GBP (£ — British Pound)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#12241E] mb-1.5">Creator Type</label>
              <select
                value={creatorType}
                onChange={(e) => setCreatorType(e.target.value as CreatorType)}
                className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2 text-sm bg-white"
              >
                {CREATOR_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#12241E] mb-1.5">
                Audience Size (Optional)
              </label>
              <input
                type="text"
                value={audienceSize}
                onChange={(e) => setAudienceSize(e.target.value)}
                placeholder="e.g. 50K or Just starting"
                className="w-full rounded-lg border border-[#E4EAE5] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#12241E] mb-2">Main Content Platforms</p>
            <div className="flex flex-wrap gap-2">
              {['YouTube', 'Instagram', 'TikTok', 'Facebook', 'Podcast', 'Blog'].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => toggleItem(platforms, p, setPlatforms)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    platforms.includes(p)
                      ? 'border-[#06382D] bg-[#06382D] text-white'
                      : 'border-[#E4EAE5] bg-white text-[#69756F]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#12241E] mb-2">Main Business Goals</p>
            <div className="flex flex-wrap gap-2">
              {[
                'Track brand deals',
                'Review contracts safely',
                'Check disclosures & compliance',
                'Automate invoices',
                'Track profit & expenses',
              ].map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => toggleItem(businessGoals, g, setBusinessGoals)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    businessGoals.includes(g)
                      ? 'border-[#06382D] bg-[#A5E52D] text-[#042D24] font-semibold'
                      : 'border-[#E4EAE5] bg-white text-[#69756F]'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="btn-tactile w-full rounded-lg bg-[#06382D] py-3 text-sm font-semibold text-white hover:bg-[#042D24] disabled:opacity-60"
          >
            {saving ? 'Saving Workspace...' : 'Enter Creator Dashboard'}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
