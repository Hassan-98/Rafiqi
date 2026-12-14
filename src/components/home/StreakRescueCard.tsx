import { useNavigate } from 'react-router';
import { Sprout, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { SectionTitle } from '@/components/ui/Ornament';
import { ChainBar, ChainRing } from '@/components/streaks/ChainBeads';
import { unitOf } from '@/components/streaks/MilestoneMoment';
import { useOverallChain, type Chain } from '@/components/streaks/useChains';
import { useRescueOffers, rescueMultiplier, RESCUE_RATE, type RescueOffer } from '@/services/streakRescue';
import { gendered } from '@/services/mindful';
import { FIRST_STEPS, easeFor, type ChainBreak } from '@/services/streakJourney';
import { days, nights } from '@/services/insightsEngine';
import { useStreakRescueStore } from '@/store/streakRescueStore';
import { useTargetsStore, RESCUE_WINDOW } from '@/store/targetsStore';
import { useSettingsStore } from '@/store/settingsStore';
import { formatNumberAr, toArabicDigits } from '@/services/statsService';

/**
 * Home, when a chain broke: first the gentle moment for «عبادتك اليومية»
 * (no blame — what was kept, an authentic word, one small step to begin
 * again; it stays until the new run passes the old one, or is set aside),
 * then the rescue offers still inside their week (أذكار، قيام، أوراد): do
 * today's amount +25% per missed day and the chain comes back.
 */
export function StreakRescueCard() {
  const offers = useRescueOffers();
  const overall = useOverallChain();
  const dismissed = useStreakRescueStore((s) => s.dismissed);
  const brk = overall.brk && dismissed['break:overall'] !== overall.brk.endedOn ? overall.brk : null;
  if (!brk && offers.length === 0) return null;
  return (
    <section className="flex flex-col gap-2.5">
      <SectionTitle
        title={brk ? 'لا بأس، نبدأ من جديد' : 'سلسلتك في انتظارك'}
        subtitle={brk ? 'ما مضى محفوظ، والعبرة بما بعده' : 'زِد اليوم قليلاً فتعود متصلة'}
      />
      {brk ? <BreakCard chain={overall} brk={brk} /> : null}
      {offers.map((o) => (
        <OfferCard key={o.key} offer={o} />
      ))}
    </section>
  );
}

function BreakCard({ chain, brk }: { chain: Chain; brk: ChainBreak }) {
  const navigate = useNavigate();
  const gender = useSettingsStore((s) => s.gender);
  const dismiss = useStreakRescueStore((s) => s.dismiss);
  const ease = easeFor(brk.endedOn);
  const restarted = chain.current > 0;
  return (
    <div className="relative rounded-[var(--radius-card)] p-4 ring-1 ring-gold/30 bg-[image:var(--gradient-hero-light)] dark:bg-[image:var(--gradient-hero-dark)] flex flex-col gap-3">
      <button
        type="button"
        onClick={() => dismiss('break:overall', brk.endedOn)}
        aria-label="إخفاء"
        className="absolute top-2 end-2 w-9 h-9 rounded-xl inline-flex items-center justify-center text-text-muted hover:bg-black/5 dark:hover:bg-white/10"
      >
        <X size={16} />
      </button>
      <div className="flex items-start gap-3 pe-8">
        <span className="w-11 h-11 rounded-2xl bg-teal/12 text-teal dark:text-teal-light inline-flex items-center justify-center shrink-0">
          <Sprout size={20} aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-[15px] font-bold text-text-primary dark:text-text-on-dark text-pretty">
            {restarted
              ? gendered(`{بدأتَ|بدأتِ} من جديد: ${unitOf(chain, chain.current)} بعد سلسلة ${unitOf(chain, brk.lost)}`, gender)
              : `توقّفت سلسلتك عند ${unitOf(chain, brk.lost)}، وما مضى لم يضِع`}
          </p>
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-text-secondary dark:text-text-on-dark/80 text-pretty">{gendered(ease.line, gender)}</p>
        </div>
      </div>

      <figure className="rounded-[var(--radius-inner)] bg-white/70 dark:bg-white/[0.05] px-3 py-2.5 text-center">
        <blockquote className={['text-text-primary dark:text-text-on-dark text-balance', ease.quote.ayah ? 'font-quran text-[18px] leading-loose' : 'font-ornate text-[16px] leading-relaxed'].join(' ')}>
          {ease.quote.text}
        </blockquote>
        <figcaption className="mt-0.5 text-[11px] text-text-muted">{ease.quote.ref}</figcaption>
      </figure>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-[var(--radius-inner)] bg-white/60 dark:bg-dark-surface px-3 py-2">
          <p className="text-[10.5px] text-text-muted">أيامك العامرة، محفوظة</p>
          <p className="font-counter text-[15px] font-bold text-gold-dark dark:text-gold-light">{unitOf(chain, chain.total)}</p>
        </div>
        <div className="rounded-[var(--radius-inner)] bg-white/60 dark:bg-dark-surface px-3 py-2">
          <p className="text-[10.5px] text-text-muted">أطول سلسلة لك</p>
          <p className="font-counter text-[15px] font-bold text-gold-dark dark:text-gold-light">{unitOf(chain, chain.best)}</p>
        </div>
      </div>

      {restarted ? (
        <div className="flex items-center gap-2.5">
          <ChainBar current={chain.current} pendingToday={!chain.doneToday} />
          <span className="text-[11.5px] text-text-muted">
            {chain.doneToday ? 'يومك احتُسب، تقبّل الله' : gendered('{أكمل|أكملي} اليوم لتتصل', gender)}
          </span>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <p className="text-[11.5px] font-semibold text-text-secondary dark:text-text-on-dark/75">
            {gender === 'female' ? 'ابدئي بخطوة يسيرة:' : 'ابدأ بخطوة يسيرة:'}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {FIRST_STEPS.map((s) => (
              <button
                key={s.to}
                type="button"
                onClick={() => navigate(s.to)}
                className="min-h-11 rounded-xl bg-white dark:bg-dark-card px-3 py-1.5 text-start ring-1 ring-black/[0.05] dark:ring-white/[0.07] hover:bg-teal/5"
              >
                <span className="block text-[12.5px] font-semibold text-text-primary dark:text-text-on-dark">{s.label}</span>
                <span className="block text-[10.5px] text-text-muted">{gendered(s.hint, gender)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function OfferCard({ offer: o }: { offer: RescueOffer }) {
  const navigate = useNavigate();
  const dismiss = useStreakRescueStore((s) => s.dismiss);
  const acceptRescue = useTargetsStore((s) => s.acceptRescue);
  const female = useSettingsStore((s) => s.gender) === 'female';
  const pct = Math.round(rescueMultiplier(o.step) * 100);
  const daysLeft = RESCUE_WINDOW - o.step + 1;
  const needsAccept = !!o.targetId && !o.accepted;
  const progress = Math.min(100, Math.round((o.done / Math.max(1, o.required)) * 100));
  const lost = o.key === 'qiyam' ? nights(o.lost) : days(o.lost);

  return (
    <div className="rounded-[var(--radius-card)] p-3.5 ring-1 ring-gold/35 bg-white dark:bg-dark-card shadow-[var(--shadow-xs)] flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <ChainRing current={o.lost} size={52}>
          <span className="font-counter text-[15px] font-bold text-gold-dark dark:text-gold-light tabular-nums">{toArabicDigits(o.lost)}</span>
        </ChainRing>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold text-gold-dark dark:text-gold-light">سلسلة {lost} في انتظارك</p>
          <p className="text-[15px] font-bold text-text-primary dark:text-text-on-dark truncate">{o.title}</p>
          <p className="mt-0.5 text-[12px] leading-relaxed text-text-secondary dark:text-text-on-dark/75 text-pretty">
            {female ? 'أتمّي' : 'أتمّ'} اليوم {formatNumberAr(o.required)} {o.unit} ({toArabicDigits(pct)}٪ من المعتاد) فتعود متصلة كأنها لم تنقطع.
            الزيادة ثمن السلسلة لا نافلة.
          </p>
        </div>
      </div>

      {!needsAccept ? (
        <div>
          <div className="h-1.5 rounded-full bg-cream-dark/60 dark:bg-dark-surface overflow-hidden" aria-hidden>
            <div className="h-full rounded-full bg-[image:var(--gradient-gold)] transition-[width] duration-300" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-1 font-counter tabular-nums text-[11px] text-text-muted">
            {formatNumberAr(Math.min(o.done, o.required))} / {formatNumberAr(o.required)} {o.unit}
          </p>
        </div>
      ) : null}

      <p className="text-[10.5px] text-text-muted">
        {daysLeft > 1
          ? `يرتفع المطلوب ${toArabicDigits(RESCUE_RATE * 100)}٪ عن كل يوم يمرّ، وينتهي العرض بعد ${days(daysLeft - 1)}`
          : 'آخر يوم للعرض'}
      </p>

      <div className="flex items-center gap-2">
        <Button
          variant="gold"
          size="sm"
          haptic="light"
          onClick={() => {
            if (needsAccept && o.targetId) acceptRescue(o.targetId);
            navigate(o.to);
          }}
        >
          {needsAccept ? 'قبول التحدي' : 'استعدها الآن'}
        </Button>
        <Button variant="ghost" size="sm" haptic="light" onClick={() => dismiss(o.key, o.dayKey)}>
          ليس اليوم
        </Button>
      </div>
    </div>
  );
}
