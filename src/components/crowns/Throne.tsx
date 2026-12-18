import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { useNavigate } from 'react-router';
import { ChevronLeft } from 'lucide-react';
import { motion, AnimatePresence } from '@/lib/motion';
import { OrnamentRule, SectionTitle, Star8 } from '@/components/ui/Ornament';
import { Button } from '@/components/ui/Button';
import { Sparkle } from '@/components/ui/Sparkle';
import { useCloseOnBack } from '@/lib/overlayBack';
import { CrownEmblem } from '@/components/crowns/CrownEmblem';
import { momentKey, myThrone, newlyWon, royalTitle, samePerson, shiftKey, type CrownPeriod, type Person, type Reign, type Throne } from '@/services/crowns';
import { crownKeys, useCrowns, useLeaderboardStore, useReign } from '@/services/leaderboard';
import { useBadgeCelebrationStore } from '@/services/BadgeEngine';
import { isSupabaseConfigured } from '@/services/supabaseClient';
import { useSettingsStore } from '@/store/settingsStore';
import { toast } from '@/store/toastStore';
import { toArabicDigits as ar } from '@/utils/arabicFormat';

/**
 * «العرش» — the prize of the race. Whoever finished yesterday, last week or
 * last month first sits on that throne until the period running now closes:
 * win it again and the throne stays, else it passes on (crowns.reignOf).
 * Everyone on the board sees the thrones on Home (ThroneCard); the one who
 * sits on them wears «الحُلّة الملكية»: a title and a gold frame on Home
 * (RoyalPlaque), and for the week's and month's thrones the royal colours of
 * the whole app — the month's with a gold dock (App.tsx → html[data-reign]).
 */

const PAST: Record<CrownPeriod, string> = { day: 'أمس', week: 'الأسبوع الماضي', month: 'الشهر الماضي' };
const NOW: Record<CrownPeriod, string> = { day: 'اليوم', week: 'هذا الأسبوع', month: 'هذا الشهر' };
const WORD: Record<CrownPeriod, string> = { day: 'اليوم', week: 'الأسبوع', month: 'الشهر' };
const END: Record<CrownPeriod, string> = { day: 'منتصف الليل', week: 'نهاية الجمعة', month: 'آخر الشهر' };
const TAB: Record<CrownPeriod, string> = { day: 'today', week: 'week', month: 'month' };
/** The month in the middle, raised: day · month · week from the right. */
const SEATS: CrownPeriod[] = ['day', 'month', 'week'];
const WEIGHT: Record<CrownPeriod, number> = { day: 1, week: 2, month: 3 };

const nameOf = (w: Person) => (w.isMe ? 'أنت' : (w.name ?? 'مجهول'));
const times = (n: number) => (n === 2 ? 'مرتان متتاليتان' : `${ar(n)} ${n <= 10 ? 'مرات متتالية' : 'مرة متتالية'}`);
const field = (n: number) => `${ar(n)} ${n <= 10 ? 'مشاركين' : 'مشاركاً'}`;

function useFemale() {
  return useSettingsStore((s) => s.gender) === 'female';
}

/** The throne I sit on now (highest), when the attire is worn. */
export function useMyReign(): { period: CrownPeriod; throne: Throne } | null {
  const reign = useReign();
  const on = useSettingsStore((s) => s.royalAttire);
  const p = myThrone(reign);
  return on && p ? { period: p, throne: reign[p]! } : null;
}

