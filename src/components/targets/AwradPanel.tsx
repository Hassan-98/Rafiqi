import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { format } from 'date-fns';
import { Plus, ChevronLeft, ChevronDown, Flame, Bell, Check, Layers, Hand, BookOpen, HandHeart, Target as TargetIcon, Clock } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ArchMotif, SectionTitle, Star8 } from '@/components/ui/Ornament';
import { HapticPressable } from '@/components/ui/HapticPressable';
import { EmptyState } from '@/components/ui/EmptyState';
import { Ring } from '@/components/adhkar/Ring';
import { SectionInsights } from '@/components/stats/SectionInsights';
import { OfferCard } from '@/components/home/StreakRescueCard';
import { TargetFormModal } from '@/components/targets/TargetFormModal';
import { QuickReminderSheet } from '@/components/reminders/QuickReminderSheet';
import { useRescueOffers } from '@/services/streakRescue';
import { hapticsService } from '@/services/HapticsService';
import { toast, useToastStore } from '@/store/toastStore';
import {
  useTargetsStore,
  TARGET_UNIT_LABEL,
  QURAN_UNITS,
  carriedOf,
  type Target,
  type TargetPeriodRecord,
  type TargetRecurrence,
  type TargetUnit,
} from '@/store/targetsStore';
import { toArabicDigits } from '@/utils/arabicFormat';

const ar = toArabicDigits;

