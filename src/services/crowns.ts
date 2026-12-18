import { addDays, addMonths, format, parseISO, startOfMonth, startOfWeek, subDays } from 'date-fns';
import type { LbRow } from '@/services/leaderboard';
import { toArabicDigits as ar } from '@/utils/arabicFormat';

/**
 * «التيجان» — pure model (tested: scripts/crowns.test.ts). Whoever leads a
 * period ALONE right now wears its crown: «تاج اليوم» (today), «تاج الأسبوع»
 * (Saturday → today), «تاج الشهر» (the 1st → today). It moves the moment the
 * lead is lost and is gone when the period rolls over (`liveCrowns`). Rows come
 * from the `leaderboard()` RPC (leaderboard.ts), which never returns user ids,
 * so a person is `tag` + `name` (+ `isMe`).
 */

export type CrownPeriod = 'day' | 'week' | 'month';
export const CROWN_PERIODS: readonly CrownPeriod[] = ['day', 'week', 'month'];
export type Person = Pick<LbRow, 'name' | 'tag' | 'isMe'>;

export interface Crown {
  /** The period's first day — the crown is void once the running period has another key. */
  key: string;
  who: Person;
  points: number;
  /** The lead over #2, as a share of #2's points (0.25 = 25% ahead). */
  lead: number;
  /** Participants in the period. */
  total: number;
  /** Consecutive periods won, this one included (1 = no streak). */
  streak: number;
}
export type Crowns = Partial<Record<CrownPeriod, Crown>>;
export type CrownKeys = Record<CrownPeriod, string>;

/** A lead of at least this share over #2 earns the flourish. */
export const DOMINANT_LEAD = 0.25;
/** …in a field of at least this many (a lead over one other person is no feat). */
export const FULL_FIELD = 5;

/** The same person on two boards. The 4-digit tag can collide, so the name must match too. */
export const samePerson = (a: Person, b: Person) => (a.isMe && b.isMe) || (a.tag === b.tag && a.name === b.name);

/** #1 of a ranking when they lead alone and at least two compete (a tie crowns no one). */
export function leaderOf(rows: readonly LbRow[]): { row: LbRow; second: number } | null {
  const [a, b] = [...rows].sort((x, y) => y.points - x.points);
  if (!a || !b || a.total < 2 || a.points <= 0 || a.points <= b.points) return null;
  return { row: a, second: b.points };
}

/** A finished period's winner (for streaks), or null. */
export function winnerOf(rows: readonly LbRow[]): Person | null {
  return wonOf(rows)?.who ?? null;
}

/**
 * The crown of a running period. `past` = the winners of the periods before it,
 * newest first (yesterday, the day before…) — the run of the same person is the streak.
 */
export function crownOf(rows: readonly LbRow[], key: string, past: readonly (Person | null)[] = []): Crown | null {
  const l = leaderOf(rows);
  if (!l) return null;
  const who: Person = { name: l.row.name, tag: l.row.tag, isMe: l.row.isMe };
  let streak = 1;
  for (const w of past) {
    if (!w || !samePerson(w, who)) break;
    streak++;
  }
  return { key, who, points: l.row.points, lead: (l.row.points - l.second) / l.second, total: l.row.total, streak };
}

/** Only the crowns of the periods running now (a stale cache over midnight shows nothing). */
export function liveCrowns(c: Crowns, keys: CrownKeys): Crowns {
  const out: Crowns = {};
  for (const p of CROWN_PERIODS) if (c[p] && c[p]!.key === keys[p]) out[p] = c[p];
  return out;
}

// ── a person's emblem ──────────────────────────────────────────────────────
export interface Emblem {
  /** Held crowns, day → month. One combined emblem. */
  periods: CrownPeriod[];
  /** All three: «التاج الكامل». */
  full: boolean;
  /** ≥ 25% ahead of #2 in a full field. */
  dominant: boolean;
  /** The longest run (≥ 2); the higher period wins a tie. */
  streak: { period: CrownPeriod; n: number } | null;
  /** 1 (day) … 6 (all three) — for ordering and tests. */
  weight: number;
}

const WEIGHT: Record<CrownPeriod, number> = { day: 1, week: 2, month: 3 };

export function emblemOf(c: Crowns, who: Person): Emblem | null {
  const held = CROWN_PERIODS.filter((p) => c[p] && samePerson(c[p]!.who, who));
  if (!held.length) return null;
  const crowns = held.map((p) => c[p]!);
  let streak: Emblem['streak'] = null;
  for (const p of held) {
    const n = c[p]!.streak;
    if (n >= 2 && (!streak || n >= streak.n)) streak = { period: p, n };
  }
  return {
    periods: held,
    full: held.length === 3,
    dominant: crowns.some((x) => x.total >= FULL_FIELD && x.lead >= DOMINANT_LEAD),
    streak,
    weight: held.reduce((n, p) => n + WEIGHT[p], 0),
  };
}

