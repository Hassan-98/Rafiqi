/**
 * Executable check for «التيجان» (services/crowns.ts).
 *   npx esbuild scripts/crowns.test.ts --bundle --format=esm --platform=node --alias:@=./src \
 *     --outfile=.tmp-test/crowns.mjs "--define:import.meta.env={}" && node .tmp-test/crowns.mjs
 */
import assert from 'node:assert/strict';
import type { LbRow } from '@/services/leaderboard';
import {
  crownOf,
  crownTitle,
  emblemLabel,
  emblemOf,
  leaderOf,
  liveCrowns,
  lostSince,
  momentKey,
  myThrone,
  reignOf,
  royalTitle,
  newlyWon,
  samePerson,
  streakText,
  winnerOf,
  closedPeriods,
  lastDayOf,
  pastWinners,
  periodsToRead,
  shiftKey,
  topPeriod,
  vaultOf,
  wonOf,
  type ClosedPeriod,
  type CrownKeys,
  type CrownLog,
  type Crowns,
  type Won,
} from '@/services/crowns';

const row = (rank: number, points: number, name: string | null, tag: number, total: number, isMe = false): LbRow => ({ rank, points, name, tag, isMe, total });
const KEYS: CrownKeys = { day: '2026-11-18', week: '2026-11-15', month: '2026-11-01' };
const sara = { name: 'سارة', tag: 4217, isMe: false };
const me = { name: 'عبد الله', tag: 7731, isMe: true };

// ── leader: alone at the top, with someone to lead ──
assert.equal(leaderOf([row(1, 120, 'سارة', 4217, 1)]), null, 'one participant: no crown');
assert.equal(leaderOf([row(1, 90, 'سارة', 4217, 6), row(1, 90, 'خالد', 4528, 6)]), null, 'a tie for first crowns no one');
assert.equal(leaderOf([]), null);
const l = leaderOf([row(2, 80, 'خالد', 4528, 6), row(1, 100, 'سارة', 4217, 6), row(9, 20, 'عبد الله', 7731, 6, true)]);
assert.equal(l?.row.name, 'سارة', 'the top row, whatever the order');
assert.equal(l?.second, 80);

// ── margin, field size, dominance ──
const board = (p1: number, p2: number, total: number) => [row(1, p1, 'سارة', 4217, total), row(2, p2, 'خالد', 4528, total)];
const c1 = crownOf(board(125, 100, 30), KEYS.week)!;
assert.equal(c1.lead, 0.25);
assert.equal(c1.streak, 1);
assert.equal(emblemOf({ week: c1 }, sara)!.dominant, true, '25% ahead = dominant');
assert.equal(emblemOf({ week: crownOf(board(124, 100, 30), KEYS.week)! }, sara)!.dominant, false, '24% is not');
const small = crownOf(board(300, 100, 3), KEYS.week)!;
assert.equal(emblemOf({ week: small }, sara)!.dominant, false, 'no flourish in a tiny field');
assert.equal(emblemOf({ week: crownOf(board(130, 100, 5), KEYS.week)! }, sara)!.dominant, true, 'five is a full field');
assert.equal(crownOf(board(130, 100, 1), KEYS.week), null, 'fewer than 2 participants: no crown');

// ── streaks: consecutive past wins of the same person, newest first ──
const s3 = crownOf(board(130, 100, 20), KEYS.day, [sara, { ...sara }, { name: 'خالد', tag: 4528, isMe: false }, sara])!;
assert.equal(s3.streak, 3, 'today + yesterday + the day before; the run stops at someone else');
assert.equal(crownOf(board(130, 100, 20), KEYS.day, [null, sara])!.streak, 1, 'a day without a winner breaks the run');
assert.equal(crownOf(board(130, 100, 20), KEYS.day, [{ ...sara, tag: 9999 }])!.streak, 1, 'same name, other tag: someone else');
assert.equal(crownOf(board(130, 100, 20), KEYS.day, [{ ...sara, name: 'سارة م' }])!.streak, 1, 'tag collision: the name must match too');
const mine = crownOf([row(1, 200, 'عبد الله', 7731, 9, true), row(2, 50, 'سارة', 4217, 9)], KEYS.day, [{ name: 'عبدالله', tag: 7731, isMe: true }])!;
assert.equal(mine.streak, 2, 'my own rows match through isMe even after a rename');
assert.equal(samePerson(sara, { ...sara }), true);
assert.equal(winnerOf(board(90, 90, 4)), null, 'a tied day has no winner');
assert.deepEqual(winnerOf(board(91, 90, 4)), sara);

