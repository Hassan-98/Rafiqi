import { useEffect, useState, type MouseEvent } from 'react';
import { create } from 'zustand';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { Share2 } from 'lucide-react';
import { motion, AnimatePresence } from '@/lib/motion';
import { OrnamentRule, Star8 } from '@/components/ui/Ornament';
import { Button } from '@/components/ui/Button';
import { Sparkle } from '@/components/ui/Sparkle';
import { useCloseOnBack } from '@/lib/overlayBack';
import { useBadgeCelebrationStore } from '@/services/BadgeEngine';
import { gendered } from '@/services/mindful';
import { FULL_FROM, journeyOf, milestoneAt, streakUnit, type Milestone } from '@/services/streakJourney';
import { dateKeyOf } from '@/services/statsService';
import { useStreakRescueStore } from '@/store/streakRescueStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useToastStore } from '@/store/toastStore';
import { arCount } from '@/services/insightsService';
import { toArabicDigits as ar } from '@/utils/arabicFormat';
import { ChainRing } from './ChainBeads';
import type { Chain } from './useChains';

const DAYS: [string, string, string, string] = ['يوم واحد', 'يومان', 'أيام', 'يوماً'];
const NIGHTS: [string, string, string, string] = ['ليلة واحدة', 'ليلتان', 'ليالٍ', 'ليلة'];
export const unitOf = (c: Pick<Chain, 'night'>, n: number) => arCount(n, ...(c.night ? NIGHTS : DAYS));

interface Hit {
  chain: Chain;
  m: Milestone;
}
interface Moment {
  lead: Hit;
  others: Hit[];
}

export const useMilestoneMoment = create<{ moment: Moment | null; chainsOpen: boolean }>(() => ({ moment: null, chainsOpen: false }));
export const openChains = () => useMilestoneMoment.setState({ chainsOpen: true });

/**
 * A chain that reached a stage today gets its moment ONCE (ledger in
 * streakRescueStore.celebrated). From FULL_FROM (a week) it is the full-screen
 * moment — at most one a day, the highest stage leading, the others listed
 * with it; the first stage (three days), and any beyond the day's one
 * full-screen, arrive as a quiet toast.
 */
export function celebrateMilestones(chains: readonly Chain[], now = new Date()): void {
  const today = dateKeyOf(now);
  const st = useStreakRescueStore.getState();
  const hits = chains.flatMap((chain) => {
    const m = chain.doneToday ? milestoneAt(chain.current) : undefined;
    return m && !st.celebrated.includes(`${chain.key}:${m.at}:${today}`) ? [{ chain, m }] : [];
  });
  if (!hits.length) return;
  const fullToday = `full:${today}`;
  const big = hits.filter((h) => h.m.at >= FULL_FROM).sort((a, b) => b.m.at - a.m.at || Number(b.chain.key === 'overall') - Number(a.chain.key === 'overall'));
  const canFull = big.length > 0 && !st.celebrated.includes(fullToday) && !useMilestoneMoment.getState().moment;
  st.markCelebrated([...hits.map((h) => `${h.chain.key}:${h.m.at}:${today}`), ...(canFull ? [fullToday] : [])]);
  if (canFull) {
    useMilestoneMoment.setState({ moment: { lead: big[0], others: hits.filter((h) => h !== big[0]) } });
    return;
  }
  const gender = useSettingsStore.getState().gender;
  for (const h of hits) {
    useToastStore.getState().push({
      kind: 'success',
      title: `${h.m.title} · ${h.chain.label}`,
      body: gendered(h.m.meaning, gender),
      durationMs: 4500,
      action: { label: 'سلاسلك', onPress: openChains },
    });
  }
}

async function share(text: string) {
  try {
    if (Capacitor.isNativePlatform()) return void (await Share.share({ text }));
    if (navigator.share) return void (await navigator.share({ text }));
    await navigator.clipboard.writeText(text);
    useToastStore.getState().push({ kind: 'success', title: 'نُسخت البشرى', durationMs: 2000 });
  } catch {
    /* cancelled */
  }
}

/**
 * The milestone moment: the ring completes around the number, then the
 * stage's name and meaning, its ayah or hadith, and what comes next. Nothing
 * to wait for — a tap anywhere shows it all at once, and «الحمد لله» closes
 * it at any time. Waits for a badge celebration to clear.
 */
