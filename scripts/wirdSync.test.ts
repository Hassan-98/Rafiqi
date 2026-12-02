/**
 * Executable check: a stale device (the desktop) closes yesterday's wird it never
 * saw done, while the phone closed it complete with a big نافلة (owner 2026-12-02:
 * «اكمل اوراد الامس بنافلة كبيرة… عند فتح التطبيق على الكومبيوتر تم إزالة كل ما تم بالامس»).
 * Yesterday's record, the chain and today's goal must come out as the phone saw them.
 *
 * Run: npx esbuild scripts/wirdSync.test.ts --bundle --format=esm --platform=node
 *        --alias:@=./src --outfile=.tmp-test/wirdSync.test.mjs "--define:import.meta.env={}"
 *        --loader:.woff2=empty --loader:.woff=empty --loader:.css=empty --loader:.ttf=empty --loader:.svg=empty
 *        --alias:@capacitor/local-notifications=./scripts/fakes/localNotifications.ts
 *      node .tmp-test/wirdSync.test.mjs
 */
import assert from 'node:assert/strict';
import { mergeSyncedValue } from '@/services/syncMerge';
import type { Target, TargetPeriodRecord } from '@/store/targetsStore';

// persist() needs a storage before the store is created.
const mem = new Map<string, string>();
// defineProperty: newer Node ships its own (file-less, unusable) localStorage getter.
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  },
});
const g = globalThis as Record<string, unknown>;
const bus = new EventTarget();
g.window = g;
g.addEventListener = bus.addEventListener.bind(bus);
g.document = { visibilityState: 'visible', addEventListener() {} };
const { useTargetsStore } = await import('@/store/targetsStore');

const NOV30 = Date.parse('2026-11-30T21:59:59.999Z');
const DEC1 = Date.parse('2026-12-01T21:59:59.999Z');
const DEC2 = Date.parse('2026-12-02T21:59:59.999Z');

const rec = (endedAt: number, done: number, extra = 0, goal = 300): TargetPeriodRecord => ({
  targetId: 'salah', title: 'ورد الصلاة على النبي', unit: 'dhikr', endedAt, goal, base: 300, done, extra, completed: done >= goal,
});
const wird = (p: Partial<Target>): Target => ({
  id: 'salah', title: 'ورد الصلاة على النبي', unit: 'dhikr', total: 300, baseTotal: 300, current: 0, createdAt: 0,
  deadline: DEC2, intervalMinutes: 60, reminderEnabled: false, recurrence: 'daily', carryOver: true, ...p,
});
const raw = (targets: Target[], history: TargetPeriodRecord[]) => JSON.stringify({ state: { targets, history }, version: 1 });

// The desktop closed Dec 1 from its morning copy: nothing done → chain 0, an offer, 300 carried.
const desktop = raw(
  [wird({ total: 600, streak: 0, rescue: { lost: 64, step: 1 } })],
  [rec(DEC1, 0), rec(NOV30, 300)],
);
// The phone closed it complete, 810 beyond the goal.
const phone = raw([wird({ streak: 65 })], [rec(DEC1, 300, 810), rec(NOV30, 300)]);

for (const [name, l, r] of [['desktop local', desktop, phone], ['phone local', phone, desktop]] as const) {
  const m = JSON.parse(mergeSyncedValue('myzikr:targets', l, r)).state as { targets: Target[]; history: TargetPeriodRecord[] };
  const dec1 = m.history.filter((h) => h.endedAt === DEC1);
  assert.equal(dec1.length, 1, `${name}: one record for Dec 1`);
  assert.equal(dec1[0].done, 300, `${name}: Dec 1 done`);
  assert.equal(dec1[0].extra, 810, `${name}: Dec 1 nafila`);
  assert.deepEqual(m.history.map((h) => h.endedAt), [DEC1, NOV30], `${name}: newest first`);
  const t = m.targets[0];
  assert.equal(t.streak, 65, `${name}: the chain`);
  assert.equal(t.rescue, undefined, `${name}: no rescue offer`);
  assert.equal(t.total, 300, `${name}: no phantom carry`);
}

// Today's reps on the stale side still count (the most either side holds).
{
  const l = raw([wird({ total: 600, current: 120, streak: 0, rescue: { lost: 64, step: 1 } })], [rec(DEC1, 0)]);
  const t = (JSON.parse(mergeSyncedValue('myzikr:targets', l, phone)).state.targets as Target[])[0];
  assert.deepEqual([t.streak, t.total, t.current, t.extra], [65, 300, 120, 0]);
}

// Data already broken by the old merge (desktop frame kept, both Dec 1 records, its own first) heals on load.
{
  const broken = JSON.parse(raw(
    [wird({ total: 600, streak: 0, rescue: { lost: 64, step: 1 } })],
    [rec(DEC1, 0), rec(NOV30, 300), rec(DEC1, 300, 810)],
  ));
  const { merge } = useTargetsStore.persist.getOptions();
  const s = merge!(broken.state, useTargetsStore.getState());
  assert.deepEqual(s.history.map((h) => [h.endedAt, h.done, h.extra]), [[DEC1, 300, 810], [NOV30, 300, 0]]);
  assert.deepEqual([s.targets[0].streak, s.targets[0].rescue, s.targets[0].total], [65, undefined, 300]);
  // A real break (yesterday NOT done) stays a break.
  const real = merge!(JSON.parse(raw([wird({ total: 600, streak: 0, rescue: { lost: 64, step: 1 } })], [rec(DEC1, 0)])).state, useTargetsStore.getState());
  assert.deepEqual([real.targets[0].streak, real.targets[0].rescue?.lost, real.targets[0].total], [0, 64, 600]);
}

// The phone's open Dec 1 adopted on the desktop, then closed here: it replaces the stale Dec 1, not beside it.
{
  useTargetsStore.setState({ targets: [wird({ deadline: DEC1, current: 300, extra: 810, streak: 64 })], history: [rec(DEC1, 0), rec(NOV30, 300)] });
  useTargetsStore.getState().rescheduleAll();
  const dec1 = useTargetsStore.getState().history.filter((h) => h.endedAt === DEC1);
  assert.deepEqual(dec1.map((h) => [h.done, h.extra, h.completed]), [[300, 810, true]]);
}

console.log('wirdSync: all checks passed');
process.exit(0);