// ── combos and the combined emblem ──
const day = crownOf(board(120, 100, 20), KEYS.day, [sara, sara])!; // ×3 days, 20% ahead
const week = crownOf(board(110, 100, 20), KEYS.week, [sara])!; // ×2 weeks
const monthKhalid = crownOf([row(1, 900, 'خالد', 4528, 40), row(2, 800, 'سارة', 4217, 40)], KEYS.month)!;
const all: Crowns = { day, week, month: monthKhalid };
const eSara = emblemOf(all, sara)!;
assert.deepEqual(eSara.periods, ['day', 'week']);
assert.equal(eSara.full, false);
assert.equal(eSara.weight, 3);
assert.deepEqual(eSara.streak, { period: 'day', n: 3 }, 'the longest run');
assert.equal(eSara.dominant, false, 'neither lead reaches 25%');
assert.deepEqual(emblemOf(all, { name: 'خالد', tag: 4528, isMe: false })!.periods, ['month']);
assert.equal(emblemOf(all, me), null, 'no crown, no emblem');
const full = emblemOf({ day, week, month: crownOf(board(500, 300, 40), KEYS.month)! }, sara)!;
assert.equal(full.full, true);
assert.equal(full.weight, 6);
assert.equal(full.dominant, true, 'the month lead is 67%');
assert.deepEqual(
  emblemOf({ day: crownOf(board(130, 100, 20), KEYS.day, [sara])!, week: crownOf(board(130, 100, 20), KEYS.week, [sara])! }, sara)!.streak,
  { period: 'week', n: 2 },
  'equal runs: the higher period',
);

// ── words ──
assert.equal(crownTitle(['week']), 'تاج الأسبوع');
assert.equal(crownTitle(['day', 'month']), 'تاج اليوم والشهر');
assert.equal(crownTitle(['day', 'week', 'month']), 'التاج الكامل');
assert.equal(streakText('day', 2), 'يومان متتاليان');
assert.equal(streakText('week', 3), '٣ أسابيع متتالية');
assert.equal(streakText('day', 11), '١١ يوماً متتالياً');
assert.equal(emblemLabel(eSara), 'تاج اليوم والأسبوع · ٣ أيام متتالية');
assert.equal(emblemLabel(full), 'التاج الكامل · ٣ أيام متتالية · بفارق واسع');

// ── a crown vanishes when the period rolls over ──
const held: Crowns = { day, week, month: monthKhalid };
assert.deepEqual(Object.keys(liveCrowns(held, KEYS)), ['day', 'week', 'month']);
const tomorrow = { ...KEYS, day: '2026-11-19' };
assert.deepEqual(Object.keys(liveCrowns(held, tomorrow)), ['week', 'month'], 'midnight: the day crown is gone');
assert.deepEqual(Object.keys(liveCrowns(held, { day: '2026-12-01', week: '2026-11-29', month: '2026-12-01' })), [], 'new month: all gone');
assert.equal(emblemOf(liveCrowns(held, tomorrow), sara)!.periods.join(), 'week');

// ── …and the moment the lead is lost ──
const myDay = crownOf([row(1, 150, 'عبد الله', 7731, 12, true), row(2, 140, 'سارة', 4217, 12)], KEYS.day)!;
const overtaken = crownOf([row(1, 160, 'سارة', 4217, 12), row(2, 150, 'عبد الله', 7731, 12, true)], KEYS.day)!;
assert.ok(emblemOf({ day: myDay }, me));
assert.equal(emblemOf({ day: overtaken }, me), null, 'overtaken: the crown moved');
assert.ok(emblemOf({ day: overtaken }, sara));
assert.deepEqual(lostSince({ day: myDay }, { day: overtaken }, KEYS), ['day']);
assert.deepEqual(lostSince({ day: myDay }, {}, KEYS), ['day'], 'caught up to a tie: lost too');
assert.deepEqual(lostSince({ day: myDay }, { day: myDay }, KEYS), []);
assert.deepEqual(lostSince({ day: myDay }, { day: overtaken }, tomorrow), [], 'a rollover is not a loss');
assert.deepEqual(lostSince({ day: overtaken }, {}, KEYS), [], 'never held');

// ── celebrate each (period, key) once ──
const myWeek = crownOf([row(1, 900, 'عبد الله', 7731, 30, true), row(2, 600, 'سارة', 4217, 30)], KEYS.week)!;
assert.deepEqual(newlyWon({ day: myDay, week: myWeek }, []), ['day', 'week']);
assert.deepEqual(newlyWon({ day: myDay, week: myWeek }, [momentKey('day', KEYS.day)]), ['week']);
assert.deepEqual(newlyWon({ day: myDay }, [`lost|${momentKey('day', KEYS.day)}`]), ['day'], 'a lost note is not a celebration');
assert.deepEqual(newlyWon({ day: { ...myDay, key: '2026-11-19' } }, [momentKey('day', KEYS.day)]), ['day'], 'a new day, a new moment');
assert.deepEqual(newlyWon({ day: overtaken }, []), [], 'only my crowns');

// ── the drawn crown is the highest held ──
assert.equal(topPeriod(['day']), 'day');
assert.equal(topPeriod(['day', 'week']), 'week');
assert.equal(topPeriod(['month', 'day']), 'month', 'whatever the order');