export function remainingTimeAr(ms: number): string {
  if (ms <= 0) return 'انتهى';
  const mins = Math.round(ms / 60000);
  if (mins < 60) return `${ar(mins)} دقيقة`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${ar(hours)} ساعة`;
  return `${ar(Math.round(hours / 24))} يوم`;
}

const pctOf = (t: Target) => (t.total > 0 ? Math.min(100, Math.round((t.current / t.total) * 100)) : 0);
const isMet = (t: Target) => t.current >= t.total;
const leftOf = (t: Target) => Math.max(0, t.total - t.current);
const isRecurring = (t: Target) => !!t.recurrence && t.recurrence !== 'none';

/** The unit's icon chip — a glance tells dhikr from Quran from du'a. */
export function unitIcon(unit: TargetUnit): LucideIcon {
  if (QURAN_UNITS.includes(unit)) return BookOpen;
  if (unit === 'duaa') return HandHeart;
  if (unit === 'dhikr') return Hand;
  return TargetIcon;
}

/**
 * Add (or, negative, take back) reps on a wird — the one way the detail page
 * and the panel's quick «+» log, so haptics and the «أتممت» line agree.
 * Returns whether this step met the period's goal.
 */
export function bumpWird(id: string, by: number, opts: { quiet?: boolean } = {}): boolean {
  const st = useTargetsStore.getState();
  const t = st.targets.find((x) => x.id === id);
  if (!t) return false;
  const willComplete = by > 0 && t.current < t.total && t.current + by >= t.total;
  st.addProgress(t.id, by);
  void hapticsService.impact(willComplete ? 'heavy' : 'light');
  if (!opts.quiet && willComplete) {
    toast.success(isRecurring(t) ? 'أتممت وِرد الفترة، وأي زيادة تُحتسب نافلة' : 'بارك الله فيك، أتممت الوِرد');
  }
  return willComplete;
}

/** The panel's one-tap step: a Quran unit at a time, else a third of the goal rounded down to 1/10/33/100. */
export function quickStep(t: Target): number {
  if (QURAN_UNITS.includes(t.unit)) return 1;
  return [100, 33, 10].find((n) => n <= t.total / 3) ?? 1;
}

const CADENCE: Record<TargetRecurrence, string> = { daily: 'يومي', weekly: 'أسبوعي', monthly: 'شهري', none: 'لمرّة واحدة' };
/** Longer awrad, nearest cadence first. */
const LONG_ORDER: TargetRecurrence[] = ['weekly', 'monthly', 'none'];
/** Sunday-first initials, as `Date.getDay()` counts. */
const DAY_INITIAL = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];

const wirdCount = (n: number) => (n === 1 ? 'وِرد واحد' : n === 2 ? 'وِردان' : n <= 10 ? `${ar(n)} أوراد` : `${ar(n)} وِرداً`);

const dayKeyOf = (ts: number) => format(ts, 'yyyy-MM-dd');
/** The last seven local days, oldest first, today last. */
function lastWeek(now: Date): { key: string; end: number; initial: string }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + i);
    return { key: format(d, 'yyyy-MM-dd'), end: new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - 1, initial: DAY_INITIAL[d.getDay()] };
  });
}

/** A daily wird's day: met, part-done, missed, or before the wird existed. Today is its live share (0–1). */
type Bead = 'done' | 'part' | 'miss' | 'none' | number;

/** Start of the running period, for the pace marker on longer awrad. */
function periodStart(t: Target): number {
  if (t.recurrence === 'weekly') return t.deadline - 7 * 86_400_000;
  if (t.recurrence === 'monthly') {
    const d = new Date(t.deadline);
    d.setMonth(d.getMonth() - 1);
    return d.getTime();
  }
  return t.createdAt;
}

/** Where a longer wird should be by now, and how far behind it is (0 = on pace). */
function paceOf(t: Target, now: number): { at: number; behind: number } | null {
  if (isMet(t) || t.completedAt) return null;
  const start = periodStart(t);
  if (!(t.deadline > start)) return null;
  const at = Math.min(1, Math.max(0, (now - start) / (t.deadline - start)));
  return { at, behind: Math.max(0, Math.round(at * t.total) - t.current) };
}

/**
 * «الأوراد» segment of the عباداتي tab (redesign 2026-12-18): «حصاد اليوم» —
 * a ring with a bead per wird, today's counts, the week as seven bars and the
 * next wird — then today's awrad as tiles you can log from in one tap (each
 * with its week of beads), the longer ones with a pace marker, the insights,
 * and the finished one-offs.
 */
export function AwradPanel() {
  const navigate = useNavigate();
  const targets = useTargetsStore((s) => s.targets);
  const history = useTargetsStore((s) => s.history);
  const offers = useRescueOffers().filter((o) => o.key.startsWith('awrad:'));
  const [createOpen, setCreateOpen] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const today = dayKeyOf(Date.now());

  const model = useMemo(() => {
    const active = targets.filter((t) => !t.completedAt);
    // Unfinished first, nearest deadline first — "what to do next".
    const ordered = [...active.filter((t) => !isMet(t)).sort((x, y) => x.deadline - y.deadline), ...active.filter(isMet)];
    const cadence = (t: Target) => t.recurrence ?? 'none';
    const daily = ordered.filter((t) => cadence(t) === 'daily');

    // The week, from the closed daily periods in the history.
    const week = lastWeek(new Date());
    const closed = new Map<string, TargetPeriodRecord>();
    for (const h of history) closed.set(`${h.targetId}:${dayKeyOf(h.endedAt)}`, h);
    const beads: Record<string, Bead[]> = {};
    for (const t of daily) {
      beads[t.id] = week.map((d, i): Bead => {
        if (i === 6) return t.total > 0 ? Math.min(1, t.current / t.total) : 0;
        if (t.createdAt > d.end) return 'none';
        const h = closed.get(`${t.id}:${d.key}`);
        return h?.completed ? 'done' : h && h.done > 0 ? 'part' : 'miss';
      });
    }
    // Each day's share of the daily awrad that existed then.
    const days = week.map((d, i) => {
      const live = daily.filter((t) => beads[t.id][i] !== 'none');
      const met = live.filter((t) => (i === 6 ? isMet(t) : beads[t.id][i] === 'done')).length;
      return { ...d, share: live.length ? met / live.length : null };
    });

    return {
      active,
      ordered,
      pending: ordered.filter((t) => !isMet(t)),
      daily,
      beads,
      days,
      long: ordered
        .filter((t) => cadence(t) !== 'daily')
        .sort((a, b) => Number(isMet(a)) - Number(isMet(b)) || LONG_ORDER.indexOf(cadence(a)) - LONG_ORDER.indexOf(cadence(b))),
      done: targets.filter((t) => t.completedAt).sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0)),
      reps: daily.filter((t) => !QURAN_UNITS.includes(t.unit)).reduce((n, t) => n + t.current + (t.extra ?? 0), 0),
      bestStreak: active.reduce((m, t) => Math.max(m, t.streak ?? 0), 0),
      nafl: active.reduce((n, t) => n + (t.extra ?? 0), 0),
    };
    // `today` re-keys the week at midnight.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targets, history, today]);

  const open = (t: Target) => navigate(`/targets/${t.id}`);
  const create = () => setCreateOpen(true);

  if (targets.length === 0) {
    return (
      <>
        <Card className="p-2">
          <EmptyState
            title="ابدأ وِردك الأول"
            description="مثال: ١٠٠ استغفار كل يوم، أو صفحتان من القرآن يومياً، أو ختم سورة الكهف كل جمعة، مع تذكير لطيف."
            cta={{ label: 'أنشئ وِرداً', onClick: create }}
          />
        </Card>
        <TargetFormModal open={createOpen} onClose={() => setCreateOpen(false)} />
      </>
    );
  }

  const dailyMet = model.daily.filter(isMet).length;

  return (
    <div className="flex flex-col gap-6">
      <HarvestHero model={model} onOpen={open} onCreate={create} />

      {/* ── A broken streak still inside its week ─────────────── */}
      {offers.length > 0 ? (
        <section className="flex flex-col gap-2.5">
          <SectionTitle title="استعد سلسلتك" subtitle="زِد اليوم ويعود الوِرد متصلاً" />
          {offers.map((o) => (
            <OfferCard key={o.key} offer={o} />
          ))}
        </section>
      ) : null}

      {/* ── Today's awrad, as tiles ───────────────────────────── */}
      <section className="flex flex-col gap-3">
        <SectionTitle
          title="أوراد اليوم"
          subtitle={
            model.daily.length
              ? dailyMet === model.daily.length
                ? 'أتممتها كلها، تقبّل الله'
                : `أتممت ${ar(dailyMet)} من ${ar(model.daily.length)} · «+» يسجّل مباشرة`
              : 'لا أوراد يومية بعد'
          }
          action={
            <span className="flex items-center gap-1">
              <Button variant="icon" aria-label="تذكير مخصّص للأوراد" onClick={() => setReminderOpen(true)}>
                <Bell size={17} />
              </Button>
              <Button size="sm" variant="soft" leftIcon={<Plus size={15} />} onClick={create}>
                وِرد جديد
              </Button>
            </span>
          }
        />
        {model.daily.length > 0 ? (
          <div className="grid gap-2.5 md:grid-cols-2 md:[&>*:last-child:nth-child(odd)]:col-span-2">
            {model.daily.map((t) => (
              <WirdTile key={t.id} t={t} beads={model.beads[t.id]} days={model.days} onClick={() => open(t)} />
            ))}
          </div>
        ) : (
          <HapticPressable
            onClick={create}
            className="w-full text-start rounded-[var(--radius-card)] border border-dashed border-teal/30 bg-teal/[0.03] p-4 flex items-center gap-3 hover:bg-teal/5 transition-colors"
          >
            <span className="w-11 h-11 rounded-2xl bg-teal/10 text-teal dark:text-teal-light inline-flex items-center justify-center shrink-0">
              <Plus size={20} />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-bold text-text-primary dark:text-text-on-dark">أضف وِرداً يومياً</span>
              <span className="block text-[11px] text-text-muted text-pretty">استغفار، صلاة على النبي، صفحات من القرآن… يتجدّد كل يوم</span>
            </span>
          </HapticPressable>
        )}
      </section>

      {/* ── Weekly, monthly and one-off awrad ─────────────────── */}
      {model.long.length > 0 ? (
        <section className="flex flex-col gap-3">
          <SectionTitle title="أوراد ممتدة" subtitle="العلامة على الشريط: أين ينبغي أن تكون الآن" />
          <Card className="p-1.5">
            {model.long.map((t, i) => (
              <WirdRow key={t.id} t={t} first={i === 0} onClick={() => open(t)} />
            ))}
          </Card>
        </section>
      ) : null}

      <section className="flex flex-col gap-2.5">
        <SectionTitle title="تقدّمك في الأوراد" />
        <SectionInsights domain="awrad" statsTo="/stats/awrad" />
      </section>

      {model.done.length > 0 ? (
        <section className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => setShowDone((v) => !v)}
            aria-expanded={showDone}
            className="w-full min-h-11 px-1 flex items-center justify-between gap-2 text-start"
          >
            <span className="flex items-center gap-2 text-[15px] font-bold text-text-primary dark:text-text-on-dark">
              <Star8 size={11} className="text-gold shrink-0" />
              أوراد أتممتها
              <span className="font-counter text-sm font-normal text-text-muted">({ar(model.done.length)})</span>
            </span>
            <ChevronDown size={18} className={`text-text-muted transition-transform duration-200 ${showDone ? 'rotate-180' : ''}`} />
          </button>
          {showDone ? (
            <Card className="p-1.5">
              {model.done.map((t, i) => (
                <WirdRow key={t.id} t={t} first={i === 0} onClick={() => open(t)} />
              ))}
            </Card>
          ) : null}
        </section>
      ) : null}

      <TargetFormModal open={createOpen} onClose={() => setCreateOpen(false)} />
      <QuickReminderSheet open={reminderOpen} onClose={() => setReminderOpen(false)} section="targets" defaultTitle="تذكير بأورادي" />
    </div>
  );
}

type DayShare = { key: string; initial: string; share: number | null };

/** «حصاد اليوم»: the bead ring, today's numbers, the week as seven bars, and the next wird. */
function HarvestHero({
  model,
  onOpen,
  onCreate,
}: {
  model: { ordered: Target[]; pending: Target[]; days: DayShare[]; reps: number; bestStreak: number; nafl: number };
  onOpen: (t: Target) => void;
  onCreate: () => void;
}) {
  const { ordered, pending } = model;
  const met = ordered.length - pending.length;
  const allMet = ordered.length > 0 && pending.length === 0;
  const next = pending[0];
  const fullDays = model.days.filter((d) => d.share === 1).length;
  const stats = [
    { v: ar(model.reps), l: 'تكرار اليوم' },
    { v: ar(model.bestStreak), l: 'أطول سلسلة', Icon: Flame },
    { v: `+${ar(model.nafl)}`, l: 'نافلة' },
  ];

  return (
    <Card variant="hero" className="p-5 flex flex-col gap-4">
      <ArchMotif className="absolute -top-6 -end-8 w-40 opacity-15 md:hidden" />
      <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:gap-8">
      <div className="flex items-center gap-4 min-w-0 md:flex-1">
        <BeadRing items={ordered} size={108}>
          {allMet ? (
            <Star8 size={30} className="text-gold-light" />
          ) : (
            <span className="flex flex-col items-center leading-none">
              <span className="font-counter font-bold text-[28px] tabular-nums">
                {ar(met)}
                <span className="text-sm text-on-accent/70">/{ar(ordered.length)}</span>
              </span>
              <span className="text-[10.5px] text-on-accent/75 mt-1">مكتملة</span>
            </span>
          )}
        </BeadRing>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-xs text-on-accent/75">
            <Star8 size={10} className="text-gold-light" />
            حصاد اليوم
          </p>
          <h2 className="mt-1 text-[22px] font-display font-bold text-balance leading-snug">
            {allMet ? 'أتممت أورادك، بارك الله فيك' : `بقي ${wirdCount(pending.length)}`}
          </h2>
          <dl className="mt-2.5 flex flex-wrap gap-x-6 gap-y-2">
            {stats.map(({ v, l, Icon }) => (
              <div key={l} className="min-w-0">
                <dt className="sr-only">{l}</dt>
                <dd className="inline-flex items-center gap-0.5 font-counter text-[16px] font-bold tabular-nums leading-none">
                  {Icon ? <Icon size={13} className="text-gold-light" aria-hidden /> : null}
                  {v}
                </dd>
                <p aria-hidden className="mt-1 text-[10.5px] text-on-accent/70 truncate">
                  {l}
                </p>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {model.days.some((d) => d.share != null) ? (
        <div className="relative rounded-[var(--radius-inner)] bg-on-accent/[0.08] px-3 pt-2.5 pb-2 md:w-[22rem] md:shrink-0">
          <p className="flex items-center justify-between text-[11px] text-on-accent/75">
            <span className="font-bold text-on-accent/90">أسبوعك</span>
            <span className="font-counter">
              {fullDays === 0 ? 'أتمّ يوماً كاملاً' : `${ar(fullDays)} من ٧ أيام كاملة`}
            </span>
          </p>
          <ol className="mt-2 grid grid-cols-7 gap-1.5" aria-label="نسبة الأوراد اليومية المكتملة في آخر سبعة أيام">
            {model.days.map((d, i) => {
              const today = i === 6;
              const share = d.share ?? 0;
              return (
                <li key={d.key} className="flex flex-col items-center gap-1.5" aria-label={`${today ? 'اليوم' : d.initial}: ${d.share == null ? 'لا أوراد' : `${ar(Math.round(share * 100))}٪`}`}>
                  <span
                    className={[
                      'relative w-full max-w-7 h-12 rounded-full overflow-hidden',
                      d.share == null ? 'border border-dashed border-on-accent/25' : 'bg-on-accent/12',
                      today ? 'ring-2 ring-gold-light/80 ring-offset-0' : '',
                    ].join(' ')}
                    aria-hidden
                  >
                    <span
                      className={['absolute inset-x-0 bottom-0 rounded-full transition-[height] duration-500', share >= 1 ? 'bg-gold-light' : 'bg-on-accent/60'].join(' ')}
                      style={{ height: `${d.share == null ? 0 : Math.max(share * 100, share > 0 ? 22 : 0)}%` }}
                    />
                    {share >= 1 ? <Check size={13} strokeWidth={3} className="absolute inset-x-0 mx-auto bottom-1.5 text-[#2a1d05]" /> : null}
                  </span>
                  <span aria-hidden className={['text-[10px] leading-none', today ? 'font-bold text-gold-light' : 'text-on-accent/70'].join(' ')}>
                    {today ? 'اليوم' : d.initial}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      ) : null}
      </div>

      {next ? (
        <button
          type="button"
          onClick={() => onOpen(next)}
          className="relative w-full rounded-[var(--radius-inner)] bg-on-accent/10 ring-1 ring-on-accent/15 p-3 flex items-center gap-3 text-start active:scale-[0.99] transition-transform"
        >
          <span className="w-10 h-10 rounded-xl bg-on-accent/12 inline-flex items-center justify-center shrink-0">
            {(() => {
              const Icon = unitIcon(next.unit);
              return <Icon size={18} aria-hidden />;
            })()}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[10.5px] text-on-accent/70">التالي</span>
            <span className="block text-sm font-bold truncate">{next.title}</span>
            <span className="mt-1.5 block h-1.5 rounded-full bg-on-accent/15 overflow-hidden" aria-hidden>
              <span
                className="block h-full rounded-full bg-gold-light transition-[width] duration-300"
                style={{ width: `${Math.max(pctOf(next), pctOf(next) > 0 ? 3 : 0)}%` }}
              />
            </span>
            <span className="mt-1 block text-[11px] text-on-accent/75 font-counter tabular-nums">
              باقٍ {ar(leftOf(next))} {TARGET_UNIT_LABEL[next.unit]} · ينتهي بعد {remainingTimeAr(next.deadline - Date.now())}
            </span>
          </span>
          <span className="shrink-0 min-h-10 px-3.5 rounded-xl bg-on-accent text-teal-dark text-[13px] font-bold inline-flex items-center gap-0.5 shadow-[var(--shadow-xs)]">
            تابع <ChevronLeft size={15} aria-hidden />
          </span>
        </button>
      ) : allMet ? (
        <button
          type="button"
          onClick={onCreate}
          className="relative self-start min-h-11 px-4 rounded-xl bg-on-accent/10 ring-1 ring-on-accent/20 text-[13px] font-semibold inline-flex items-center gap-1.5"
        >
          <Plus size={15} aria-hidden /> زِد وِرداً جديداً
        </button>
      ) : null}
    </Card>
  );
}

/**
 * The hero's ring, cut into one bead per wird: each bead fills with that
 * wird's progress, gold once met. Past 12 awrad the beads would be slivers, so
 * it becomes one ring of the met share.
 */
function BeadRing({ items, size, children }: { items: Target[]; size: number; children: ReactNode }) {
  const stroke = 7;
  const r = 50 - stroke / 2;
  const n = items.length;
  const beads = n > 12 || n === 0 ? null : items;
  const gap = n > 1 ? 4 : 0;
  const len = beads ? (100 - n * gap) / n : 100;
  const met = items.filter(isMet).length;
  const arc = (dash: number, offset: number, cls: string, key: string) => (
    <circle
      key={key}
      cx="50"
      cy="50"
      r={r}
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap={gap ? 'butt' : 'round'}
      pathLength={100}
      strokeDasharray={`${dash} ${100 - dash}`}
      strokeDashoffset={-offset}
      className={cls}
    />
  );
  return (
    <span className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full -rotate-90" aria-hidden>
        {beads
          ? beads.flatMap((t, i) => {
              const at = i * (len + gap) + gap / 2;
              const p = Math.min(1, t.total > 0 ? t.current / t.total : 0);
              return [
                arc(len, at, 'text-on-accent/15', `t${t.id}`),
                p > 0 ? arc(len * p, at, isMet(t) ? 'text-gold-light' : 'text-on-accent/85', `f${t.id}`) : null,
              ];
            })
          : [arc(100, 0, 'text-on-accent/15', 'track'), n ? arc((met / n) * 100, 0, 'text-gold-light', 'fill') : null]}
      </svg>
      <span className="relative">{children}</span>
    </span>
  );
}

/** Seven beads: the wird's week, today last (its live share as a ring). */
function WeekBeads({ beads, days }: { beads: Bead[]; days: DayShare[] }) {
  const word = (b: Bead) => (typeof b === 'number' ? `${ar(Math.round(b * 100))}٪` : b === 'done' ? 'أتممته' : b === 'part' ? 'بعضه' : b === 'miss' ? 'فاتك' : 'لم يكن');
  return (
    <span
      className="flex items-center gap-1"
      role="img"
      aria-label={`أسبوعه: ${beads.map((b, i) => `${i === 6 ? 'اليوم' : days[i].initial} ${word(b)}`).join('، ')}`}
    >
      {beads.map((b, i) =>
        typeof b === 'number' ? (
          <Ring key={i} value={b} size={13} stroke={22} className={b >= 1 ? 'text-gold' : 'text-teal dark:text-teal-light'} />
        ) : (
          <span
            key={i}
            className={[
              'w-[9px] h-[9px] rounded-full',
              b === 'done'
                ? 'bg-gold'
                : b === 'part'
                  ? 'bg-teal/45 dark:bg-teal-light/45'
                  : b === 'miss'
                    ? 'ring-1 ring-inset ring-text-muted/45'
                    : 'bg-cream-dark/70 dark:bg-dark-surface',
            ].join(' ')}
          />
        ),
      )}
    </span>
  );
}

/** A daily wird as a row: its ring, title, count and week — and «+» to log a step without opening it. */
function WirdTile({ t, beads, days, onClick }: { t: Target; beads: Bead[]; days: DayShare[]; onClick: () => void }) {
  const met = isMet(t);
  const Icon = unitIcon(t.unit);
  const unit = TARGET_UNIT_LABEL[t.unit];
  const extra = t.extra ?? 0;
  const carried = carriedOf(t);
  const streak = t.streak ?? 0;
  const step = quickStep(t);
  const status = met
    ? extra > 0
      ? `اكتمل · نافلة +${ar(extra)}`
      : 'اكتمل اليوم'
    : t.current > 0
      ? `باقٍ ${ar(leftOf(t))}`
      : 'لم تبدأ بعد';

  const quickAdd = () => {
    const finished = bumpWird(t.id, step, { quiet: true });
    useToastStore.getState().push({
      kind: 'success',
      title: finished ? `أتممت «${t.title}»، تقبّل الله` : `+${ar(step)} في «${t.title}»`,
      body: finished ? 'وأي زيادة الآن تُحتسب نافلة' : undefined,
      durationMs: 3200,
      action: { label: 'تراجع', onPress: () => bumpWird(t.id, -step, { quiet: true }) },
    });
  };

  return (
    <div
      className={[
        'flex items-center gap-2 rounded-[var(--radius-card)] p-2 ring-1 shadow-[var(--shadow-sm)]',
        met
          ? 'bg-[image:var(--gradient-gold-soft)] bg-white dark:bg-dark-card ring-gold/30 dark:ring-gold/20'
          : 'bg-white dark:bg-dark-card ring-black/[0.04] dark:ring-white/[0.06]',
      ].join(' ')}
    >
      <HapticPressable
        onClick={onClick}
        aria-label={`${t.title}: ${ar(Math.min(t.current, t.total))} من ${ar(t.total)} ${unit}، ${status}`}
        className="flex-1 min-w-0 flex items-center gap-3 rounded-[var(--radius-inner)] p-1.5 text-start"
      >
        <Ring
          value={t.total > 0 ? t.current / t.total : 0}
          size={54}
          stroke={8}
          className={met ? 'text-gold' : 'text-teal dark:text-teal-light'}
          trackClassName={met ? 'text-gold/15' : 'text-cream-dark dark:text-dark-surface'}
        >
          <span
            className={[
              'w-9 h-9 rounded-full inline-flex items-center justify-center',
              met ? 'bg-gold/15 text-gold-dark dark:text-gold-light' : 'bg-teal/10 text-teal dark:text-teal-light',
            ].join(' ')}
          >
            {met ? <Check size={17} strokeWidth={2.8} /> : <Icon size={17} />}
          </span>
        </Ring>
        <span className="flex-1 min-w-0">
          <span className="flex items-center gap-1.5 min-w-0">
            <span className="truncate text-[15px] font-bold leading-snug text-text-primary dark:text-text-on-dark">{t.title}</span>
            {streak > 0 ? (
              <span className="shrink-0 inline-flex items-center gap-0.5 rounded-md bg-gold/12 px-1.5 py-px text-[11px] font-bold font-counter text-gold-dark dark:text-gold-light">
                <Flame size={11} aria-hidden /> {ar(streak)}
              </span>
            ) : null}
          </span>
          <span className="mt-0.5 flex items-center gap-1.5 min-w-0 text-[12px]">
            <span className="shrink-0 font-counter tabular-nums text-text-secondary dark:text-text-on-dark/75">
              {ar(Math.min(t.current, t.total))} / {ar(t.total)} {unit}
            </span>
            <span aria-hidden className="text-text-muted">·</span>
            <span className={['truncate font-semibold', met ? 'text-gold-dark dark:text-gold-light' : 'text-teal dark:text-teal-light'].join(' ')}>
              {status}
            </span>
          </span>
          <span className="mt-1.5 flex items-center gap-2.5">
            <WeekBeads beads={beads} days={days} />
            {carried > 0 && !met ? (
              <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-warning dark:text-gold-light">
                <Layers size={10} aria-hidden /> مُرحَّل +{ar(carried)}
              </span>
            ) : null}
          </span>
        </span>
      </HapticPressable>
      {/* A sibling, not a child: a button can't nest inside the row's button. */}
      <HapticPressable
        onClick={quickAdd}
        haptic="none"
        aria-label={`أضف ${ar(step)} إلى ${t.title}`}
        className={[
          'shrink-0 min-w-12 h-12 px-2 rounded-2xl inline-flex items-center justify-center font-counter text-[14px] font-bold',
          met ? 'bg-gold/15 text-gold-dark dark:text-gold-light' : 'bg-[image:var(--gradient-teal)] text-on-accent shadow-[var(--shadow-xs)]',
        ].join(' ')}
      >
        <span dir="ltr">+{ar(step)}</span>
      </HapticPressable>
    </div>
  );
}

export function UnitChip({ unit, met = false }: { unit: TargetUnit; met?: boolean }) {
  const Icon = unitIcon(unit);
  return (
    <span
      className={[
        'w-10 h-10 rounded-xl inline-flex items-center justify-center shrink-0',
        met ? 'bg-gold/15 text-gold-dark dark:text-gold-light' : 'bg-teal/10 text-teal dark:text-teal-light',
      ].join(' ')}
    >
      {met ? <Check size={18} strokeWidth={2.8} /> : <Icon size={18} />}
    </span>
  );
}

/** Progress bar; `pace` (0–1) marks where the wird should be by now. */
function Bar({ pct, met, pace, className = '' }: { pct: number; met: boolean; pace?: number; className?: string }) {
  return (
    <span className={['relative block h-2 rounded-full bg-cream-dark/70 dark:bg-dark-surface', className].join(' ')} aria-hidden>
      <span className="absolute inset-0 overflow-hidden rounded-full">
        <span
          className={['block h-full rounded-full transition-[width] duration-300', met ? 'bg-[image:var(--gradient-gold)]' : 'bg-[image:var(--gradient-teal)]'].join(' ')}
          style={{ width: `${Math.max(pct, pct > 0 ? 3 : 0)}%` }}
        />
      </span>
      {pace != null ? (
        <span
          className="absolute -top-1 -bottom-1 w-[3px] rounded-full bg-gold-dark dark:bg-gold-light ring-2 ring-white dark:ring-dark-card"
          style={{ insetInlineStart: `calc(${pace * 100}% - 1.5px)` }}
        />
      ) : null}
    </span>
  );
}

/** A longer (or finished) wird: cadence tag, bar with its pace marker, how much and how long is left. */
function WirdRow({ t, first, onClick }: { t: Target; first: boolean; onClick: () => void }) {
  const pct = pctOf(t);
  const finished = !!t.completedAt;
  const met = isMet(t);
  const cadence = t.recurrence ?? 'none';
  const recurring = cadence !== 'none';
  const extra = t.extra ?? 0;
  const carried = carriedOf(t);
  const unit = TARGET_UNIT_LABEL[t.unit];
  const left = t.deadline - Date.now();
  const pace = finished ? null : paceOf(t, Date.now());

  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        'w-full flex items-center gap-3 px-3 py-3 rounded-[var(--radius-inner)] text-start hover:bg-teal/5 transition-colors',
        first ? '' : 'border-t border-black/[0.04] dark:border-white/[0.05]',
      ].join(' ')}
    >
      <UnitChip unit={t.unit} met={met || finished} />
      <span className="flex-1 min-w-0">
        <span className="flex items-center gap-2">
          <span className="min-w-0 truncate text-sm font-bold text-text-primary dark:text-text-on-dark">{t.title}</span>
          {!finished ? (
            <span className="shrink-0 rounded-md bg-cream-dark/70 dark:bg-dark-surface px-1.5 py-px text-[10px] font-semibold text-text-secondary">
              {CADENCE[cadence]}
            </span>
          ) : null}
          <span
            className={[
              'ms-auto shrink-0 text-xs font-counter font-bold tabular-nums',
              met || finished ? 'text-gold-dark dark:text-gold-light' : 'text-teal dark:text-teal-light',
            ].join(' ')}
          >
            {finished ? 'أتممته' : met ? 'اكتمل' : `${ar(pct)}٪`}
          </span>
        </span>
        {!finished ? <Bar pct={pct} met={met} pace={pace?.at} className="mt-2" /> : null}
        <span className="mt-1.5 flex items-center gap-x-2.5 gap-y-1 text-[11px] text-text-muted flex-wrap">
          <span className="font-counter tabular-nums">
            {ar(Math.min(t.current, t.total))} من {ar(t.total)} {unit}
          </span>
          {pace && t.total >= 3 ? (
            pace.behind > 0 ? (
              <span className="font-semibold text-warning dark:text-gold-light">
                متأخّر {ar(pace.behind)} {unit}
              </span>
            ) : (
              <span className="font-semibold text-teal dark:text-teal-light">على الموعد</span>
            )
          ) : null}
          {!finished ? (
            <span className="inline-flex items-center gap-0.5">
              <Clock size={10} aria-hidden /> {met && recurring ? `يتجدّد بعد ${remainingTimeAr(left)}` : `بعد ${remainingTimeAr(left)}`}
            </span>
          ) : null}
          {extra > 0 ? <span className="font-semibold text-gold-dark dark:text-gold-light">نافلة +{ar(extra)}</span> : null}
          {carried > 0 && !finished ? (
            <span className="inline-flex items-center gap-0.5 font-semibold text-warning dark:text-gold-light">
              <Layers size={10} aria-hidden /> مُرحَّل +{ar(carried)}
            </span>
          ) : null}
          {recurring && (t.streak ?? 0) > 0 ? (
            <span className="inline-flex items-center gap-0.5 font-semibold text-gold-dark dark:text-gold-light">
              <Flame size={11} aria-hidden /> {ar(t.streak ?? 0)}
            </span>
          ) : null}
        </span>
      </span>
      <ChevronLeft size={16} className="text-text-muted shrink-0" aria-hidden />
    </button>
  );
}
