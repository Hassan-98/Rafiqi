/**
 * Executable check for «عزائم الأسبوع» (services/fridayIntentions.ts).
 *   npx esbuild scripts/fridayIntentions.test.ts --bundle --format=esm --platform=node --alias:@=./src \
 *     --define:import.meta.env={"DEV":false,"PROD":true,"MODE":"test"} --loader:.woff=empty --loader:.woff2=empty \
 *     --loader:.ttf=empty --loader:.svg=empty --loader:.css=empty --outfile=.tmp-test/fridayIntentions.mjs && node .tmp-test/fridayIntentions.mjs
 */
import assert from 'node:assert/strict';
import { noon, weekOf, type ReviewInput } from '@/services/fridayReview';
import {
  currentIntentions, dueToday, homeState, intentionsOf, nextTarget, overallKept, progressOf, suggestIntentions, verdictOf, type Intention,
} from '@/services/fridayIntentions';

const at = (k: string, h: number) => {
  const d = noon(k);
  d.setHours(h, 0, 0, 0);
  return d;
};
const blank = (): ReviewInput => ({
  gender: 'male',
  prayerLog: {},
  excused: {},
  duha: {},
  qiyam: {},
  events: [],
  dailyProgress: {},
  mushafiDays: {},
  awradHistory: [],
  targets: [],
  sadaqah: [],
  tasks: [],
  silatDays: [],
});
const W = weekOf(noon('2026-11-17')); // Sat 14 → Fri 20
const sunnah = (s: ReviewInput, ...days: string[]) => days.forEach((k) => (s.prayerLog[k] = { fajr: { fard: true, sunnahBefore: true } }));

// ── progress through the week ──
const fs: Intention = { id: 'a', kind: 'fajrSunnah', target: 5, text: 'ركعتا الفجر ٥ أيام' };
const s = blank();
sunnah(s, '2026-11-14', '2026-11-15', '2026-11-16');
let p = progressOf(fs, s, W, at('2026-11-17', 9))!;
assert.deepEqual(p.marks, ['done', 'done', 'done', 'today', 'future', 'future', 'future']);
assert.deepEqual([p.done, p.target, p.left, p.todayDone, p.status], [3, 5, 4, false, 'onTrack']);
// No slack left: 2 done, Wednesday morning, 3 days for 3.
const s2 = blank();
sunnah(s2, '2026-11-14', '2026-11-15');
assert.equal(progressOf(fs, s2, W, at('2026-11-18', 9))!.status, 'atRisk');
assert.equal(progressOf(fs, s2, W, at('2026-11-19', 9))!.status, 'out');
sunnah(s2, '2026-11-16', '2026-11-17', '2026-11-18');
assert.equal(progressOf(fs, s2, W, at('2026-11-18', 9))!.status, 'kept');
assert.equal(progressOf(fs, s2, W, at('2026-11-18', 9))!.todayDone, true);
// A woman's excused days lower the target to the days she could pray.
const s3 = { ...blank(), gender: 'female' as const };
sunnah(s3, '2026-11-14', '2026-11-15', '2026-11-16');
for (const k of ['2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20']) s3.excused[k] = true;
p = progressOf(fs, s3, W, at('2026-11-21', 9))!;
assert.deepEqual([p.done, p.target, verdictOf(p)], [3, 3, 'yes']);
// The user's own words are closed by hand.
assert.equal(progressOf({ id: 'x', text: 'أبرّ والديّ' }, s, W, at('2026-11-17', 9)), null);

// ── verdicts ──
assert.equal(verdictOf({ done: 5, target: 5 }), 'yes');
assert.equal(verdictOf({ done: 3, target: 5 }), 'partly');
assert.equal(verdictOf({ done: 2, target: 5 }), 'no');
assert.equal(overallKept(['yes', 'yes']), 'yes');
assert.equal(overallKept(['yes', 'no']), 'partly');
assert.equal(overallKept(['no', 'no']), 'no');
assert.equal(overallKept([]), undefined);

// ── a step above last week ──
assert.equal(nextTarget('fajrSunnah', 2), 4);
assert.equal(nextTarget('fajrSunnah', 2, 'lazy'), 3);
assert.equal(nextTarget('fajrSunnah', 0), 2);
assert.equal(nextTarget('fajrSunnah', 7), 7);
assert.equal(nextTarget('fast', 0), 1);
assert.equal(nextTarget('fast', 2), 2);
assert.equal(nextTarget('silat', 1), 2);

// ── suggestions: carried first, then the weakest of what the user does, then a small start ──
const s4 = blank();
sunnah(s4, '2026-11-14', '2026-11-15'); // 2 of 7
s4.duha['2026-11-14'] = 2; // 1 of 7 — weaker
for (const k of W.days) s4.prayerLog[k] = { ...s4.prayerLog[k], fajr: { ...s4.prayerLog[k]?.fajr, fard: true } };
const carry: Intention = { id: 'c', text: 'أبرّ والديّ' };
const sug = suggestIntentions(s4, W, { male: true, carry: [carry] });
assert.equal(sug[0].carried, true);
assert.equal(sug[0].intention.text, 'أبرّ والديّ');
assert.notEqual(sug[0].intention.id, 'c'); // a new id: next week's own
const kinds = sug.map((x) => x.intention.kind);
assert.ok(kinds.indexOf('duha') < kinds.indexOf('fajrSunnah'), `weakest first: ${kinds}`);
assert.equal(sug.find((x) => x.intention.kind === 'fajrSunnah')?.intention.target, 4);
assert.ok(kinds.includes('morning') && kinds.includes('quran'), 'starters for what the user does not do yet');
assert.ok(sug.length <= 6);
assert.equal(sug.find((x) => x.intention.kind === 'morning')?.reason, 'بداية صغيرة تدوم عليها');

// ── which intentions run now ──
const x: Intention = { id: 'x', kind: 'duha', target: 3, text: 'صلاة الضحى ٣ أيام' };
const reviews = { '2026-11-13': { intentions: [x], doneAt: 1 } };
assert.deepEqual(currentIntentions(reviews, at('2026-11-17', 9)).list, [x]);
assert.deepEqual(currentIntentions(reviews, at('2026-11-14', 9)).list, [x]); // Saturday starts the new week
assert.deepEqual(currentIntentions(reviews, at('2026-11-13', 9)).list, []);
assert.deepEqual(intentionsOf({ focus: { text: 'أوتر كل ليلة' } }), [{ id: 'focus', text: 'أوتر كل ليلة' }]);

// ── Home ──
assert.equal(homeState(reviews, at('2026-11-17', 9))?.kind, 'week');
assert.equal(homeState({}, at('2026-11-17', 9)), null);
assert.equal(homeState({}, at('2026-11-19', 20))?.kind, 'ready');
assert.equal(homeState({ '2026-11-20': { doneAt: 1 } }, at('2026-11-21', 9))?.kind, 'done');

// ── the one that needs today: at most a day of slack ──
const s5 = blank();
assert.equal(dueToday([x], s5, W, at('2026-11-16', 9)), null); // Monday: 5 days for 3
assert.equal(dueToday([x], s5, W, at('2026-11-17', 9))?.intention.id, 'x'); // Tuesday: 4 for 3, one to spare
assert.equal(dueToday([x], s5, W, at('2026-11-18', 9))?.progress.status, 'atRisk'); // Wednesday: 3 for 3
assert.equal(dueToday([fs], s5, W, at('2026-11-18', 9)), null); // fajr isn't nudged
s5.duha['2026-11-18'] = 2;
assert.equal(dueToday([x], s5, W, at('2026-11-18', 9)), null); // done today

console.log('fridayIntentions: ok');