export function MilestoneMoment() {
  const moment = useMilestoneMoment((s) => s.moment);
  const badgeBusy = useBadgeCelebrationStore((s) => s.queue.length > 0);
  const gender = useSettingsStore((s) => s.gender);
  const reduceSetting = useSettingsStore((s) => s.reduceMotion);
  const reduced = reduceSetting || (typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [step, setStep] = useState(0);
  const show = !!moment && !badgeBusy;
  const close = () => useMilestoneMoment.setState({ moment: null });
  useCloseOnBack(show, close);

  useEffect(() => {
    if (!show) return;
    setStep(reduced ? 3 : 0);
    if (reduced) return;
    const ts = [450, 1100, 1700].map((ms, i) => setTimeout(() => setStep((s) => Math.max(s, i + 1)), ms));
    return () => ts.forEach(clearTimeout);
  }, [show, reduced, moment]);
  useEffect(() => {
    if (!show) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [show]);

  if (!moment) return null;
  const { chain, m } = moment.lead;
  const next = journeyOf(chain.current).next;
  const reveal = (s: number) => ['transition-[opacity,transform] duration-500 ease-out-soft', step >= s ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'].join(' ');
  const shareText = `بفضل الله أتممتُ ${m.title} متصلة في ${chain.label}.\n${m.quote.text}\n(${m.quote.ref})`;

  return (
    <AnimatePresence>
      {show ? (
        <motion.div
          key="milestone"
          className="fixed inset-0 z-[70] flex items-center justify-center px-5 bg-black/60 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={() => setStep(3)}
          dir="rtl"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="milestone-title"
            aria-describedby="milestone-meaning"
            className="relative w-full max-w-sm max-h-[92dvh] overflow-y-auto overflow-x-hidden no-scrollbar rounded-[var(--radius-card)] bg-[image:var(--gradient-night)] ring-1 ring-gold/40 shadow-[var(--shadow-lg)] px-6 pt-6 pb-5 text-center text-text-on-dark"
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e: MouseEvent) => {
              e.stopPropagation();
              setStep(3);
            }}
          >
            <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
              <span className="lattice lattice-fade text-gold" />
              <Star8 size={150} filled={false} className="absolute -top-12 -start-12 text-gold/15" />
              <Star8 size={100} filled={false} className="absolute -bottom-10 -end-10 text-gold/12" />
            </span>

            <p className="relative text-[12px] font-bold text-gold-light/90">{chain.label}</p>
            <div className="relative mt-3 flex justify-center">
              <span aria-hidden className="absolute inset-0 m-auto w-40 h-40 rounded-full bg-gold/20 blur-2xl badge-glow" />
              <ChainRing current={chain.current} size={168} onDark>
                <span className="font-counter text-[44px] font-bold text-gold-light tabular-nums">{ar(chain.current)}</span>
                <span className="mt-1.5 text-[12px] text-text-on-dark/75">{streakUnit(chain.current, chain.night)}</span>
              </ChainRing>
              <Sparkle show={step >= 1 && !reduced} count={14} size={5} color="var(--color-gold-light)" />
            </div>

            <div className={reveal(1)}>
              <h2 id="milestone-title" className="relative mt-3 font-display text-[28px] font-bold leading-tight text-balance">
                {m.title}
              </h2>
              <p id="milestone-meaning" className="relative mt-1.5 text-[14px] leading-relaxed text-text-on-dark/85 text-pretty">
                {gendered(m.meaning, gender)}
              </p>
            </div>

            <div className={reveal(2)}>
              <OrnamentRule className="relative my-4 mx-8" />
              <p className={['relative text-gold-light text-balance', m.quote.ayah ? 'font-quran text-[20px] leading-loose' : 'font-ornate text-[18px] leading-relaxed'].join(' ')}>
                {m.quote.text}
              </p>
              <p className="relative mt-1 text-[11px] text-text-on-dark/60">{m.quote.ref}</p>
            </div>

            <div className={reveal(3)}>
              <div className="relative mt-4 grid grid-cols-2 gap-2 text-start">
                <div className="rounded-[var(--radius-inner)] bg-white/[0.06] ring-1 ring-white/10 px-3 py-2">
                  <p className="text-[10.5px] text-text-on-dark/60">المحطة القادمة</p>
                  <p className="text-[13px] font-bold text-text-on-dark">
                    {next ? `${next.title}، بعد ${unitOf(chain, next.at - chain.current)}` : 'كل يوم بعدها زيادة'}
                  </p>
                </div>
                <div className="rounded-[var(--radius-inner)] bg-white/[0.06] ring-1 ring-white/10 px-3 py-2">
                  <p className="text-[10.5px] text-text-on-dark/60">{chain.night ? 'لياليك العامرة' : 'أيامك العامرة'}</p>
                  <p className="text-[13px] font-bold text-text-on-dark">{unitOf(chain, chain.total)}</p>
                </div>
              </div>
              {moment.others.length ? (
                <p className="relative mt-3 flex flex-wrap justify-center gap-1.5 text-[11.5px] font-bold">
                  {moment.others.map((h) => (
                    <span key={h.chain.key} className="rounded-full bg-gold/15 ring-1 ring-gold/35 px-2.5 py-1 text-gold-light">
                      ومعها {h.chain.label}: {h.m.title}
                    </span>
                  ))}
                </p>
              ) : null}
            </div>

            <div className="relative mt-5 flex gap-2.5">
              <Button variant="gold" className="flex-1" onClick={close}>
                الحمد لله
              </Button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void share(shareText);
                }}
                className="flex-1 min-h-12 inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-btn)] bg-white/10 hover:bg-white/15 text-text-on-dark text-[15px] font-bold transition-colors"
              >
                <Share2 size={16} aria-hidden /> شارك البشرى
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                close();
                openChains();
              }}
              className="relative mt-2 min-h-11 px-3 text-[12.5px] font-semibold text-gold-light/90 hover:text-gold-light"
            >
              سلاسلك كلها
            </button>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
