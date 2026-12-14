import { duhaRakaatOf, usePrayerLogStore } from '@/store/prayerLogStore';
import { useQiyamStore } from '@/store/qiyamStore';
import { useQadaStore } from '@/store/qadaStore';
import { toast } from '@/store/toastStore';
import type { SunnahSlot } from '@/services/qadaPlan';
import type { PrayerName } from '@/types';

/**
 * «فاتتني وأقضيها الآن» for a past day's sunnah: ticked on its day and recorded
 * as قضاء (half its points, on today). A plain tick is a late log instead
 * (owner 2026-12-14). `rakaat`: الضحى's count. Off = untick (the store gives the
 * make-up back).
 */
export function makeUpSunnah(slot: Exclude<SunnahSlot, `${string}:fard` | 'qiyam' | 'witr'>, forDay: string, on: boolean, rakaat?: number): void {
  const log = usePrayerLogStore.getState();
  let added = 0;
  if (slot === 'duha') {
    const was = duhaRakaatOf(log.duha[forDay]);
    log.setDuha(forDay, on, rakaat);
    added = duhaRakaatOf(usePrayerLogStore.getState().duha[forDay]) - was;
  } else {
    const [p, type] = slot.split(':') as [PrayerName, 'sunnahBefore' | 'sunnahAfter' | 'adhkar'];
    added = on && !log.log[forDay]?.[p]?.[type] ? 1 : 0;
    log.setPrayer(forDay, p, type, on);
  }
  if (added <= 0) return; // taken back: the stores give the make-up back themselves
  useQadaStore.getState().noteSunnah(slot, forDay, added);
  toastMadeUp();
}

export const toastMadeUp = () => toast.success('سُجّلت قضاءً، تقبّل الله', 'تُحسب في يوم قضائها بنصف نقاطها');

/** A past night made up: logged on its night, what it adds over its record is قضاء. */
export function makeUpNight(nightKey: string, draft: { rakaat: number; witr: boolean; minutes?: number }): void {
  const prev = useQiyamStore.getState().nights[nightKey];
  useQiyamStore.getState().logNight({ ...draft, nightKey });
  const qada = useQadaStore.getState();
  const rak = draft.rakaat - (prev?.rakaat ?? 0);
  if (rak > 0) qada.noteSunnah('qiyam', nightKey, rak);
  if (draft.witr && !prev?.witr) qada.noteSunnah('witr', nightKey, 1);
}

/** «فاتتني وأقضيها الآن» for a past day's fard: a fard qada paid today; its day stays unticked. */
export function makeUpFard(p: PrayerName, forDay: string): void {
  useQadaStore.getState().makeUpFard(p, forDay);
  toast.success('قُضيت، تقبّل الله', 'تُحسب صلاةَ قضاءٍ اليوم، ويبقى يومها غير مؤدّى');
}
