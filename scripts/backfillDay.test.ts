/**
 * Executable check: logging a daily wird on a day already closed (owner 2026-12-03:
 * «بعض المستخدمين ينسى تسجيل الورد حتى مرور الوقت»). The day's record, the chain,
 * the rescue offer and the carried debt must come out as if it had been logged on time.
 *
 * Run: npx esbuild scripts/backfillDay.test.ts --bundle --format=esm --platform=node
 *        --alias:@=./src --outfile=.tmp-test/backfillDay.test.mjs "--define:import.meta.env={}"
 *        --loader:.woff2=empty --loader:.woff=empty --loader:.css=empty --loader:.ttf=empty --loader:.svg=empty
 *        --alias:@capacitor/local-notifications=./scripts/fakes/localNotifications.ts
 *      node .tmp-test/backfillDay.test.mjs
 */
import assert from 'node:assert/strict';
import type { Target, TargetPeriodRecord } from '@/store/targetsStore';

const mem = new Map<string, string>();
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
const { backfillDay, useTargetsStore } = await import('@/store/targetsStore');

const DAY = 86_400_000;
const endOf = (ago: number) => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ago + 1).getTime() - 1;
};
const rec = (ago: number, done: number, goal = 100): TargetPeriodRecord => ({
  targetId: 'w', title: 'استغفار', unit: 'dhikr', endedAt: endOf(ago), goal, base: 100, done, extra: 0, completed: done >= goal,
});
const wird = (p: Partial<Target>): Target => ({
  id: 'w', title: 'استغفار', unit: 'dhikr', total: 100, baseTotal: 100, current: 0, createdAt: 0,
  deadline: endOf(0), intervalMinutes: 60, reminderEnabled: false, recurrence: 'daily', ...p,
});

// Yesterday missed (chain of 10 broke, its 100 carried): logged in full → chain 11, offer and debt gone.
{
  const t = wird({ total: 200, current: 30, streak: 0, carryOver: true, rescue: { lost: 10, step: 1 } });
  const out = backfillDay(t, [rec(1, 0), rec(2, 100)], endOf(1), 100)!;
  assert.deepEqual([out.record.done, out.record.completed], [100, true]);
  assert.deepEqual([out.target.streak, out.target.rescue, out.target.total, out.target.current], [11, undefined, 100, 30]);
}
// Partly logged: the chain stays broken, only the debt it paid shrinks.
{
  const t = wird({ total: 200, current: 30, streak: 0, carryOver: true, rescue: { lost: 10, step: 1 } });
  const out = backfillDay(t, [rec(1, 0), rec(2, 100)], endOf(1), 40)!;
  assert.deepEqual([out.record.done, out.record.completed, out.target.streak, out.target.total], [40, false, 0, 160]);
  assert.equal(out.target.rescue?.lost, 10);
}
// The day before yesterday missed, yesterday done (offer at step 2) → 5 + that day + yesterday.
{
  const t = wird({ streak: 1, rescue: { lost: 5, step: 2 } });
  const out = backfillDay(t, [rec(1, 100), rec(2, 0), rec(3, 100)], endOf(2), 100)!;
  assert.deepEqual([out.target.streak, out.target.rescue], [7, undefined]);
}
// Rescue already taken (+50): the surcharge goes, today's count above 100 becomes نافلة.
{
  const t = wird({ total: 150, current: 120, streak: 0, rescue: { lost: 10, step: 1, surcharge: 50 } });
  const out = backfillDay(t, [rec(1, 0)], endOf(1), 100)!;
  assert.deepEqual([out.target.streak, out.target.total, out.target.current, out.target.extra], [11, 100, 100, 20]);
}
// Rescue taken AND met today (chain already restored to 10): the logged day adds one.
{
  const t = wird({ total: 150, current: 150, streak: 10, rescue: { lost: 10, step: 1, surcharge: 50, restored: true } });
  assert.equal(backfillDay(t, [rec(1, 0)], endOf(1), 100)!.target.streak, 11);
}
// A later break still stands → the chain doesn't move.
{
  const t = wird({ streak: 0, rescue: { lost: 3, step: 1 } });
  const out = backfillDay(t, [rec(1, 0), rec(2, 0), rec(3, 100)], endOf(2), 100)!;
  assert.deepEqual([out.target.streak, out.target.rescue?.lost], [0, 3]);
}
// A chain of one opens no offer: the days before are counted from the history.
{
  const out = backfillDay(wird({ streak: 0 }), [rec(1, 0), rec(2, 100), rec(3, 0)], endOf(1), 100)!;
  assert.equal(out.target.streak, 2);
}
// A completed day takes نافلة; nothing else moves.
{
  const out = backfillDay(wird({ streak: 4 }), [rec(1, 100)], endOf(1), 30)!;
  assert.deepEqual([out.record.done, out.record.extra, out.target.streak], [100, 30, 4]);
}
// A wrong entry taken back (owner 2026-12-05): the نافلة goes first, the chain stays.
{
  const out = backfillDay(wird({ streak: 4 }), [{ ...rec(1, 100), extra: 900 }], endOf(1), -800)!;
  assert.deepEqual([out.record.done, out.record.extra, out.record.completed, out.target.streak], [100, 100, true, 4]);
}
// «أتممته كاملاً» on the wrong day, undone: yesterday incomplete again → chain broken there, offer
// opened for the 10 before it, its shortfall carried — as if it had closed that way.
{
  const t = wird({ total: 100, current: 30, streak: 11, carryOver: true });
  const out = backfillDay(t, [rec(1, 100), rec(2, 100)], endOf(1), -60)!;
  assert.deepEqual([out.record.done, out.record.completed], [40, false]);
  assert.deepEqual([out.target.streak, out.target.rescue, out.target.total, out.target.current], [0, { lost: 10, step: 1 }, 160, 30]);
}
// Add then take back the same amount → the wird as it was.
{
  const t = wird({ streak: 0, rescue: { lost: 6, step: 1 } });
  const h = [rec(1, 20), rec(2, 100)];
  const up = backfillDay(t, h, endOf(1), 80)!;
  const down = backfillDay(up.target, [up.record, h[1]], endOf(1), -80)!;
  assert.deepEqual([down.record.done, down.target.streak, down.target.rescue], [20, 0, { lost: 6, step: 1 }]);
}
// An older day lowered while a newer break's offer is open → that offer and the chain stand.
{
  const t = wird({ streak: 0, rescue: { lost: 3, step: 1 } });
  const out = backfillDay(t, [rec(1, 0), rec(2, 100), rec(3, 100)], endOf(2), -50)!;
  assert.deepEqual([out.record.completed, out.target.streak, out.target.rescue?.lost], [false, 0, 3]);
}

