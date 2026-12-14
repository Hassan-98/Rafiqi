/**
 * «عزائم الأسبوع» — PURE: what the weekly review asks the user to keep next
 * week, tracked from the logs they already keep. An intention chosen in the
 * review of week W runs through week W+1 (Saturday → Friday); the next review
 * closes it (kept / partly / not) and offers to carry it on.
 * Checked by scripts/fridayIntentions.test.ts.
 */
import { addDays } from 'date-fns';
import { duhaRakaatOf, fardCountOf, rawatibFullOn, rawatibRakaatOf } from '@/store/prayerLogStore';
import { toArabicDigits } from '@/utils/arabicFormat';
import { days, nights, times } from '@/services/insightsEngine';
import { dk, inReviewWindow, indexOf, noon, reviewWeek, shiftWeek, weekOf, type ReviewIndex, type ReviewInput, type Week } from '@/services/fridayReview';
import type { DayTimes } from '@/services/dayAttention';

export type IntentionKind =
  | 'fajrSunnah' | 'rawatib' | 'fard5' | 'fajrJamaah' | 'duha' | 'morning' | 'evening'
  | 'quran' | 'qiyam' | 'fast' | 'awrad' | 'sadaqah' | 'silat';

/** Persisted (synced) on the review that chose it. `kind` absent = the user's own words, closed by hand. */
export interface Intention {
  id: string;
  text: string;
  kind?: IntentionKind;
  /** Days (or times) in the week. */
  target?: number;
}

export type Kept = 'yes' | 'partly' | 'no';

const ar = toArabicDigits;
const daysText = (t: number) => (t >= 7 ? 'كل يوم' : days(t));
const nightsText = (t: number) => (t >= 7 ? 'كل ليلة' : nights(t));

type Mark = 'done' | 'miss' | 'excused';

interface KindDef {
  text: (target: number, male: boolean) => string;
  /** The screen where it is done or logged. */
  to: string;
  /** Prayer-bound: a woman's excused day neither counts nor fails. */
  prayer?: boolean;
  /** Once-or-twice-a-week deeds: suggested by count, not as a daily habit. */
  weekly?: { min: number; max: number };
  doneOn: (s: ReviewInput, ix: ReviewIndex, day: string) => boolean;
}

export const KINDS: Record<IntentionKind, KindDef> = {
  fajrSunnah: { text: (t) => `ركعتا الفجر ${daysText(t)}`, to: '/module/prayers', prayer: true, doneOn: (s, _ix, k) => !!s.prayerLog[k]?.fajr?.sunnahBefore },
  rawatib: {
    text: (t) => `السنن الرواتب كاملة ${daysText(t)}`,
    to: '/module/prayers',
    prayer: true,
    doneOn: (s, ix, k) => rawatibFullOn(k, ix.male) > 0 && rawatibRakaatOf(s.prayerLog[k], k, ix.male) >= rawatibFullOn(k, ix.male),
  },
  fard5: { text: (t) => `الصلوات الخمس كلها ${daysText(t)}`, to: '/module/prayers', prayer: true, doneOn: (s, _ix, k) => fardCountOf(s.prayerLog[k]) === 5 },
  fajrJamaah: {
    text: (t, male) => (male ? `الفجر في المسجد ${daysText(t)}` : `الفجر أول وقتها ${daysText(t)}`),
    to: '/module/prayers',
    prayer: true,
    doneOn: (s, ix, k) => !!(ix.male ? s.prayerLog[k]?.fajr?.mosque : s.prayerLog[k]?.fajr?.onTime),
  },
  duha: { text: (t) => `صلاة الضحى ${daysText(t)}`, to: '/module/prayers', prayer: true, doneOn: (s, _ix, k) => duhaRakaatOf(s.duha[k]) > 0 },
  morning: { text: (t) => `أذكار الصباح ${daysText(t)}`, to: '/adhkar', doneOn: (_s, ix, k) => !!ix.dhikr.get('morning')?.has(k) },
  evening: { text: (t) => `أذكار المساء ${daysText(t)}`, to: '/adhkar', doneOn: (_s, ix, k) => !!ix.dhikr.get('evening')?.has(k) },
  quran: { text: (t) => `وِرد من القرآن ${daysText(t)}`, to: '/quran', doneOn: (s, _ix, k) => (s.mushafiDays[k]?.length ?? 0) > 0 },
  qiyam: { text: (t) => `قيام الليل ${nightsText(t)}`, to: '/targets?tab=qiyam', prayer: true, weekly: { min: 1, max: 7 }, doneOn: (s, _ix, k) => !!s.qiyam[k] },
  fast: {
    text: (t) => (t >= 2 ? 'صيام الاثنين والخميس' : 'صيام الاثنين أو الخميس'),
    to: '/targets?tab=fasting',
    weekly: { min: 1, max: 2 },
    doneOn: (_s, ix, k) => ix.fastDays.has(k),
  },
  awrad: {
    text: (t) => `إتمام أورادي ${daysText(t)}`,
    to: '/targets',
    doneOn: (_s, ix, k) => {
      const a = ix.awrad.get(k);
      return !!a && a.total > 0 && a.done >= a.total;
    },
  },
  sadaqah: { text: () => 'صدقة هذا الأسبوع ولو قليلة', to: '/sadaqah', weekly: { min: 1, max: 1 }, doneOn: (_s, ix, k) => ix.sadaqahDays.has(k) },
  silat: { text: (t) => `صلة رحمي ${times(t)} هذا الأسبوع`, to: '/study?tab=silat', weekly: { min: 1, max: 3 }, doneOn: (s, _ix, k) => !!s.silatDays?.includes(k) },
};

