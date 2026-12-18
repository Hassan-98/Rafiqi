import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { create } from 'zustand';
import {
  BarChart3, BookOpen, ClipboardCheck, Footprints, GraduationCap, HandCoins, HandHeart, HeartHandshake, Moon, RotateCcw, Sun,
  Target, TrendingUp, type LucideIcon,
} from 'lucide-react';
import { motion, AnimatePresence } from '@/lib/motion';
import { Button } from '@/components/ui/Button';
import { Medallion, OrnamentRule, Star8 } from '@/components/ui/Ornament';
import { Mosque } from '@/components/icons/Mosque';
import { useToastStore } from '@/store/toastStore';
import { useCloseOnBack } from '@/lib/overlayBack';
import { useSettingsStore } from '@/store/settingsStore';
import { useMindfulStore } from '@/store/mindfulStore';
import { useAlertSound } from '@/services/notifications/DesktopNotificationService';
import { lastDeepLinkTime } from '@/services/notifications/actions';
import {
  canShowMindful, composeMindful, contextForRoute, dayKey, gendered, nextVariant, recordShown, type MindfulContext,
} from '@/services/mindful';
import { MINDFUL_KICKER, MINDFUL_REMINDERS, MINDFUL_STEPS } from '@/data/mindfulReminders';

/** Each section's seal, so a reminder is known at a glance. */
const ICON: Record<MindfulContext, LucideIcon> = {
  open: Sun,
  quran: BookOpen,
  adhkar: HandHeart,
  awrad: Target,
  qiyam: Moon,
  numbers: BarChart3,
  programs: TrendingUp,
  sadaqah: HandCoins,
  silat: HeartHandshake,
  prayer: Mosque,
  study: Footprints,
  review: ClipboardCheck,
  qada: RotateCcw,
  circles: GraduationCap,
};

const OPEN_DELAY_MS = 1500;
const SECTION_DELAY_MS = 900;
/** A notification / deep link just opened the app: let the user act on it first. */
const DEEP_LINK_GRACE_MS = 2 * 60 * 1000;
const TICK_MS = 34;
/** Pause between salutation, body and quote, in ticks. */
const PAUSE_TICKS = 16;
/** A typist's breath after punctuation, in ticks. */
const PUNCT_TICKS: Record<string, number> = { '،': 5, ',': 5, '؛': 7, '.': 9, '؟': 9, '!': 9, '—': 6, ':': 5 };

const useShown = create<{ shown: { ctx: MindfulContext; variant: number } | null }>(() => ({ shown: null }));
const closeMindful = () => useShown.setState({ shown: null });

/** «تذاكر الإتقان» page: show one now (a given one, or any at random) — never counted in the ledger. */
export function previewMindful(ctx?: MindfulContext, variant?: number): void {
  const all = Object.keys(MINDFUL_REMINDERS) as MindfulContext[];
  const c = ctx ?? all[Math.floor(Math.random() * all.length)];
  const v = variant ?? Math.floor(Math.random() * MINDFUL_REMINDERS[c].length);
  useShown.setState({ shown: { ctx: c, variant: v } });
}

/** Show `ctx` now when services/mindful allows it (plus the live checks). */
function tryShow(ctx: MindfulContext): void {
  const d = useMindfulStore.getState();
  const busy =
    document.visibilityState !== 'visible' ||
    !!useAlertSound.getState().title ||
    !!useShown.getState().shown ||
    !!document.querySelector('[aria-modal="true"]');
  const gate = {
    onboardingComplete: useSettingsStore.getState().onboardingComplete,
    deepLinked: Date.now() - lastDeepLinkTime() < DEEP_LINK_GRACE_MS,
    busy,
  };
  if (!canShowMindful(ctx, d, gate)) return;
  const variant = nextVariant(ctx, d);
  useMindfulStore.setState(recordShown(d, ctx, variant));
  useShown.setState({ shown: { ctx, variant } });
}

/**
 * «تذكرة الإتقان»: lays a full-screen reminder over the app when
 * services/mindful allows — «تذكرة اليوم» from its random morning moment on
 * whatever screen is open, and each section's own when it is opened.
 * Mounted once in App's RootLayout.
 */
