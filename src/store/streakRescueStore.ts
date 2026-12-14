import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { safeStorage } from './safeStorage';

/**
 * «ليس اليوم» on a streak-rescue offer hides it for that day only — it comes
 * back tomorrow, 25% steeper, until the week-long window closes. The same map
 * keeps a break moment set aside (`break:<chain>` → the day the chain ended).
 * `celebrated` remembers each milestone moment already shown (synced: a
 * moment seen on one device is not shown again on another).
 */
interface StreakRescueState {
  /** offer key ('dhikr' | 'qiyam' | 'awrad:<id>' | 'break:<chain>') → dateKey it was dismissed. */
  dismissed: Record<string, string>;
  /** `<chain>:<stage>:<day>` of every milestone moment shown. */
  celebrated: string[];
  dismiss: (key: string, dayKey: string) => void;
  markCelebrated: (keys: string[]) => void;
}

export const useStreakRescueStore = create<StreakRescueState>()(
  persist(
    (set) => ({
      dismissed: {},
      celebrated: [],
      dismiss: (key, dayKey) => set((s) => ({ dismissed: { ...s.dismissed, [key]: dayKey } })),
      markCelebrated: (keys) => set((s) => ({ celebrated: [...new Set([...s.celebrated, ...keys])].slice(-80) })),
    }),
    { name: 'myzikr:streak-rescue', storage: safeStorage },
  ),
);