export type IntentionInput = ReviewInput;

export function markOn(kind: IntentionKind, s: IntentionInput, ix: ReviewIndex, day: string): Mark {
  const def = KINDS[kind];
  if (def.prayer && s.excused[day]) return 'excused';
  return def.doneOn(s, ix, day) ? 'done' : 'miss';
}

// ── progress through the running week ────────────────────────────────────
export type DayMark = Mark | 'today' | 'future';

export interface IntentionProgress {
  done: number;
  /** The target, less the days a woman was excused (never more than the open days). */
  target: number;
  /** Saturday → Friday. */
  marks: DayMark[];
  /** Days still ahead, today included while it isn't done. */
  left: number;
  todayDone: boolean;
  /** kept = reached; atRisk = no slack left; out = can't be reached this week. */
  status: 'kept' | 'onTrack' | 'atRisk' | 'out';
}

/** `i` through week `w`, as of `now` (a past week is read whole). Manual intentions → null. */
export function progressOf(i: Intention, s: IntentionInput, w: Week, now: Date, ix: ReviewIndex = indexOf(s)): IntentionProgress | null {
  if (!i.kind || !KINDS[i.kind]) return null;
  const today = dk(now);
  let done = 0;
  let open = 0;
  let todayDone = false;
  const marks = w.days.map((k): DayMark => {
    if (k > today) {
      open++;
      return 'future';
    }
    const m = markOn(i.kind!, s, ix, k);
    if (m !== 'excused') open++;
    if (m === 'done') done++;
    if (k === today) {
      todayDone = m === 'done';
      return m === 'miss' ? 'today' : m;
    }
    return m;
  });
  const target = Math.min(i.target ?? 1, open);
  const left = marks.filter((m) => m === 'future' || m === 'today').length;
  const need = target - done;
  const status = need <= 0 ? 'kept' : need > left ? 'out' : need === left ? 'atRisk' : 'onTrack';
  return { done, target, marks, left, todayDone, status };
}

/** The closing verdict of a finished week. */
export const verdictOf = (p: Pick<IntentionProgress, 'done' | 'target'>): Kept =>
  p.done >= p.target ? 'yes' : p.done >= Math.ceil(p.target / 2) ? 'partly' : 'no';

