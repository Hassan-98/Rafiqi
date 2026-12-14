import { useEffect } from 'react';
import { motion, AnimatePresence } from '@/lib/motion';
import { Star8 } from './Ornament';
import { useMilestoneMoment } from '@/components/streaks/MilestoneMoment';

interface CompletionBlessingProps {
  open: boolean;
  /** Arabic blessing — defaults to "تقبّل الله". */
  message?: string;
  /** Secondary line (e.g. what was completed). */
  detail?: string;
  onDone: () => void;
}

/**
 * The small, reverent acknowledgement any module fires when something is
 * completed: a gold-sealed banner that slides in at the top and leaves on its
 * own — it never dims or blocks the screen (owner 2026-12-14: full-screen
 * moments only for real milestones). When a chain reaches a stage at the same
 * moment, the milestone moment (components/streaks) speaks instead.
 */
export function CompletionBlessing({ open, message = 'تقبّل الله', detail, onDone }: CompletionBlessingProps) {
  const milestone = useMilestoneMoment((s) => !!s.moment);
  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(onDone, milestone ? 0 : 2600);
    return () => clearTimeout(t);
  }, [open, onDone, milestone]);

  return (
    <AnimatePresence>
      {open && !milestone ? (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-x-0 z-[60] flex justify-center px-4 pointer-events-none"
          style={{ top: 'calc(var(--safe-top) + 0.75rem)' }}
          dir="rtl"
        >
          <button
            type="button"
            onClick={onDone}
            className="pointer-events-auto flex items-center gap-3 max-w-sm w-full rounded-[var(--radius-card)] bg-[image:var(--gradient-night)] ring-1 ring-gold/40 shadow-[var(--shadow-lg)] ps-2.5 pe-4 py-2.5 text-start text-text-on-dark"
          >
            <span className="relative w-11 h-11 shrink-0 inline-flex items-center justify-center text-gold-light">
              <Star8 size={44} filled={false} className="absolute inset-0 text-gold/60 motion-safe:animate-[spin_12s_linear_infinite]" />
              <span className="font-ornate text-[13px] leading-none">﷽</span>
            </span>
            <span className="min-w-0">
              <span className="block font-display text-[17px] font-bold leading-tight text-gold-light">{message}</span>
              {detail ? <span className="block mt-0.5 text-[12px] text-text-on-dark/75 truncate">{detail}</span> : null}
            </span>
          </button>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
