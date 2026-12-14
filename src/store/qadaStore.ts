import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { safeStorage } from '@/store/safeStorage';
import { useProgressStore } from '@/store/progressStore';
import type { PrayerName } from '@/types';
import {
  DEFAULT_SETTINGS,
  dateOf,
  dayLabelAr,
  keyOf,
  sunnahQadaId,
  type FastDebt,
  type PrayerDebt,
  type QadaData,
  type QadaKind,
  type QadaSettings,
  type SunnahQada,
  type SunnahSlot,
} from '@/services/qadaPlan';

export type NewDebt = Omit<PrayerDebt, 'id' | 'at'> | Omit<FastDebt, 'id' | 'at'>;

const makeId = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

interface QadaState extends QadaData {
  sunnahs: SunnahQada[];
  /**
   * A make-up of a past day's `slot` (`delta` > 0, qadaActions — only when the
   * user said «فاتتني وأقضيها الآن»), or taken back (< 0: the prayer and qiyam
   * stores, on any untick). Credited to the day it was first made up.
   */
  noteSunnah: (slot: SunnahSlot, forDay: string, delta: number, debt?: string) => void;
  /**
   * A past day's fard made up now («فاتتني وأقضيها الآن»): paid today like any
   * fard qada, owed for its day (a debt added unless one already names that day),
   * the day itself left unticked. Linked by a `${p}:fard` record for its undo.
   */
  makeUpFard: (p: PrayerName, forDay: string) => void;
  /** Take a fard make-up back: its paid, the debt it added, its record. */
  undoFard: (p: PrayerName, forDay: string) => void;
  addDebt: (d: NewDebt) => string;
  removeDebt: (id: string) => void;
  /** +1 (or −1) of a prayer or the fast on a day (default today). Never below 0. */
  bump: (kind: QadaKind, delta: 1 | -1, dayKey?: string) => void;
  /** Answer suggestions (`ex:<day>` / `log:<day>`) so they stop showing. */
  dismiss: (keys: string[]) => void;
  setSettings: (patch: Partial<QadaSettings>) => void;
}

/**
 * «قضاء ما فات» (synced; private). Arrays are id-unioned and `paid` is a
 * dateKey map, so a sync conflict merges both devices; preferences live
 * under `settings`, which the merge keeps per-device.
 */
export const useQadaStore = create<QadaState>()(
  persist(
    (set, get) => ({
      debts: [],
      paid: {},
      dismissed: [],
      settings: DEFAULT_SETTINGS,
      sunnahs: [],

      addDebt: (d) => {
        const id = makeId();
        set((s) => ({ debts: [{ ...d, id, at: Date.now() } as PrayerDebt | FastDebt, ...s.debts] }));
        return id;
      },

      removeDebt: (id) => set((s) => ({ debts: s.debts.filter((d) => d.id !== id) })),

      bump: (kind, delta, dayKey = keyOf(new Date())) =>
        set((s) => {
          const day = { ...s.paid[dayKey] };
          const n = Math.max(0, (day[kind] ?? 0) + delta);
          if (kind === 'fast' && n > 1) return s; // one fast a day
          if (n) day[kind] = n;
          else delete day[kind];
          const paid = { ...s.paid };
          if (Object.keys(day).length) paid[dayKey] = day;
          else delete paid[dayKey];
          return { paid };
        }),

      noteSunnah: (slot, forDay, delta, debt) => {
        const id = sunnahQadaId(slot, forDay);
        const prev = get().sunnahs.find((x) => x.id === id);
        const rakaat = Math.max(0, (prev?.rakaat ?? 0) + delta);
        if (rakaat === (prev?.rakaat ?? 0)) return;
        const rest = get().sunnahs.filter((x) => x.id !== id);
        const next: SunnahQada = { id, slot, forDay, day: prev?.day ?? keyOf(new Date()), rakaat, at: Date.now(), debt: prev?.debt ?? debt };
        set({ sunnahs: rakaat ? [next, ...rest] : rest });
      },

      makeUpFard: (p, forDay) => {
        if (get().sunnahs.some((x) => x.id === sunnahQadaId(`${p}:fard`, forDay))) return;
        const label = dayLabelAr(dateOf(forDay));
        const owed = get().debts.some(
          (d) => d.kind === 'prayer' && (d.counts[p] ?? 0) > 0 && (d.day === forDay || (d.source === 'log' && d.note === label)),
        );
        const debt = owed ? undefined : get().addDebt({ kind: 'prayer', counts: { [p]: 1 }, source: 'log', note: label, day: forDay });
        get().bump(p, 1);
        get().noteSunnah(`${p}:fard`, forDay, 1, debt);
      },

      undoFard: (p, forDay) => {
        const r = get().sunnahs.find((x) => x.id === sunnahQadaId(`${p}:fard`, forDay));
        if (!r) return;
        get().bump(p, -1, r.day);
        if (r.debt) get().removeDebt(r.debt);
        get().noteSunnah(r.slot, forDay, -r.rakaat);
      },

      dismiss: (keys) => set((s) => ({ dismissed: [...new Set([...s.dismissed, ...keys])] })),

      setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
    }),
    {
      name: 'myzikr:qada',
      storage: safeStorage,
      partialize: (s) => ({ debts: s.debts, paid: s.paid, dismissed: s.dismissed, settings: s.settings, sunnahs: s.sunnahs }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<QadaData>;
        return { ...current, ...p, sunnahs: p.sunnahs ?? [], settings: { ...DEFAULT_SETTINGS, ...p.settings } };
      },
    },
  ),
);

export const isQadaFast = (dayKey: string): boolean => (useQadaStore.getState().paid[dayKey]?.fast ?? 0) > 0;

/**
 * Mark a day's fast as qada (or clear it). `logFast` also records/unrecords
 * the fast itself in the fasting module (the qada page); the module's own
 * «قضاء» chip passes false — the fast is already logged there.
 */
export function setQadaFast(dayKey: string, on: boolean, logFast: boolean): void {
  if (on !== isQadaFast(dayKey)) useQadaStore.getState().bump('fast', on ? 1 : -1, dayKey);
  if (!logFast) return;
  const progress = useProgressStore.getState();
  if (on) progress.markModuleComplete('fasting', 1, dayKey);
  else progress.unmarkModuleComplete('fasting', dayKey);
}
