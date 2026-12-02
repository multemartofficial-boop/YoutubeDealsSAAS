import { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, FileText, ShieldAlert } from 'lucide-react';
import type { LegalDocument } from '../types';

interface LegalModalProps {
  documents: LegalDocument[];
  activeSlug: string | null;
  onSelectSlug: (slug: string) => void;
  onClose: () => void;
}

export function LegalModal({ documents, activeSlug, onSelectSlug, onClose }: LegalModalProps) {
  useEffect(() => {
    if (!activeSlug) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeSlug, onClose]);

  const activeDoc = activeSlug ? documents.find((d) => d.slug === activeSlug) || documents[0] : null;

  return (
    <AnimatePresence>
      {activeSlug && activeDoc && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#042D24]/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={activeDoc.title}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#E4EAE5] bg-white shadow-2xl md:flex-row"
          >
            <aside className="w-full shrink-0 border-b border-[#E4EAE5] bg-[#FAFBF9] p-4 md:w-64 md:border-r md:border-b-0 overflow-y-auto">
              <div className="mb-3 flex items-center justify-between md:justify-start gap-2">
                <span className="text-xs font-semibold tracking-wide text-[#69756F]">Legal & Policies</span>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close legal viewer"
                  className="rounded-lg p-1.5 text-[#69756F] hover:bg-[#E4EAE5]/60 md:hidden"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="flex flex-row gap-1 overflow-x-auto md:flex-col">
                {documents.map((doc) => (
                  <button
                    key={doc.slug}
                    type="button"
                    onClick={() => onSelectSlug(doc.slug)}
                    className={`flex items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium whitespace-nowrap md:whitespace-normal transition-colors ${
                      doc.slug === activeDoc.slug
                        ? 'bg-[#A5E52D] text-[#042D24] font-semibold'
                        : 'text-[#12241E] hover:bg-[#E4EAE5]/60'
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5 shrink-0" />
                    <span>{doc.title}</span>
                  </button>
                ))}
              </nav>
            </aside>

            <div className="flex flex-1 flex-col overflow-hidden">
              <header className="flex items-center justify-between border-b border-[#E4EAE5] px-6 py-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#12241E]">{activeDoc.title}</h2>
                  <p className="mt-0.5 text-xs text-[#69756F]">
                    Version {activeDoc.version} · Effective {activeDoc.effectiveDate}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close legal document"
                  className="hidden rounded-lg border border-[#E4EAE5] p-2 text-[#69756F] hover:bg-[#F4F6F3] md:inline-flex"
                >
                  <X className="h-4 w-4" />
                </button>
              </header>

              <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
                <div className="flex items-start gap-3 rounded-xl border border-[#E6A83A]/40 bg-[#E6A83A]/10 p-3.5 text-xs text-[#12241E]">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-[#B77B14] mt-0.5" />
                  <p>
                    Notice: Legal and policy documents displayed here are structured software templates and require review by
                    qualified legal counsel before commercial launch.
                  </p>
                </div>
                <div className="whitespace-pre-line text-sm leading-relaxed text-[#12241E]">{activeDoc.content}</div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