/** One word for several intentions: all kept → yes, none even partly → no. */
export function overallKept(outcomes: readonly Kept[]): Kept | undefined {
  if (!outcomes.length) return undefined;
  if (outcomes.every((k) => k === 'yes')) return 'yes';
  return outcomes.some((k) => k !== 'no') ? 'partly' : 'no';
}

// ── which week's intentions are running ──────────────────────────────────
type Reviews = Record<string, { intentions?: Intention[]; focus?: { text: string } } | undefined>;

/** A review's intentions; an older review's single «focus» reads as one of the user's own. */
export function intentionsOf(r: Reviews[string]): Intention[] {
  if (r?.intentions?.length) return r.intentions;
  return r?.focus?.text ? [{ id: 'focus', text: r.focus.text }] : [];
}

/** The week running at `now` and the intentions chosen for it (in the review of the week before). */
export function currentIntentions(reviews: Reviews, now: Date): { week: Week; list: Intention[] } {
  const week = weekOf(now);
  return { week, list: intentionsOf(reviews[shiftWeek(week, -1).id]) };
}

// ── suggestions for next week ────────────────────────────────────────────
export interface Suggestion {
  intention: Intention;
  /** «الأسبوع الماضي: يومان من ٧». */
  reason: string;
  carried?: boolean;
}

/** Why the user slipped (asked once in the review); it softens the next step up. */
export type SlipCause = 'busy' | 'sleep' | 'forgot' | 'lazy' | 'travel' | 'plan';

const ORDER: IntentionKind[] = ['fard5', 'fajrJamaah', 'fajrSunnah', 'morning', 'evening', 'rawatib', 'quran', 'duha', 'qiyam', 'awrad', 'silat', 'fast', 'sadaqah'];
/** Small first steps for what the user doesn't do yet. */
const STARTERS: IntentionKind[] = ['fajrSunnah', 'morning', 'quran'];

/** How many of `days` the kind was done (excused days left out of both sides). */
function countOn(kind: IntentionKind, s: IntentionInput, ix: ReviewIndex, keys: string[]): { done: number; open: number } {
  let done = 0;
  let open = 0;
  for (const k of keys) {
    const m = markOn(kind, s, ix, k);
    if (m !== 'excused') open++;
    if (m === 'done') done++;
  }
  return { done, open };
}

/** A step above last week, never a leap: +2 days (+1 after fatigue, travel or illness). */
export function nextTarget(kind: IntentionKind, prev: number, cause?: SlipCause): number {
  const w = KINDS[kind].weekly;
  if (w) return Math.max(w.min, Math.min(w.max, prev + 1));
  const step = cause === 'lazy' || cause === 'travel' ? 1 : 2;
  return Math.max(2, Math.min(7, prev + step));
}