// ── «العرش» on Home ─────────────────────────────────────────────────────────
export function ThroneCard() {
  const navigate = useNavigate();
  const join = useSettingsStore((s) => s.leaderboardJoin);
  const log = useLeaderboardStore((s) => s.crownLog);
  const reign = useReign();
  const live = useCrowns();
  if (!isSupabaseConfigured || !join || !log) return null;
  const mine = myThrone(reign);

  return (
    <section className="flex flex-col gap-2.5">
      <SectionTitle
        title="العرش"
        subtitle="لمن تصدّر آخر يوم وأسبوع وشهر، ويُنزع إن سُبق"
        action={
          <button
            type="button"
            onClick={() => navigate('/leaderboard')}
            className="inline-flex items-center gap-0.5 text-xs font-semibold text-teal dark:text-teal-light min-h-9 px-1"
          >
            الترتيب <ChevronLeft size={14} />
          </button>
        }
      />
      <div className="relative isolate overflow-hidden rounded-[var(--radius-card)] bg-[image:var(--gradient-night)] ring-1 ring-gold/45 shadow-[var(--shadow-md)] text-text-on-dark px-3 pt-4 pb-3">
        <span aria-hidden className="pointer-events-none absolute inset-0 -z-10">
          <span className="lattice lattice-fade text-gold" />
          <span className="absolute inset-x-10 -top-16 h-32 rounded-full bg-gold/20 blur-3xl" />
        </span>

        <ol className="grid grid-cols-3 items-end gap-2" aria-label="أصحاب العروش">
          {SEATS.map((p) => (
            <Seat key={p} period={p} throne={reign[p]} leader={live[p]?.who ?? null} onOpen={() => navigate(`/leaderboard?tab=${TAB[p]}`)} />
          ))}
        </ol>

        <p className="relative mt-3 rounded-[var(--radius-inner)] bg-white/[0.06] ring-1 ring-gold/20 px-3 py-2 text-center text-[12px] leading-relaxed text-text-on-dark/85 text-pretty">
          {mine
            ? `عرش ${WORD[mine]} لك، ويبقى إن بقيت الأول ${NOW[mine]} حتى ${END[mine]}`
            : 'تصدّر اليوم حتى منتصف الليل تجلس غداً على عرشه، وكذلك الأسبوع والشهر'}
        </p>
      </div>
    </section>
  );
}

function Seat({ period, throne, leader, onOpen }: { period: CrownPeriod; throne?: Throne; leader: Person | null; onOpen: () => void }) {
  const female = useFemale();
  const who = throne?.won.who;
  const me = !!who?.isMe;
  const raised = period === 'month';
  // The holder's own title by their gender is unknown — the masculine form stands for the seat; mine follows my gender.
  const title = royalTitle(period, me && female);
  const holds = !!who && !!leader && samePerson(leader, who);

  return (
    <li className="min-w-0">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`عرش ${PAST[period]}: ${who ? `${nameOf(who)}، ${title}` : 'شاغر'}`}
        className={[
          'relative w-full min-w-0 flex flex-col items-center text-center rounded-[var(--radius-inner)] px-1.5 pb-2.5 transition-colors',
          raised ? 'pt-3' : 'pt-2',
          me ? 'bg-gold/15 ring-1 ring-gold/60' : 'bg-white/[0.04] ring-1 ring-white/[0.07] hover:bg-white/[0.07]',
        ].join(' ')}
      >
        <span className={['relative flex items-end justify-center', raised ? 'h-16' : 'h-12'].join(' ')}>
          {who ? <span aria-hidden className="absolute inset-x-0 bottom-0 mx-auto h-8 w-12 rounded-full bg-gold/25 blur-xl" /> : null}
          <span className={who ? 'relative' : 'relative opacity-30 grayscale'}>
            <CrownEmblem emblem={{ periods: [period], dominant: false }} size={raised ? 40 : 30} animate={!!who} />
          </span>
        </span>
        <span className={['mt-1 font-display font-bold leading-tight text-gold-light', raised ? 'text-[14px]' : 'text-[12.5px]'].join(' ')}>{title}</span>
        <span className="mt-1 w-full truncate text-[13px] font-bold text-text-on-dark">{who ? nameOf(who) : 'العرش شاغر'}</span>
        <span className="mt-0.5 text-[10.5px] text-text-on-dark/60 font-counter tabular-nums">
          {throne ? (throne.reign > 1 ? times(throne.reign) : `${ar(throne.won.points)} نقطة`) : PAST[period]}
        </span>
        <span
          className={[
            'mt-2 w-full truncate rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold',
            holds ? 'bg-gold/20 text-gold-light' : 'bg-white/[0.06] text-text-on-dark/75',
          ].join(' ')}
        >
          {leader ? (holds ? (who?.isMe ? 'تحمي عرشك' : 'يحمي عرشه') : `يتقدّم: ${nameOf(leader)}`) : 'لا متصدّر بعد'}
        </span>
      </button>
    </li>
  );
}