/** The highest of the periods held — the crown that is drawn. */
export const topPeriod = (periods: readonly CrownPeriod[]): CrownPeriod =>
  [...CROWN_PERIODS].reverse().find((p) => periods.includes(p)) ?? 'day';

// ── the log: every finished period's #1 ────────────────────────────────────
/** The board opened this day: no period ending before it has a winner. */
export const BOARD_START = '2026-11-14';
/** A finished period can still change this long: late uploads, a wird logged days later (targetsStore.BACKFILL_DAYS). */
export const SETTLE_DAYS = 8;

/** A finished period's #1 as the log keeps it. */
export interface Won {
  who: Person;
  points: number;
  /** Participants. */
  total: number;
  /** Ahead of #2 by this share of #2's points. */
  lead: number;
}
/** `momentKey(period, key)` → that finished period's #1 (null: nobody — a tie, or a field of one). */
export type CrownLog = Record<string, Won | null>;

export function wonOf(rows: readonly LbRow[]): Won | null {
  const l = leaderOf(rows);
  if (!l) return null;
  return { who: { name: l.row.name, tag: l.row.tag, isMe: l.row.isMe }, points: l.row.points, total: l.row.total, lead: (l.row.points - l.second) / l.second };
}

const dk = (d: Date) => format(d, 'yyyy-MM-dd');
/** The key `n` periods from `key` (a period's key is its first day: the day, its Saturday, the 1st). */
export function shiftKey(p: CrownPeriod, key: string, n: number): string {
  const d = parseISO(key);
  return dk(p === 'day' ? addDays(d, n) : p === 'week' ? addDays(d, 7 * n) : addMonths(d, n));
}
/** A period's last day. */
export const lastDayOf = (p: CrownPeriod, key: string) => dk(subDays(parseISO(shiftKey(p, key, 1)), 1));

export interface ClosedPeriod {
  period: CrownPeriod;
  key: string;
  /** Its last day. */
  to: string;
}
/** Every period finished before `today` since the board opened, day → month. */
export function closedPeriods(today: string, start = BOARD_START): ClosedPeriod[] {
  const s = parseISO(start);
  const first: Record<CrownPeriod, string> = { day: start, week: dk(startOfWeek(s, { weekStartsOn: 6 })), month: dk(startOfMonth(s)) };
  return CROWN_PERIODS.flatMap((period) => {
    const out: ClosedPeriod[] = [];
    for (let key = first[period]; lastDayOf(period, key) < today; key = shiftKey(period, key, 1)) out.push({ period, key, to: lastDayOf(period, key) });
    return out;
  });
}
/** The closed periods the log lacks, and — unless already read today — those still settling. */
export function periodsToRead(log: CrownLog, today: string, readToday: boolean): ClosedPeriod[] {
  const settled = dk(subDays(parseISO(today), SETTLE_DAYS));
  return closedPeriods(today).filter((c) => !(momentKey(c.period, c.key) in log) || (!readToday && c.to > settled));
}

/** The winners of the periods before `key`, newest first, as far back as the log reaches (the streaks). */
export function pastWinners(log: CrownLog, p: CrownPeriod, key: string): (Person | null)[] {
  const out: (Person | null)[] = [];
  for (let k = shiftKey(p, key, -1); momentKey(p, k) in log; k = shiftKey(p, k, -1)) out.push(log[momentKey(p, k)]?.who ?? null);
  return out;
}

// ── «خزانة تيجانك»: what is won stays won ─────────────────────────────────
export interface CrownWin {
  period: CrownPeriod;
  key: string;
  won: Won;
}
export interface Vault {
  /** Mine, newest first (a month before the day it closes with). */
  wins: CrownWin[];
  count: Record<CrownPeriod, number>;
  /** The longest run in a row. */
  best: Record<CrownPeriod, number>;
}

