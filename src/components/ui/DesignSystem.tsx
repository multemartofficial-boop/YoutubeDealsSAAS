import { useEffect, useState, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronRight, X, CheckCircle2, AlertTriangle, AlertCircle } from 'lucide-react';

// ---------- ANIMATED NUMERIC COUNTER ----------
export function AnimatedNumber({
  value,
  formatter,
  durationMs = 520,
}: {
  value: number;
  formatter?: (n: number) => string;
  durationMs?: number;
}) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !Number.isFinite(value)) {
      setDisplay(value);
      return;
    }
    const startVal = display;
    const diff = value - startVal;
    if (Math.abs(diff) < 0.01) {
      setDisplay(value);
      return;
    }
    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(startVal + diff * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs]);

  return (
    <span className="font-mono-nums tabular-nums">
      {formatter ? formatter(display) : Math.round(display).toLocaleString()}
    </span>
  );
}

// ---------- PAGE HEADER & BREADCRUMB ----------
export function PageHeader({
  breadcrumbs,
  title,
  description,
  actions,
}: {
  breadcrumbs?: string[];
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="mb-1 flex items-center gap-1 text-[11px] font-medium text-[#69756F]">
            {breadcrumbs.map((crumb, idx) => (
              <span key={crumb} className="inline-flex items-center gap-1">
                {idx > 0 && <ChevronRight className="h-3 w-3 text-[#69756F]/60" />}
                <span className={idx === breadcrumbs.length - 1 ? 'text-[#06382D] font-semibold' : ''}>
                  {crumb}
                </span>
              </span>
            ))}
          </nav>
        )}
        <h2 className="font-display text-xl font-bold tracking-tight text-[#12241E]">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-[#69756F] max-w-2xl">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

// ---------- METRIC CARD ----------
export function MetricCard({
  label,
  value,
  subtext,
  icon,
  variant = 'default',
  accentColor,
  onClick,
}: {
  label: string;
  value: ReactNode;
  subtext?: ReactNode;
  icon?: ReactNode;
  variant?: 'default' | 'emerald';
  accentColor?: 'default' | 'green' | 'amber' | 'red';
  onClick?: () => void;
}) {
  const isEmerald = variant === 'emerald';
  const valueTone = isEmerald
    ? 'text-white'
    : accentColor === 'green'
      ? 'text-[#36A86C]'
      : accentColor === 'amber'
        ? 'text-[#B77B14]'
        : accentColor === 'red'
          ? 'text-[#DC5C5C]'
          : 'text-[#12241E]';

  const baseClass = isEmerald
    ? 'rounded-2xl bg-[#06382D] p-5 text-white border border-[#06382D]'
    : 'rounded-2xl border border-[#E4EAE5] bg-white p-5 text-[#12241E]';

  const interactiveClass = onClick
    ? 'cursor-pointer transition-all duration-150 hover:border-[#06382D]/35 hover:shadow-sm'
    : '';

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } : undefined}
      className={`${baseClass} ${interactiveClass}`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className={`text-xs font-medium ${isEmerald ? 'text-white/75' : 'text-[#69756F]'}`}>{label}</p>
        {icon && (
          <span
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg ${
              isEmerald ? 'bg-white/10 text-[#A5E52D]' : 'bg-[#FAFBF9] border border-[#E4EAE5] text-[#06382D]'
            }`}
          >
            {icon}
          </span>
        )}
      </div>
      <div className={`mt-2 font-mono-nums text-2xl font-bold tracking-tight ${valueTone}`}>{value}</div>
      {subtext && (
        <p className={`mt-1.5 text-[11px] leading-snug ${isEmerald ? 'text-[#A5E52D]' : 'text-[#69756F]'}`}>
          {subtext}
        </p>
      )}
    </motion.div>
  );
}

// ---------- STRUCTURED STATUS INDICATOR (ZERO-PILL DISCIPLINE) ----------
export function StatusChip({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'emerald';
}) {
  const styles: Record<string, string> = {
    neutral: 'border-[#E4EAE5] bg-[#FAFBF9] text-[#69756F]',
    success: 'border-[#36A86C]/30 bg-[#36A86C]/10 text-[#1F7A4A]',
    warning: 'border-[#E6A83A]/40 bg-[#E6A83A]/10 text-[#96620B]',
    danger: 'border-[#DC5C5C]/35 bg-[#DC5C5C]/10 text-[#A32E2E]',
    emerald: 'border-[#06382D]/20 bg-[#06382D]/10 text-[#06382D]',
  };
  const dotStyles: Record<string, string> = {
    neutral: 'bg-[#69756F]',
    success: 'bg-[#36A86C]',
    warning: 'bg-[#E6A83A]',
    danger: 'bg-[#DC5C5C]',
    emerald: 'bg-[#06382D]',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${styles[tone]}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotStyles[tone]}`} />
      <span>{label}</span>
    </span>
  );
}