// ── the frame and title on Home's greeting ─────────────────────────────────
export function RoyalPlaque() {
  const mine = useMyReign();
  const female = useFemale();
  if (!mine) return null;
  const { period, throne } = mine;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[image:var(--gradient-gold)] ps-1.5 pe-3 min-h-7 text-[12px] font-bold text-[#2a1d05] shadow-[var(--shadow-glow-gold)]">
        <CrownEmblem emblem={{ periods: [period], dominant: false }} size={19} />
        {royalTitle(period, female)}
        {throne.reign > 1 ? <span className="font-counter tabular-nums opacity-80">×{ar(throne.reign)}</span> : null}
      </span>
      <span className="text-[11px] text-gold-dark dark:text-gold-light">على العرش حتى {END[period]}</span>
    </span>
  );
}

/** Home's header in its gold frame while I reign. */
export function royalFrame(on: boolean): string {
  return on
    ? 'relative rounded-[var(--radius-card)] px-3.5 py-3 ring-1 ring-gold/60 bg-[image:var(--gradient-gold-soft)] shadow-[var(--shadow-glow-gold)]'
    : '';
}

// ── the coronation, once per throne; a quiet note when one passes on ───────
export function ReignMoment() {
  const navigate = useNavigate();
  const reign = useReign();
  const log = useLeaderboardStore((s) => s.crownLog);
  const seen = useLeaderboardStore((s) => s.crownMoments);
  const on = useSettingsStore((s) => s.royalAttire);
  const female = useFemale();
  const badgeBusy = useBadgeCelebrationStore((s) => s.queue.length > 0);
  const reduceSetting = useSettingsStore((s) => s.reduceMotion);
  const [shown, setShown] = useState<Throne | null>(null);
  const [burst, setBurst] = useState(false);
  // The running period's crowning (CrownMoment) speaks first; one moment at a time.
  const crowning = newlyWon(useCrowns(), seen).length > 0;

  const fresh = useMemo(() => freshThrones(reign, seen), [reign, seen]);
  const lost = useMemo(() => lostThrones(reign, log?.won ?? {}, seen), [reign, log, seen]);

  const remember = (keys: string[]) =>
    useLeaderboardStore.setState((s) => ({ crownMoments: [...s.crownMoments.filter((k) => !keys.includes(k)), ...keys].slice(-40) }));

  useEffect(() => {
    if (shown || badgeBusy || crowning || (!fresh.length && !lost.length)) return;
    const t = setTimeout(() => {
      if (lost.length) {
        remember(lost.map((p) => `unreign|${momentKey(p, crownKeys()[p])}`));
        const p = lost[lost.length - 1];
        const to = reign[p]?.won.who;
        toast.info(to ? `انتقل عرش ${WORD[p]} إلى ${nameOf(to)}` : `خلا عرش ${WORD[p]}`, `تصدّر ${NOW[p]} يعد إليك، والسباق إلى الخير لا ينتهي`);
      }
      if (!fresh.length) return;
      const top = fresh[fresh.length - 1];
      if (top.period === 'day') {
        remember(fresh.map((x) => `reign|${momentKey(x.period, x.key)}`));
        toast.success(`صرت ${royalTitle('day', female)}`, 'تصدّرت أمس، فلك عرش اليوم حتى منتصف الليل');
        return;
      }
      setShown(top);
    }, 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh, lost, shown, badgeBusy, crowning]);

  const reduced = reduceSetting || (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    if (!shown || reduced) return;
    const t1 = setTimeout(() => setBurst(true), 850);
    const t2 = setTimeout(() => setBurst(false), 1900);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [shown, reduced]);

  const close = () => {
    if (!shown) return;
    remember(fresh.map((x) => `reign|${momentKey(x.period, x.key)}`));
    setShown(null);
  };
  useCloseOnBack(!!shown, close);
  useEffect(() => {
    if (!shown) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const p = shown?.period;
  return (
    <AnimatePresence>
      {shown && p ? (
        <motion.div
          key="reign-moment"
          className="fixed inset-0 z-[80] flex items-center justify-center px-6 bg-black/65 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={close}
          dir="rtl"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reign-moment-title"
            className="relative w-full max-w-sm max-h-[90dvh] overflow-y-auto overflow-x-hidden no-scrollbar rounded-[var(--radius-card)] bg-[image:var(--gradient-night)] ring-1 ring-gold/50 shadow-[var(--shadow-lg)] px-6 pt-6 pb-6 text-center text-text-on-dark"
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e: MouseEvent) => e.stopPropagation()}
          >
            <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
              <span className="lattice lattice-fade text-gold" />
              <Star8 size={150} filled={false} className="absolute -top-12 -start-12 text-gold/15" />
              <Star8 size={100} filled={false} className="absolute -bottom-10 -end-10 text-gold/12" />
            </span>

            <p className="relative text-[12px] font-bold text-gold-light/90">الأول في ترتيب {PAST[p]}</p>
            <div className="relative mt-2 mx-auto flex h-[176px] w-[176px] items-center justify-center">
              <span aria-hidden className="absolute inset-6 rounded-full bg-gold/30 blur-2xl badge-glow" />
              <span aria-hidden className="crown-ring opacity-0 absolute inset-8 rounded-full ring-2 ring-gold-light/70" />
              <span className="crown-descend relative">
                <CrownEmblem emblem={{ periods: [p], dominant: true }} size={p === 'month' ? 96 : 112} />
              </span>
              <Sparkle show={burst} count={16} size={5} color="var(--color-gold-light)" />
            </div>
            <h2 id="reign-moment-title" className="relative mt-1 font-display text-[28px] font-bold leading-tight text-gold-light">
              {female ? 'صرتِ' : 'صرت'} {royalTitle(p, female)}
            </h2>
            <p className="relative mt-2 text-[13.5px] leading-relaxed text-text-on-dark/80 text-pretty">
              تصدّرت {PAST[p]} بين {field(shown.won.total)}، فلك عرشه حتى {END[p]}. لبس التطبيق حُلّتك الملكية: لقبك وإطارك الذهبي
              وألوان الملوك{p === 'month' ? ' وشريط التنقّل الذهبي' : ''}. فإن تصدّرت {NOW[p]} أيضاً بقي العرش لك، وإلا انتقل إلى من سبقك.
            </p>
            {shown.reign > 1 ? (
              <p className="relative mt-3 inline-flex rounded-full bg-gold/15 ring-1 ring-gold/35 px-3 py-1 text-[12px] font-bold text-gold-light">
                على العرش {times(shown.reign)}
              </p>
            ) : null}
            {!on ? <p className="relative mt-2 text-[11.5px] text-text-on-dark/60">الحُلّة الملكية متوقفة من الإعدادات</p> : null}

            <OrnamentRule className="relative my-4 mx-8" />
            <p className="relative font-quran text-[19px] leading-loose text-gold-light">﴿وَفِي ذَٰلِكَ فَلْيَتَنَافَسِ الْمُتَنَافِسُونَ﴾</p>
            <p className="relative text-[11px] text-text-on-dark/60">المطففين: ٢٦</p>
            <p className="relative mt-3 text-[12px] leading-relaxed text-text-on-dark/75 text-pretty">
              الترتيب حافزٌ على المسارعة في الخير، لا ميزانٌ للقبول. فأخلص نيتك، واسأل الله أن يتقبّل منك.
            </p>

            <div className="relative mt-5 flex gap-2.5">
              <Button
                variant="gold"
                className="flex-1"
                onClick={() => {
                  close();
                  navigate(`/leaderboard?tab=${TAB[p]}`);
                }}
              >
                الترتيب
              </Button>
              <button
                type="button"
                onClick={close}
                className="flex-1 min-h-12 rounded-[var(--radius-btn)] bg-white/10 hover:bg-white/15 text-text-on-dark text-[15px] font-bold transition-colors"
              >
                الحمد لله
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

/** My thrones not yet celebrated, day → month. */
function freshThrones(reign: Reign, seen: readonly string[]): Throne[] {
  return (['day', 'week', 'month'] as CrownPeriod[])
    .map((p) => reign[p])
    .filter((t): t is Throne => !!t && t.won.who.isMe && !seen.includes(`reign|${momentKey(t.period, t.key)}`))
    .sort((a, b) => WEIGHT[a.period] - WEIGHT[b.period]);
}

/** Thrones I sat on through the period before and that passed on now (noted once). */
function lostThrones(reign: Reign, won: Record<string, { who: Person } | null>, seen: readonly string[]): CrownPeriod[] {
  const keys = crownKeys();
  return (['day', 'week', 'month'] as CrownPeriod[]).filter((p) => {
    const before = won[momentKey(p, shiftKey(p, keys[p], -2))];
    return !!before?.who.isMe && !reign[p]?.won.who.isMe && !seen.includes(`unreign|${momentKey(p, keys[p])}`);
  });
}