// Through the store, lowered: the record really goes down — «more worship wins» kept the
// old copy, and the phantom-break heal then gave the chain back (owner 2026-12-05).
{
  useTargetsStore.setState({ targets: [wird({ streak: 6 })], history: [{ ...rec(1, 100), extra: 100 }, rec(2, 100)] });
  useTargetsStore.getState().logPastDay('w', endOf(1), -150);
  useTargetsStore.getState().rescheduleAll();
  const s2 = useTargetsStore.getState();
  const y2 = s2.history.filter((h) => h.endedAt === endOf(1));
  assert.deepEqual([y2.length, y2[0].done, y2[0].extra, y2[0].completed], [1, 50, 0, false]);
  assert.deepEqual([s2.targets[0].streak, s2.targets[0].rescue], [0, { lost: 5, step: 1 }]);
}
// …and the other device's higher copy doesn't bring it back through the sync merge.
{
  const { mergePeriods, mergeSyncedValue } = await import('@/services/syncMerge');
  const lowered = { ...rec(1, 50), edited: Date.now() };
  assert.equal(mergePeriods([rec(1, 100)], [lowered])[0].done, 50);
  assert.equal(mergePeriods([lowered], [{ ...rec(1, 100), extra: 900 }])[0].done, 50);
  const env = (t: Target) => JSON.stringify({ state: { targets: [t] }, version: 1 });
  const phone = wird({ streak: 0, rescue: { lost: 5, step: 1 }, edited: Date.now(), current: 10 });
  const desk = wird({ streak: 6, current: 40 });
  for (const [a, b] of [[phone, desk], [desk, phone]]) {
    const m = JSON.parse(mergeSyncedValue('myzikr:targets', env(a), env(b))).state.targets[0];
    assert.deepEqual([m.streak, m.rescue, m.current], [0, { lost: 5, step: 1 }, 40]);
  }
}

// Out of the window, nothing to add, or not daily → refused.
assert.equal(backfillDay(wird({}), [rec(1, 0), ...[2, 3, 4, 5, 6, 7, 8].map((a) => rec(a, 0))], endOf(8), 100), null);
assert.equal(backfillDay(wird({}), [rec(1, 0)], endOf(1), 0), null);
assert.equal(backfillDay(wird({ recurrence: 'weekly' }), [rec(1, 0)], endOf(1), 100), null);

// Through the store: one record for the day, the wird updated.
useTargetsStore.setState({ targets: [wird({ streak: 0, rescue: { lost: 6, step: 1 } })], history: [rec(1, 20), rec(2, 100)] });
useTargetsStore.getState().logPastDay('w', endOf(1), 80);
const st = useTargetsStore.getState();
const y = st.history.filter((h) => h.endedAt === endOf(1));
assert.deepEqual([y.length, y[0].done, y[0].completed], [1, 100, true]);
assert.deepEqual([st.targets[0].streak, st.targets[0].rescue], [7, undefined]);
assert.ok(st.targets[0].deadline > Date.now() - DAY);

console.log('backfillDay: all checks pass');