// ---------- PANEL CARD ----------
export function PanelCard({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-2xl border border-[#E4EAE5] bg-white ${className}`}>
      {children}
    </div>
  );
}

// ---------- SEGMENTED TABS WITH MOTION INDICATOR ----------
export function SegmentedTabs<T extends string>({
  tabs,
  value,
  onChange,
  layoutId = 'segmented-tab',
}: {
  tabs: { id: T; label: string; count?: number; icon?: ReactNode }[];
  value: T;
  onChange: (id: T) => void;
  layoutId?: string;
}) {
  return (
    <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#E4EAE5] bg-white p-1">
      {tabs.map((tab) => {
        const active = value === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              active ? 'text-white' : 'text-[#69756F] hover:text-[#12241E]'
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-lg bg-[#06382D]"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {tab.icon}
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span className={`font-mono-nums text-[10px] ${active ? 'text-[#A5E52D]' : 'text-[#69756F]'}`}>
                  {tab.count}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// ---------- EMPTY STATE ----------
export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-[#E4EAE5] bg-white p-10 text-center">
      {icon && (
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[#E4EAE5] bg-[#FAFBF9] text-[#06382D]">
          {icon}
        </div>
      )}
      <p className="font-display text-base font-bold text-[#12241E]">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-xs text-[#69756F]">{description}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

// ---------- ANIMATED MODAL ----------
export function AnimatedModal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'max-w-lg',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#042D24]/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={`max-h-[90vh] w-full ${maxWidth} overflow-y-auto rounded-2xl border border-[#E4EAE5] bg-white p-6 shadow-2xl`}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E4EAE5] pb-3.5">
              <div>
                <h3 className="font-display text-lg font-bold text-[#12241E]">{title}</h3>
                {subtitle && <p className="mt-0.5 text-xs text-[#69756F]">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-[#69756F] hover:bg-[#F4F6F3] hover:text-[#12241E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ---------- ANIMATED RIGHT DRAWER ----------
export function AnimatedDrawer({
  open,
  onClose,
  maxWidth = 'max-w-2xl',
  ariaLabel = 'Detail Drawer',
  children,
}: {
  open: boolean;
  onClose: () => void;
  maxWidth?: string;
  ariaLabel?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex justify-end bg-[#042D24]/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
        >
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 36 }}
            onClick={(e) => e.stopPropagation()}
            className={`h-full w-full ${maxWidth} overflow-y-auto bg-white p-6 shadow-2xl`}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ---------- TOAST BANNER ----------
export function ToastBanner({
  message,
  tone = 'success',
  onDismiss,
}: {
  message: string;
  tone?: 'success' | 'warning' | 'error';
  onDismiss?: () => void;
}) {
  if (!message) return null;
  const styles = {
    success: 'border-[#36A86C]/35 bg-[#36A86C]/10 text-[#06382D]',
    warning: 'border-[#E6A83A]/45 bg-[#E6A83A]/10 text-[#96620B]',
    error: 'border-[#DC5C5C]/40 bg-[#DC5C5C]/10 text-[#9C2B2B]',
  };
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'warning' ? AlertTriangle : AlertCircle;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-semibold ${styles[tone]}`}
      >
        <span className="flex items-center gap-2">
          <Icon className="h-4 w-4 shrink-0" />
          <span>{message}</span>
        </span>
        {onDismiss && (
          <button type="button" onClick={onDismiss} aria-label="Dismiss notification" className="opacity-70 hover:opacity-100">
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </motion.div>
    </AnimatePresence>
  );
}

// ---------- PAGINATION BAR ----------
export function PaginationBar({
  page,
  totalPages,
  totalItems,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  totalItems?: number;
  onPageChange: (p: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between border-t border-[#E4EAE5] px-4 py-2.5 text-xs text-[#69756F]">
      <span>
        Page <strong className="font-mono-nums text-[#12241E]">{page}</strong> of{' '}
        <strong className="font-mono-nums text-[#12241E]">{totalPages}</strong>
        {typeof totalItems === 'number' ? ` · ${totalItems} records` : ''}
      </span>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-1 font-medium text-[#12241E] hover:bg-[#FAFBF9] disabled:opacity-40"
        >
          Prev
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="rounded-lg border border-[#E4EAE5] bg-white px-3 py-1 font-medium text-[#12241E] hover:bg-[#FAFBF9] disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  );
}