export function vaultOf(log: CrownLog): Vault {
  const wins: CrownWin[] = [];
  for (const [id, won] of Object.entries(log)) {
    if (!won?.who.isMe) continue;
    const [period, key] = id.split('|') as [CrownPeriod, string];
    wins.push({ period, key, won });
  }
  wins.sort((a, b) => lastDayOf(b.period, b.key).localeCompare(lastDayOf(a.period, a.key)) || WEIGHT[b.period] - WEIGHT[a.period]);
  const count = { day: 0, week: 0, month: 0 };
  const best = { day: 0, week: 0, month: 0 };
  for (const p of CROWN_PERIODS) {
    const keys = wins.filter((w) => w.period === p).map((w) => w.key).sort();
    count[p] = keys.length;
    let run = 0;
    keys.forEach((k, i) => {
      run = i > 0 && shiftKey(p, keys[i - 1], 1) === k ? run + 1 : 1;
      best[p] = Math.max(best[p], run);
    });
  }
  return { wins, count, best };
}

// ── words ──────────────────────────────────────────────────────────────────
const PERIOD_WORD: Record<CrownPeriod, string> = { day: 'اليوم', week: 'الأسبوع', month: 'الشهر' };

/** «تاج الأسبوع», «تاج اليوم والشهر», «التاج الكامل». */
export function crownTitle(periods: readonly CrownPeriod[]): string {
  if (periods.length === 3) return 'التاج الكامل';
  return `تاج ${periods.map((p) => PERIOD_WORD[p]).join(' و')}`;
}

/** «يومان متتاليان» / «٣ أسابيع متتالية» / «١١ يوماً متتالياً». */
export function streakText(period: CrownPeriod, n: number): string {
  const [two, few, many] =
    period === 'day'
      ? ['يومان متتاليان', 'أيام متتالية', 'يوماً متتالياً']
      : period === 'week'
        ? ['أسبوعان متتاليان', 'أسابيع متتالية', 'أسبوعاً متتالياً']
        : ['شهران متتاليان', 'أشهر متتالية', 'شهراً متتالياً'];
  return n === 2 ? two : `${ar(n)} ${n <= 10 ? few : many}`;
}

/** The tooltip / accessible name: «تاج الأسبوع · ٣ أسابيع متتالية · بفارق واسع». */
export function emblemLabel(e: Emblem): string {
  return [crownTitle(e.periods), e.streak ? streakText(e.streak.period, e.streak.n) : '', e.dominant ? 'بفارق واسع' : '']
    .filter(Boolean)
    .join(' · ');
}

// ── moments ────────────────────────────────────────────────────────────────
export const momentKey = (p: CrownPeriod, key: string) => `${p}|${key}`;

/** My crowns not celebrated yet (each (period, key) once, ever). */
export function newlyWon(c: Crowns, celebrated: readonly string[]): CrownPeriod[] {
  return CROWN_PERIODS.filter((p) => c[p]?.who.isMe && !celebrated.includes(momentKey(p, c[p]!.key)));
}

/** Crowns I held in a period that is still running and hold no longer — a lost lead, not a rollover. */
export function lostSince(prev: Crowns, next: Crowns, keys: CrownKeys): CrownPeriod[] {
  return CROWN_PERIODS.filter((p) => prev[p]?.who.isMe && prev[p]!.key === keys[p] && !next[p]?.who.isMe);
}

// ── «العرش»: the winner of the last FINISHED period reigns over the next ──
/** A throne: last period's #1, held until the period running now closes with someone else on top. */
export interface Throne {
  period: CrownPeriod;
  /** The finished period's key (yesterday, last Saturday, the 1st of last month). */
  key: string;
  won: Won;
  /** Finished periods in a row this person won, this one included. */
  reign: number;
}
export type Reign = Partial<Record<CrownPeriod, Throne>>;

/** Who sits on each throne now: the #1 of the period just before the running one. */
export function reignOf(log: CrownLog, keys: CrownKeys): Reign {
  const out: Reign = {};
  for (const period of CROWN_PERIODS) {
    const key = shiftKey(period, keys[period], -1);
    const won = log[momentKey(period, key)];
    if (!won) continue;
    let reign = 1;
    for (const w of pastWinners(log, period, key)) {
      if (!w || !samePerson(w, won.who)) break;
      reign++;
    }
    out[period] = { period, key, won, reign };
  }
  return out;
}

/** The highest throne I sit on, or null. */
export const myThrone = (r: Reign): CrownPeriod | null => [...CROWN_PERIODS].reverse().find((p) => r[p]?.won.who.isMe) ?? null;

const ROYAL: Record<CrownPeriod, [string, string]> = {
  day: ['فارس اليوم', 'فارسة اليوم'],
  week: ['أمير الأسبوع', 'أميرة الأسبوع'],
  month: ['سلطان الشهر', 'سلطانة الشهر'],
};
/** «سلطان الشهر» / «سلطانة الشهر». */
export const royalTitle = (p: CrownPeriod, female: boolean) => ROYAL[p][female ? 1 : 0];
