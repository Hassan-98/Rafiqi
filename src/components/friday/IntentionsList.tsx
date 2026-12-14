import { useMemo, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Check, PenLine } from 'lucide-react';
import { useBadgeMetricsStore } from '@/services/BadgeEngine';
import { collectReviewInput } from '@/services/fridayReviewLive';
import { indexOf, type ReviewInput, type Week } from '@/services/fridayReview';
import { progressOf, progressText, routeOf, type DayMark, type Intention, type IntentionKind, type IntentionProgress } from '@/services/fridayIntentions';
import { toArabicDigits } from '@/utils/arabicFormat';
import { iconFor } from './ReviewParts';

/** The review's input, re-read whenever a deed is logged (the badge metrics republish then). */
export function useReviewInput(): ReviewInput {
  const metrics = useBadgeMetricsStore((s) => s.metrics);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- metrics is the "something was logged" signal
  return useMemo(() => collectReviewInput(), [metrics]);
}

/** Each intention with its progress through `week`. */
export function useProgress(list: readonly Intention[], week: Week, now: Date): { i: Intention; p: IntentionProgress | null }[] {
  const input = useReviewInput();
  return useMemo(() => {
    const ix = indexOf(input);
    return list.map((i) => ({ i, p: progressOf(i, input, week, now, ix) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `now` moves by the minute; the day is what matters
  }, [input, list, week.id, now.toDateString()]);
}

const DOMAIN: Record<IntentionKind, string> = {
  fajrSunnah: 'rawatib',
  rawatib: 'rawatib',
  fard5: 'fard',
  fajrJamaah: 'jamaah',
  duha: 'duha',
  morning: 'adhkar',
  evening: 'adhkar',
  quran: 'quran',
  qiyam: 'qiyam',
  fast: 'fasting',
  awrad: 'awrad',
  sadaqah: 'sadaqah',
  silat: 'silat',
};

/** Saturday → Friday. */
const DAY_LETTERS = ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'];

function Dots({ marks }: { marks: DayMark[] }) {
  return (
    <span className="flex gap-1" aria-hidden>
      {marks.map((m, d) => (
        <span key={d} className="flex flex-col items-center gap-0.5">
          <span
            className={[
              'w-[18px] h-[18px] rounded-full inline-flex items-center justify-center transition-colors duration-200',
              m === 'done'
                ? 'bg-[image:var(--gradient-teal)] text-on-accent'
                : m === 'excused'
                  ? 'bg-gold/20 ring-1 ring-gold/50'
                  : m === 'today'
                    ? 'ring-2 ring-teal/60 dark:ring-teal-light/60 bg-white dark:bg-dark-card'
                    : m === 'miss'
                      ? 'bg-cream-dark/80 dark:bg-white/[0.08]'
                      : 'ring-1 ring-black/[0.08] dark:ring-white/[0.1]',
            ].join(' ')}
          >
            {m === 'done' ? <Check size={11} strokeWidth={3} /> : null}
          </span>
          <span className="text-[9px] leading-none text-text-muted">{DAY_LETTERS[d]}</span>
        </span>
      ))}
    </span>
  );
}

function statusLine(p: IntentionProgress, closed: boolean): { text: string; tone: 'gold' | 'teal' | 'muted' } {
  const need = p.target - p.done;
  if (need <= 0) return { text: 'وفّيت به، تقبّل الله', tone: 'gold' };
  if (closed) return { text: p.done ? `بلغت ${progressText(p)}` : 'لم يُكتب هذا الأسبوع', tone: 'muted' };
  if (p.status === 'out') return { text: 'تكمل عليه الأسبوع القادم إن شاء الله', tone: 'muted' };
  if (p.status === 'atRisk') return { text: `بقي ${toArabicDigits(need)} ولا مهلة بعدها`, tone: 'teal' };
  return { text: `بقي ${toArabicDigits(need)}${p.todayDone ? ' — اليوم تمّ' : ''}`, tone: 'teal' };
}

/**
 * The week's intentions: what, the seven days, how far. A tracked one opens
 * its screen; the user's own words show as written (closed in the review).
 * `closed`: the week is over (the review's look back).
 */
export function IntentionsList({ items, closed = false, trailing }: { items: { i: Intention; p: IntentionProgress | null }[]; closed?: boolean; trailing?: (i: Intention) => ReactNode }) {
  const navigate = useNavigate();
  return (
    <ul className="flex flex-col divide-y divide-black/[0.04] dark:divide-white/[0.06]">
      {items.map(({ i, p }) => {
        const Icon = i.kind ? iconFor(DOMAIN[i.kind]) : PenLine;
        const st = p ? statusLine(p, closed) : null;
        const kept = !!p && p.done >= p.target;
        const body = (
          <>
            <span
              className={[
                'w-10 h-10 rounded-xl inline-flex items-center justify-center shrink-0',
                kept ? 'bg-gold/15 text-gold-dark dark:text-gold-light' : 'bg-teal/10 text-teal dark:text-teal-light',
              ].join(' ')}
            >
              <Icon size={19} aria-hidden />
            </span>
            <span className="flex-1 min-w-0 flex flex-col gap-1.5">
              <span className="flex items-baseline gap-2">
                <span className="flex-1 min-w-0 text-[14px] font-semibold text-text-primary dark:text-text-on-dark text-pretty">{i.text}</span>
                {p ? <span className="shrink-0 text-[13px] font-counter font-bold tabular-nums text-text-primary dark:text-text-on-dark">{progressText(p)}</span> : null}
              </span>
              {p ? <Dots marks={p.marks} /> : null}
              {st ? (
                <span
                  className={[
                    'text-[11.5px]',
                    st.tone === 'gold' ? 'text-gold-dark dark:text-gold-light font-semibold' : st.tone === 'teal' ? 'text-teal dark:text-teal-light' : 'text-text-muted',
                  ].join(' ')}
                >
                  {st.text}
                </span>
              ) : (
                <span className="text-[11.5px] text-text-muted">عزمٌ بكلماتك، تسأل عنه المحاسبة القادمة</span>
              )}
            </span>
          </>
        );
        const label = p ? `${i.text}: ${progressText(p)}${st ? ` — ${st.text}` : ''}` : i.text;
        return (
          <li key={i.id} className="flex flex-col">
            {i.kind && !trailing ? (
              <button
                type="button"
                onClick={() => navigate(routeOf(i))}
                aria-label={label}
                className="w-full text-start flex items-start gap-3 rounded-[var(--radius-inner)] px-3 py-3 hover:bg-teal/5 transition-colors"
              >
                {body}
              </button>
            ) : (
              <div className="flex items-start gap-3 px-3 py-3">
                {body}
              </div>
            )}
            {trailing ? <div className="px-3 pb-3 -mt-1 ps-16">{trailing(i)}</div> : null}
          </li>
        );
      })}
    </ul>
  );
}