export function MindfulReminder() {
  const { pathname, search } = useLocation();
  const shown = useShown((s) => s.shown);
  const gender = useSettingsStore((s) => s.gender);

  useEffect(() => {
    if (!useMindfulStore.getState().firstSeen) useMindfulStore.setState({ firstSeen: dayKey(new Date()) });
  }, []);

  // A section's own reminder, when it is opened.
  useEffect(() => {
    const ctx = contextForRoute(pathname, search);
    if (!ctx || ctx === 'open') return;
    const t = setTimeout(() => tryShow(ctx), SECTION_DELAY_MS);
    return () => clearTimeout(t);
  }, [pathname, search]);

  // «تذكرة اليوم»: checked on every move and each minute, so its moment finds the user wherever they are.
  useEffect(() => {
    const t = setTimeout(() => tryShow('open'), OPEN_DELAY_MS);
    const i = setInterval(() => tryShow('open'), 60_000);
    const onVisible = () => document.visibilityState === 'visible' && setTimeout(() => tryShow('open'), OPEN_DELAY_MS);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(t);
      clearInterval(i);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [pathname]);

  return (
    <AnimatePresence>
      {shown ? (
        <MindfulCard
          key={`${shown.ctx}-${shown.variant}`}
          ctx={shown.ctx}
          variant={shown.variant}
          gender={gender}
          onClose={closeMindful}
        />
      ) : null}
    </AnimatePresence>
  );
}

type Segmenter = new (locale: string, o: { granularity: 'grapheme' }) => { segment(s: string): Iterable<{ segment: string }> };
const Segmenter = (Intl as unknown as { Segmenter?: Segmenter }).Segmenter;

/** Letters with their harakat, so typing never shows a bare letter then its mark. */
function graphemes(s: string): string[] {
  return Segmenter ? Array.from(new Segmenter('ar', { granularity: 'grapheme' }).segment(s), (x) => x.segment) : Array.from(s);
}

function MindfulCard({
  ctx,
  variant,
  gender,
  onClose,
}: {
  ctx: MindfulContext;
  variant: number;
  gender: ReturnType<typeof useSettingsStore.getState>['gender'];
  onClose: () => void;
}) {
  const screen = useRef<HTMLDivElement>(null);
  const c = useMemo(() => composeMindful(ctx, variant, gender), [ctx, variant, gender]);
  /** Every grapheme gets the tick it appears on — punctuation leaves a breath after it. */
  const seg = useMemo(() => {
    const parts = [c.salutation, c.body, c.quote.text].map(graphemes);
    let at = 0;
    const ticks = parts.map((p) => {
      const t = p.map((g) => {
        at += 1 + (PUNCT_TICKS[g] ?? 0);
        return at;
      });
      at += PAUSE_TICKS;
      return t;
    });
    return { parts, ticks, total: at };
  }, [c]);

  const [n, setN] = useState(() =>
    useSettingsStore.getState().reduceMotion || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ? seg.total
      : 0,
  );
  const done = n >= seg.total;
  useEffect(() => {
    if (done) return;
    const id = setInterval(() => setN((x) => x + 1), TICK_MS);
    return () => clearInterval(id);
  }, [done]);

  // Owner 2026-11-18: read whole before it closes; owner 2026-12-14: but never
  // made to wait — a tap (or back/Esc) writes the rest at once, a second closes.
  const doneRef = useRef(done);
  doneRef.current = done;
  const finish = () => setN(seg.total);
  useCloseOnBack(true, () => {
    if (doneRef.current) onClose();
    else finish();
  });
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    document.body.classList.add('modal-open');
    screen.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (doneRef.current) onClose();
      else setN(Number.MAX_SAFE_INTEGER);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.classList.remove('modal-open');
      prev?.focus?.();
    };
  }, [onClose]);

  /** Index of the part the cursor is in now (−1 once all is written). */
  const cursorPart = done ? -1 : seg.ticks.findIndex((t) => t.length && n < t[t.length - 1] + PAUSE_TICKS);
  const typed = (i: number) => {
    const p = seg.parts[i];
    const t = seg.ticks[i];
    let k = 0;
    while (k < t.length && t[k] <= n) k++;
    return (
      <>
        {p.slice(0, k).join('')}
        {cursorPart === i ? (
          <span aria-hidden className="mindful-caret inline-block w-[2.5px] h-[1em] -mb-[0.12em] mx-[1px] rounded-full bg-gold-dark dark:bg-gold-light" />
        ) : null}
        {/* The rest holds its place, so nothing reflows while it is written. */}
        <span className="invisible">{p.slice(k).join('')}</span>
      </>
    );
  };

  const kicker = MINDFUL_KICKER[ctx];
  const ayah = c.quote.kind === 'ayah';
  const Icon = ICON[ctx];
  const steps = MINDFUL_STEPS[ctx];
  const step = gendered(steps[variant % steps.length], gender);
  const intend = () => {
    useToastStore.getState().push({
      kind: 'success',
      title: 'كُتبت لك نيّتها',
      body: '«مَن همّ بحسنةٍ فلم يعملها كتبها الله له عنده حسنةً كاملة» متفق عليه',
      durationMs: 4500,
    });
    onClose();
  };

  return (
    <motion.div
      ref={screen}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={kicker}
      aria-describedby="mindful-text"
      className="fixed inset-0 z-[45] overflow-y-auto overscroll-contain outline-none bg-cream/85 dark:bg-dark-bg/90 backdrop-blur-[6px]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
      onClick={() => !doneRef.current && finish()}
    >
      {/* Clipped layer: backdrop-blur makes this dialog the containing block of
          `fixed` children, so bare stars overflowed it and scrolled both ways. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <Star8 size={260} filled={false} className="absolute -top-24 -end-24 text-gold/[0.12]" />
        <Star8 size={180} filled={false} className="absolute -bottom-16 -start-16 text-teal/[0.08]" />
      </div>
      <div
        className="relative min-h-full w-full max-w-xl mx-auto px-7 sm:px-10 flex flex-col justify-center"
        style={{ paddingTop: 'calc(var(--safe-top) + 2.5rem)', paddingBottom: 'calc(var(--safe-bottom) + 2rem)' }}
      >
        <div className="flex items-center gap-3">
          <Medallion size={52} tone="gold" className="text-gold-dark dark:text-gold-light">
            <Icon size={20} strokeWidth={1.8} aria-hidden />
          </Medallion>
          <p className="text-[13.5px] font-bold text-gold-dark dark:text-gold-light">{kicker}</p>
        </div>

        <div aria-hidden="true" className="mt-6">
          <p className="font-display text-[27px] sm:text-[32px] font-bold leading-tight text-teal-dark dark:text-teal-light">{typed(0)}</p>
          <p className="mt-4 text-[19px] sm:text-[21px] leading-[2] text-text-primary dark:text-text-on-dark text-pretty">{typed(1)}</p>
          <figure
            className={[
              'mt-6 rounded-[var(--radius-card)] bg-white/70 dark:bg-dark-card/70 ring-1 ring-gold/30 px-5 py-4 transition-opacity duration-700',
              n >= (seg.ticks[2][0] ?? 0) ? 'opacity-100' : 'opacity-0',
            ].join(' ')}
          >
            <p
              className={[
                'text-center text-text-primary dark:text-text-on-dark text-balance',
                ayah ? 'font-quran text-[24px] sm:text-[28px] leading-[2.1]' : 'font-ornate text-[20px] sm:text-[22px] leading-[2]',
              ].join(' ')}
            >
              {typed(2)}
            </p>
            <p className={`mt-1 text-center text-[13px] text-text-muted transition-opacity duration-700 ${done ? 'opacity-100' : 'opacity-0'}`}>
              {c.quote.ref}
            </p>
          </figure>
        </div>

        <p id="mindful-text" className="sr-only">
          {`${c.salutation} ${c.body} ${c.quote.text} (${c.quote.ref}). خطوة اليوم: ${step}`}
        </p>

        {done ? (
          <motion.div className="mt-6 flex flex-col gap-4" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
            <OrnamentRule className="mx-10" />
            <div className="rounded-[var(--radius-inner)] bg-teal/[0.08] dark:bg-teal/15 px-4 py-3">
              <p className="text-[11.5px] font-bold text-teal dark:text-teal-light">خطوة اليوم</p>
              <p className="mt-0.5 text-[15.5px] leading-relaxed text-text-primary dark:text-text-on-dark text-pretty">{step}</p>
            </div>
            <div className="flex flex-col items-center gap-1">
              <Button onClick={intend} className="min-w-56">
                نويتُها، بإذن الله
              </Button>
              <button type="button" onClick={onClose} className="min-h-11 px-4 text-[13px] font-semibold text-text-muted hover:text-text-secondary">
                ليس الآن
              </button>
            </div>
          </motion.div>
        ) : (
          <p className="mt-8 text-center text-[12px] text-text-muted">اضغط في أي مكان لإظهار النص كاملاً</p>
        )}
      </div>
    </motion.div>
  );
}