export const newId = () => `i${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;

/**
 * Up to `max` suggestions for the week after `week`: last week's unkept
 * intentions to carry on first, then the weakest of what the user already
 * does (each a step above what they managed), then a small first step in
 * what they don't do yet.
 */
export function suggestIntentions(
  s: IntentionInput,
  week: Week,
  opts: { male: boolean; cause?: SlipCause; carry?: Intention[]; max?: number },
): Suggestion[] {
  const ix = indexOf(s);
  const max = opts.max ?? 6;
  const out: Suggestion[] = (opts.carry ?? []).map((i) => ({ intention: { ...i, id: newId() }, reason: 'تكمل عليه من الأسبوع الماضي', carried: true }));
  const taken = new Set(out.map((x) => x.intention.kind).filter(Boolean));
  const back = Array.from({ length: 28 }, (_, i) => dk(addDays(noon(week.to), -i)));
  const scored = ORDER.filter((k) => !taken.has(k)).map((kind) => {
    const c = countOn(kind, s, ix, week.days);
    const tracked = countOn(kind, s, ix, back).done > 0;
    const w = KINDS[kind].weekly;
    const share = c.open ? c.done / (w ? Math.min(w.max, c.open) : c.open) : 1;
    return { kind, ...c, tracked, share };
  });
  // What the user does, weakest first — but one already kept every day needs no intention.
  const weak = scored.filter((x) => x.tracked && x.share < 1).sort((a, b) => a.share - b.share);
  const starters = scored.filter((x) => !x.tracked && STARTERS.includes(x.kind));
  for (const x of [...weak, ...starters]) {
    if (out.length >= max) break;
    const target = nextTarget(x.kind, x.done, opts.cause);
    const reason = !x.tracked
      ? 'بداية صغيرة تدوم عليها'
      : x.done === 0
        ? 'غاب الأسبوع الماضي'
        : `الأسبوع الماضي: ${KINDS[x.kind].weekly ? times(x.done) : days(x.done)}`;
    out.push({ intention: { id: newId(), kind: x.kind, target, text: KINDS[x.kind].text(target, opts.male) }, reason });
  }
  return out;
}

/** «٤ من ٥» */
export const progressText = (p: Pick<IntentionProgress, 'done' | 'target'>) => `${ar(p.done)} من ${ar(p.target)}`;

/** Where an intention is done (the user's own → the review). */
export const routeOf = (i: Intention) => (i.kind && KINDS[i.kind] ? KINDS[i.kind].to : '/friday-review');

// ── Home, «يحتاج انتباهك» and the companion ──────────────────────────────
type ReviewState = Record<string, { doneAt?: number; intentions?: Intention[]; focus?: { text: string } } | undefined>;

/**
 * Home: from Thursday evening through Saturday the review (ready / done);
 * the rest of the week, the intentions running this week. Null = nothing to show.
 */
export function homeState(
  reviews: ReviewState,
  now: Date,
): { kind: 'ready' | 'done'; week: Week; running: { week: Week; list: Intention[] } } | { kind: 'week'; running: { week: Week; list: Intention[] } } | null {
  const running = currentIntentions(reviews, now);
  if (inReviewWindow(now)) {
    const w = reviewWeek(now);
    return { kind: reviews[w.id]?.doneAt ? 'done' : 'ready', week: w, running };
  }
  return running.list.length ? { kind: 'week', running } : null;
}

/** Fajr is gone before any useful nudge; Home's card shows those. */
const NO_NUDGE = new Set<IntentionKind>(['fajrSunnah', 'fajrJamaah']);

/**
 * The tracked intention that needs today most: not done yet today, still
 * reachable, with at most one day of slack left (the least slack first).
 */
export function dueToday(list: readonly Intention[], s: IntentionInput, week: Week, now: Date): { intention: Intention; progress: IntentionProgress } | null {
  const ix = indexOf(s);
  let best: { intention: Intention; progress: IntentionProgress; slack: number } | null = null;
  for (const i of list) {
    const p = i.kind && !NO_NUDGE.has(i.kind) ? progressOf(i, s, week, now, ix) : null;
    if (!p || p.todayDone || p.status === 'kept' || p.status === 'out' || !p.marks.includes('today')) continue;
    const slack = p.left - (p.target - p.done);
    if (slack <= 1 && (!best || slack < best.slack)) best = { intention: i, progress: p, slack };
  }
  return best && { intention: best.intention, progress: best.progress };
}

/** When the companion reminds of an intention today: before its time passes. */
export function nudgeTime(kind: IntentionKind, day: Date, t: DayTimes | null): Date {
  const at = (d: Date | undefined, min: number, h: number) => {
    if (d) return new Date(d.getTime() + min * 60_000);
    const x = new Date(day);
    x.setHours(h, 0, 0, 0);
    return x;
  };
  switch (kind) {
    case 'morning':
      return at(t?.fajr, 45, 7);
    case 'duha':
      return at(t?.sunrise, 60, 9);
    case 'fard5':
    case 'rawatib':
      return at(t?.dhuhr, 20, 13);
    case 'qiyam':
      return at(t?.isha, 60, 22);
    default:
      return at(t?.asr, 45, 17);
  }
}
