import { Sprout, Trophy } from 'lucide-react';
import { ChainRing } from '@/components/streaks/ChainBeads';
import { journeyOf } from '@/services/streakJourney';
import { toArabicDigits } from '@/services/statsService';

interface StreakPanelProps {
  current: number;
  best: number;
  /** Plural-aware unit, e.g. days(n) → "٥ أيام". */
  unit: (n: number) => string;
  /** What the streak counts, e.g. "الصلوات الخمس". */
  label: string;
  /** Whether today (or tonight) already counts. */
  activeToday?: boolean;
  /** Extra line (e.g. total active days). */
  hint?: string;
}

/**
 * The section's chain as the app draws every chain: a ring of beads toward
 * the next stage (streakJourney), the stage reached by name, what is left to
 * the next one, and the record — said kindly when the chain is at zero.
 */
export function StreakPanel({ current, best, unit, label, activeToday, hint }: StreakPanelProps) {
  const j = journeyOf(current);
  const isBest = current > 0 && current >= best;
  const pending = activeToday === false;

  return (
    <div className="rounded-[var(--radius-card)] bg-white dark:bg-dark-card shadow-[var(--shadow-sm)] ring-1 ring-black/[0.04] dark:ring-white/[0.06] p-4 flex items-center gap-4">
      <ChainRing current={current} pendingToday={pending} size={86}>
        {current ? (
          <span className="font-counter text-[26px] font-bold text-gold-dark dark:text-gold-light tabular-nums">{toArabicDigits(current)}</span>
        ) : (
          <Sprout size={26} className="text-teal dark:text-teal-light" aria-hidden />
        )}
      </ChainRing>
      <div className="flex-1 min-w-0 flex flex-col gap-1.5">
        <p className="text-[11px] font-semibold text-text-muted">سلسلة {label}</p>
        <p className="font-display text-[16px] font-bold leading-snug text-text-primary dark:text-text-on-dark text-pretty">
          {current === 0
            ? best > 0
              ? 'تبدأ من جديد، وما مضى محفوظ لك'
              : 'أول خرزة تنتظرك اليوم'
            : isBest
              ? `${unit(current)}: أطول سلسلة لك`
              : j.reached
                ? `${j.reached.title} من ${label}`
                : unit(current)}
        </p>
        {j.next ? (
          <p className="text-[12px] text-text-secondary dark:text-text-on-dark/80 text-pretty">
            المحطة القادمة: <b className="font-semibold">{j.next.title}</b>
            {current > 0 ? ` (باقي ${unit(j.next.at - current)})` : ''}
          </p>
        ) : null}
        {best > 0 || hint ? (
          <p className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-text-muted">
            {best > 0 ? (
              <>
                <Trophy size={12} className="text-gold shrink-0" aria-hidden />
                <span>
                  الأطول: <span className="font-counter font-semibold text-text-secondary dark:text-text-on-dark/85">{unit(best)}</span>
                </span>
              </>
            ) : null}
            {pending && current > 0 ? <span>· لم يُحتسب اليوم بعد</span> : null}
            {hint ? <span>{best > 0 ? '· ' : ''}{hint}</span> : null}
          </p>
        ) : null}
      </div>
    </div>
  );
}
