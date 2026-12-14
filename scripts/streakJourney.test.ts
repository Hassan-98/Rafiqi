// sh: npx esbuild scripts/streakJourney.test.ts --bundle --format=esm --platform=node --alias:@=./src '--define:import.meta.env={"DEV":false,"PROD":true,"MODE":"test"}' --outfile=.tmp-test/streakJourney.mjs && node .tmp-test/streakJourney.mjs
import assert from 'node:assert/strict';
import { EASE, FIRST_STEPS, MILESTONES, easeFor, journeyOf, lastBreak, milestoneAt } from '@/services/streakJourney';
import { gendered } from '@/services/mindful';

const day = (d: number) => `2026-12-${String(d).padStart(2, '0')}`;
const now = new Date(2026, 11, 14, 10); // 14 Dec, mid-morning
const run = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => day(from + i));

// ── stages ───────────────────────────────────────────────────────────────
assert.ok(MILESTONES.every((m, i) => i === 0 || m.at > MILESTONES[i - 1].at), 'ascending');
assert.deepEqual(journeyOf(0), { current: 0, reached: null, next: MILESTONES[0], done: 0, total: 3 });
{
  const j = journeyOf(10);
  assert.equal(j.reached?.at, 7);
  assert.equal(j.next?.at, 14);
  assert.deepEqual([j.done, j.total], [3, 7], 'beads since the week, of the beads to two weeks');
}
assert.equal(journeyOf(7).reached?.at, 7, 'the day a stage is reached it is the reached one');
assert.equal(journeyOf(500).next, null, 'past a year: no next stage');
assert.equal(milestoneAt(30)?.title, 'شهر كامل');
assert.equal(milestoneAt(31), undefined);

// ── a break ──────────────────────────────────────────────────────────────
// A 6-day chain ended on the 11th; nothing on the 12th or 13th; today not yet.
assert.deepEqual(lastBreak(run(6, 11), now), { lost: 6, endedOn: day(11), daysSince: 3 });
// Yesterday done → the chain is alive (today is in progress): no break.
assert.equal(lastBreak(run(6, 13), now), null);
// Only today missing so far: not a break yet.
assert.equal(lastBreak(run(6, 13), new Date(2026, 11, 14, 23)), null);
// Started again: a 2-day run after the 6-day chain is still easing it…
assert.equal(lastBreak([...run(3, 8), ...run(12, 13)], now)?.lost, 6);
// …but once the new run reaches the old one, the moment is over.
assert.equal(lastBreak([...run(1, 3), ...run(10, 13)], now), null);
// Too short to ease, or too long ago.
assert.equal(lastBreak(run(9, 10), now), null, 'a 2-day chain');
assert.equal(lastBreak(run(1, 5), now), null, 'ended 9 days ago');
// A bridged (rescued) gap is no break at all.
assert.equal(lastBreak(run(6, 11), now, new Set([day(12), day(13)])), null);
assert.equal(lastBreak([], now), null);

// ── words ────────────────────────────────────────────────────────────────
const texts = [
  ...MILESTONES.flatMap((m) => [m.meaning, m.title]),
  ...EASE.map((e) => e.line),
  ...FIRST_STEPS.flatMap((s) => [s.label, s.hint]),
];
for (const t of texts) {
  for (const g of ['male', 'female', null] as const) {
    const s = gendered(t, g);
    assert.ok(!/[{}|]/.test(s), `no stray template marks: ${s}`);
    assert.ok(!/!/.test(s), `no exclamation marks: ${s}`);
  }
}
for (const { quote } of [...MILESTONES, ...EASE]) {
  assert.ok(quote.ref.trim(), 'every quote has its source');
  if (quote.ayah) {
    assert.match(quote.text, /^﴿.*﴾$/, 'ayah in ornate brackets');
    assert.match(quote.ref, /^\S+: [٠-٩]+$/, '«سورة: رقم»');
  } else {
    assert.match(quote.text, /«.*»/, 'hadith in quotes');
    assert.match(quote.ref, /^(متفق عليه|رواه البخاري|رواه مسلم)$/, 'from the two Sahihs');
  }
}
assert.equal(easeFor(day(14)), easeFor(day(14)), 'stable through the day');
assert.ok(new Set(run(1, 30).map((k) => easeFor(k).line)).size > 3, 'rotates');

console.log('streakJourney: ok');

// the unit under the number agrees with it
{
  const { streakUnit } = await import('@/services/streakJourney');
  assert.deepEqual([1, 2, 3, 10, 11, 100, 103].map((n) => streakUnit(n)), ['يوم متصل', 'يومان متصلان', 'أيام متصلة', 'أيام متصلة', 'يوماً متصلاً', 'يوماً متصلاً', 'أيام متصلة']);
  assert.equal(streakUnit(7, true), 'ليالٍ متصلة');
}
