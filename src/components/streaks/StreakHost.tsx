import { useEffect } from 'react';
import { Sprout } from 'lucide-react';
import { useSettingsStore } from '@/store/settingsStore';
import { HapticPressable } from '@/components/ui/HapticPressable';
import { toArabicDigits as ar } from '@/utils/arabicFormat';
import { ChainsSheet } from './ChainsSheet';
import { ChainRing } from './ChainBeads';
import { MilestoneMoment, celebrateMilestones, openChains, useMilestoneMoment } from './MilestoneMoment';
import { useChains, useOverallChain } from './useChains';
import { streakUnit } from '@/services/streakJourney';

/**
 * Mounted ONCE at the app root: watches every chain for a stage reached today
 * (its moment), and holds «سلاسلك» so any screen can open it (openChains).
 */
export function StreakHost() {
  const chains = useChains();
  const open = useMilestoneMoment((s) => s.chainsOpen);
  const onboarded = useSettingsStore((s) => s.onboardingComplete);

  useEffect(() => {
    if (!onboarded) return;
    // A beat after the change: the section's own feedback first.
    const t = setTimeout(() => celebrateMilestones(chains), 900);
    return () => clearTimeout(t);
  }, [chains, onboarded]);

  return (
    <>
      <MilestoneMoment />
      <ChainsSheet chains={chains} open={open} onClose={() => useMilestoneMoment.setState({ chainsOpen: false })} />
    </>
  );
}

/** Home header: «عبادتك اليومية» as a ring of beads around the day count; opens «سلاسلك». */
export function StreakChip() {
  const c = useOverallChain();
  return (
    <HapticPressable
      onClick={openChains}
      aria-label={`سلاسلك: عبادتك اليومية ${ar(c.current)} ${streakUnit(c.current)}${c.doneToday ? '' : '، واليوم لم يُحتسب بعد'}`}
      className="shrink-0 flex flex-col items-center gap-1 pt-0.5"
    >
      <ChainRing current={c.current} pendingToday={!c.doneToday} size={58}>
        {c.current ? (
          <span className="font-counter text-[19px] font-bold text-gold-dark dark:text-gold-light tabular-nums">{ar(c.current)}</span>
        ) : (
          <Sprout size={20} className="text-teal dark:text-teal-light" aria-hidden />
        )}
      </ChainRing>
      <span className="text-[10.5px] font-semibold text-text-muted leading-none">{c.current ? streakUnit(c.current) : 'ابدأ اليوم'}</span>
    </HapticPressable>
  );
}
