import { useNavigate } from 'react-router';
import { Check, ChevronLeft, Sprout } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { OrnamentRule } from '@/components/ui/Ornament';
import { useRescueOffers } from '@/services/streakRescue';
import { gendered } from '@/services/mindful';
import { FIRST_STEPS, easeFor, journeyOf, streakUnit } from '@/services/streakJourney';
import { dateKeyOf } from '@/services/statsService';
import { useSettingsStore } from '@/store/settingsStore';
import { toArabicDigits as ar } from '@/utils/arabicFormat';
import { ChainBar, ChainRing } from './ChainBeads';
import { unitOf } from './MilestoneMoment';
import type { Chain } from './useChains';

/**
 * «سلاسلك»: every chain in one place — «عبادتك اليومية» large with its stage
 * and the next one, then each section's chain as a row of beads with today's
 * state. A broken chain is met with ease (what was kept, an authentic word, a
 * small first step) and its rescue offer when one is open.
 */
export function ChainsSheet({ chains, open, onClose }: { chains: Chain[]; open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const gender = useSettingsStore((s) => s.gender);
  const offers = useRescueOffers();
  const [overall, ...rest] = chains;
  if (!overall) return null;
  const j = journeyOf(overall.current);
  const go = (to: string) => {
    onClose();
    navigate(to);
  };
  const ease = easeFor(dateKeyOf(new Date()));
  const broken = overall.brk ?? rest.find((c) => c.brk)?.brk ?? null;

  return (
    <BottomSheet open={open} onClose={onClose} title="سلاسلك">
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-4">
          <ChainRing current={overall.current} pendingToday={!overall.doneToday} size={124}>
            {overall.current ? (
              <>
                <span className="font-counter text-[34px] font-bold text-gold-dark dark:text-gold-light tabular-nums">{ar(overall.current)}</span>
                <span className="mt-1 text-[10.5px] text-text-muted">{streakUnit(overall.current)}</span>
              </>
            ) : (
              <>
                <Sprout size={30} className="text-teal dark:text-teal-light" aria-hidden />
                <span className="mt-1 text-[10.5px] text-text-muted">أول خرزة اليوم</span>
              </>
            )}
          </ChainRing>
          <div className="min-w-0 flex-1 flex flex-col gap-1">
            <p className="text-[11.5px] font-semibold text-text-muted">عبادتك اليومية</p>
            <p className="font-display text-[19px] font-bold leading-snug text-text-primary dark:text-text-on-dark text-balance">
              {j.reached ? j.reached.title : overall.current ? 'في أول الطريق' : 'ابدأ سلسلتك اليوم'}
            </p>
            {j.next ? (
              <p className="text-[12.5px] text-text-secondary dark:text-text-on-dark/80 text-pretty">
                المحطة القادمة: <b>{j.next.title}</b>، بعد {unitOf(overall, j.next.at - overall.current)}
              </p>
            ) : null}
            <p className="text-[11.5px] text-text-muted">
              الأطول {unitOf(overall, overall.best)} · أيامك العامرة {unitOf(overall, overall.total)}
            </p>
          </div>
        </div>
        {!overall.doneToday ? (
          <p className="rounded-[var(--radius-inner)] bg-gold/10 px-3 py-2 text-[12.5px] text-gold-dark dark:text-gold-light text-pretty">
            يومك لم يُحتسب بعد: أيّ عبادة {gender === 'female' ? 'تُتمّينها' : 'تُتمّها'} اليوم تَصِلُه بما قبله.
          </p>
        ) : null}

        {broken ? (
          <div className="flex flex-col gap-2.5 rounded-[var(--radius-card)] bg-[image:var(--gradient-hero-light)] dark:bg-[image:var(--gradient-hero-dark)] ring-1 ring-gold/30 p-4">
            <p className="flex items-center gap-2 text-[13px] font-bold text-text-primary dark:text-text-on-dark">
              <Sprout size={16} className="text-teal dark:text-teal-light" aria-hidden /> {gendered(ease.line, gender)}
            </p>
            <p className={['text-center text-text-primary dark:text-text-on-dark text-balance', ease.quote.ayah ? 'font-quran text-[18px] leading-loose' : 'font-ornate text-[16px] leading-relaxed'].join(' ')}>
              {ease.quote.text}
            </p>
            <p className="-mt-1.5 text-center text-[11px] text-text-muted">{ease.quote.ref}</p>
            <div className="flex flex-wrap gap-1.5">
              {FIRST_STEPS.map((s) => (
                <button
                  key={s.to}
                  type="button"
                  onClick={() => go(s.to)}
                  className="min-h-11 rounded-xl bg-white/80 dark:bg-dark-card px-3 py-1.5 text-start ring-1 ring-black/[0.05] dark:ring-white/[0.07] hover:bg-teal/5"
                >
                  <span className="block text-[12.5px] font-semibold text-text-primary dark:text-text-on-dark">{s.label}</span>
                  <span className="block text-[10.5px] text-text-muted">{gendered(s.hint, gender)}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {rest.length ? (
          <div className="flex flex-col">
            <OrnamentRule className="mx-10 mb-2" />
            <ul className="flex flex-col divide-y divide-black/[0.05] dark:divide-white/[0.06]">
              {rest.map((c) => {
                const offer = offers.find((o) => o.key === c.key);
                return (
                  <li key={c.key}>
                    <button
                      type="button"
                      onClick={() => go(offer?.to ?? c.to)}
                      className="w-full flex items-center gap-3 rounded-[var(--radius-inner)] px-1.5 py-3 text-start hover:bg-teal/5"
                    >
                      <span className="w-11 shrink-0 flex flex-col items-center">
                        <span className={['font-counter text-[20px] font-bold leading-none tabular-nums', c.current ? 'text-gold-dark dark:text-gold-light' : 'text-text-muted'].join(' ')}>
                          {ar(c.current)}
                        </span>
                        <span className="mt-0.5 text-[9.5px] text-text-muted">{c.night ? 'ليلة' : 'يوم'}</span>
                      </span>
                      <span className="flex-1 min-w-0 flex flex-col gap-1">
                        <span className="text-[13.5px] font-semibold text-text-primary dark:text-text-on-dark truncate">{c.label}</span>
                        <ChainBar current={c.current} pendingToday={!c.doneToday} />
                        <span className="text-[11px] text-text-muted">
                          {offer
                            ? `انقطعت سلسلة ${unitOf(c, offer.lost)}: يمكنك استعادتها`
                            : c.brk
                              ? `حُفظت لك ${unitOf(c, c.total)}، والسلسلة تبدأ من جديد`
                              : `الأطول ${unitOf(c, c.best)}`}
                        </span>
                      </span>
                      {offer ? (
                        <span className="shrink-0 rounded-full bg-gold/15 px-2.5 py-1 text-[11px] font-bold text-gold-dark dark:text-gold-light">استعدها</span>
                      ) : c.doneToday ? (
                        <span className="shrink-0 w-7 h-7 rounded-full bg-teal/12 text-teal dark:text-teal-light inline-flex items-center justify-center" aria-label={c.night ? 'تمّت الليلة' : 'تمّ اليوم'}>
                          <Check size={15} strokeWidth={2.6} />
                        </span>
                      ) : (
                        <ChevronLeft size={16} className="shrink-0 text-text-muted" aria-hidden />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        <p className="text-[11.5px] leading-relaxed text-text-muted text-pretty">
          كل خرزة يومٌ، والنجمة محطتك القادمة. يكفي عملٌ واحد تُتمّه في اليوم ليُحتسب في «عبادتك اليومية»، والانقطاع لا يمحو أيامك العامرة: هي محفوظة لك عند الله.
        </p>
      </div>
    </BottomSheet>
  );
}