// ── the log: which finished periods to read ──
assert.equal(shiftKey('week', '2026-11-28', 1), '2026-12-05');
assert.equal(shiftKey('month', '2026-11-01', -1), '2026-10-01');
assert.equal(lastDayOf('week', '2026-11-28'), '2026-12-04', 'Saturday → Friday');
assert.equal(lastDayOf('month', '2026-11-01'), '2026-11-30');
const closed = closedPeriods('2026-12-03');
const ids = (cs: ClosedPeriod[]) => cs.map((c) => momentKey(c.period, c.key));
assert.equal(closed.filter((c) => c.period === 'day').length, 19, '14 Nov → 2 Dec');
assert.deepEqual(ids(closed.filter((c) => c.period !== 'day')), ['week|2026-11-14', 'week|2026-11-21', 'month|2026-11-01'], 'the running week and month are not closed');
const nov: CrownLog = Object.fromEntries(ids(closed).map((id) => [id, null]));
assert.deepEqual(periodsToRead(nov, '2026-12-03', true), [], 'all read today: nothing');
assert.deepEqual(
  ids(periodsToRead(nov, '2026-12-03', false)),
  ['day|2026-11-26', 'day|2026-11-27', 'day|2026-11-28', 'day|2026-11-29', 'day|2026-11-30', 'day|2026-12-01', 'day|2026-12-02', 'week|2026-11-21', 'month|2026-11-01'],
  'a new day: only what still settles (ended after 25 Nov)',
);
assert.deepEqual(ids(periodsToRead({}, '2026-11-16', true)), ['day|2026-11-14', 'day|2026-11-15'], 'a fresh log reads everything closed');

// ── streaks from the log, any length, the month's too ──
const won = (who: typeof sara | typeof me, points = 200, total = 2): Won => ({ who, points, total, lead: 0.2 });
const log: CrownLog = {
  'day|2026-11-28': won(me),
  'day|2026-11-29': won(me),
  'day|2026-11-30': null,
  'day|2026-12-01': won(me, 310),
  'day|2026-12-02': won(me, 280),
  'day|2026-11-27': won(sara),
  'week|2026-11-14': won(me, 1200),
  'week|2026-11-21': won(me, 1500),
  'month|2026-11-01': won(me, 6000),
  'month|2026-10-01': won(sara),
};
assert.deepEqual(pastWinners(log, 'day', '2026-12-03'), [me, me, null, me, me, sara], 'back to where the log ends (26 Nov)');
assert.equal(crownOf([row(1, 90, 'عبد الله', 7731, 2, true), row(2, 40, 'سارة', 4217, 2)], '2026-12-03', pastWinners(log, 'day', '2026-12-03'))!.streak, 3);
assert.equal(crownOf([row(1, 900, 'عبد الله', 7731, 2, true), row(2, 40, 'سارة', 4217, 2)], '2026-12-01', pastWinners(log, 'month', '2026-12-01'))!.streak, 2, 'the month keeps a run now');

// ── «خزانة تيجانك»: what is won stays ──
const v = vaultOf(log);
assert.deepEqual(v.count, { day: 4, week: 2, month: 1 }, 'only mine, the null day and سارة excluded');
assert.deepEqual(v.best, { day: 2, week: 2, month: 1 }, 'a gap (30 Nov) splits the run');
assert.deepEqual(
  v.wins.map((w) => momentKey(w.period, w.key)),
  ['day|2026-12-02', 'day|2026-12-01', 'month|2026-11-01', 'day|2026-11-29', 'day|2026-11-28', 'week|2026-11-21', 'week|2026-11-14'],
  'newest first; November before its last day',
);
assert.equal(vaultOf({}).wins.length, 0);
assert.deepEqual(wonOf([row(1, 150, 'سارة', 4217, 4), row(2, 100, 'خالد', 4528, 4)]), { who: sara, points: 150, total: 4, lead: 0.5 });

// ── «العرش»: last finished period's #1, with the run behind it ──
const r = reignOf(log, { day: '2026-12-03', week: '2026-11-28', month: '2026-12-01' });
assert.equal(r.day?.key, '2026-12-02', 'yesterday reigns today');
assert.equal(r.day?.reign, 2, '1 and 2 Dec in a row; the empty 30 Nov ends it');
assert.equal(r.week?.key, '2026-11-21');
assert.equal(r.week?.reign, 2);
assert.equal(r.month?.reign, 1, 'سارة won October');
assert.equal(myThrone(r), 'month', 'the highest throne');
const r2 = reignOf(log, { day: '2026-12-01', week: '2026-12-05', month: '2026-11-01' });
assert.equal(r2.day, undefined, 'a tie (30 Nov) leaves the throne empty');
assert.equal(r2.week, undefined, 'last week not in the log yet');
assert.equal(r2.month?.won.who, sara);
assert.equal(myThrone(r2), null, 'sara reigns: no attire for me');
assert.equal(royalTitle('month', true), 'سلطانة الشهر');
assert.equal(royalTitle('day', false), 'فارس اليوم');

console.log('crowns: all assertions passed');
