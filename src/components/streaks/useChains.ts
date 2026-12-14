import { useMemo } from 'react';
import { parseISO } from 'date-fns';
import { useProgressStore, frozenDays } from '@/store/progressStore';
import { usePrayerLogStore, fardCountOf, prayerStreak } from '@/store/prayerLogStore';
import { useQiyamStore, qiyamNightKey } from '@/store/qiyamStore';
import { useTargetsStore } from '@/store/targetsStore';
import { computeStreakFromActiveDates, dateKeyOf } from '@/services/statsService';
import { lastBreak, type ChainBreak } from '@/services/streakJourney';
import type { DailyProgress } from '@/types';

export interface Chain {
  /** 'overall' | 'prayers' | 'dhikr' | 'qiyam' | 'habits' | `awrad:<id>` — the rescue offer keys match. */
  key: string;
  label: string;
  night?: true;
  current: number;
  best: number;
  /** Days (nights) it was ever kept — never lost to a break. */
  total: number;
  doneToday: boolean;
  to: string;
  brk: ChainBreak | null;
}

const completed = (dp: Record<string, DailyProgress>, id?: string) =>
  Object.values(dp)
    .filter((d) => d.modules.some((m) => m.completed && (!id || m.moduleId === id)))
    .map((d) => d.dateKey);

function chainOf(key: string, label: string, to: string, keys: string[], bridged: ReadonlySet<string>, now: Date, night?: true): Chain {
  const s = computeStreakFromActiveDates(keys, now, bridged);
  const today = dateKeyOf(now);
  return {
    key,
    label,
    night,
    to,
    current: s.current,
    best: Math.max(s.longest, s.current),
    total: new Set(keys).size,
    doneToday: keys.includes(today),
    brk: lastBreak(keys, now, bridged),
  };
}

/**
 * Every chain the app keeps, one shape: «عبادتك» (any section completed — the
 * Home number), the five prayers, the adhkar, the night prayer (by night), the
 * habits, and each daily wird. Only chains ever kept are listed; «عبادتك» is
 * always first.
 */
export function useChains(): Chain[] {
  const dp = useProgressStore((s) => s.dailyProgress);
  const freezes = useProgressStore((s) => s.freezesUsed);
  const log = usePrayerLogStore((s) => s.log);
  const excused = usePrayerLogStore((s) => s.excused);
  const nights = useQiyamStore((s) => s.nights);
  const targets = useTargetsStore((s) => s.targets);
  return useMemo(() => {
    const now = new Date();
    const today = dateKeyOf(now);
    const anyFrozen = new Set(Object.keys(freezes).filter((k) => freezes[k]?.length));
    const overall = chainOf('overall', 'عبادتك اليومية', '/stats', completed(dp), anyFrozen, now);

    const fullDays = Object.keys(log).filter((k) => fardCountOf(log[k]) === 5);
    const ps = prayerStreak(log, excused, now);
    const prayers: Chain = {
      key: 'prayers',
      label: 'الصلوات الخمس',
      to: '/module/prayers',
      current: ps.current,
      best: Math.max(ps.longest, ps.current),
      total: fullDays.length,
      doneToday: fardCountOf(log[today]) === 5,
      brk: lastBreak(fullDays, now, new Set(Object.keys(excused))),
    };

    const dhikr = chainOf('dhikr', 'الأذكار', '/adhkar', completed(dp, 'dhikr'), frozenDays('dhikr', freezes), now);
    const tonight = qiyamNightKey(now);
    const qiyam = chainOf('qiyam', 'قيام الليل', '/targets?tab=qiyam', Object.keys(nights), frozenDays('qiyam', freezes), parseISO(`${tonight}T21:00:00`), true);
    const habits = chainOf('habits', 'العادات', '/study?tab=habits', completed(dp, 'habits'), frozenDays('habits', freezes), now);

    const awrad: Chain[] = targets
      .filter((t) => t.recurrence === 'daily' && (t.streak ?? 0) > 0)
      .map((t) => ({
        key: `awrad:${t.id}`,
        label: `وِرد «${t.title}»`,
        to: `/targets/${t.id}`,
        current: t.streak ?? 0,
        best: t.streak ?? 0,
        total: t.streak ?? 0,
        doneToday: t.current >= t.total,
        brk: null,
      }));

    return [overall, ...[prayers, dhikr, qiyam, habits, ...awrad].filter((c) => c.total > 0 || c.current > 0)];
  }, [dp, freezes, log, excused, nights, targets]);
}

/** «عبادتك اليومية» alone: the Home number and the break moment. */
export const useOverallChain = (): Chain => useChains()[0];
