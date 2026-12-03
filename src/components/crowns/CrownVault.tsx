import { useEffect, useRef, useState } from 'react';
import { parseISO } from 'date-fns';
import { ChevronDown } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { SectionTitle } from '@/components/ui/Ornament';
import { CrownEmblem, useMyEmblem } from '@/components/crowns/CrownEmblem';
import { CROWN_PERIODS, crownTitle, lastDayOf, streakText, type CrownPeriod, type CrownWin } from '@/services/crowns';
import { useCrownVault } from '@/services/leaderboard';
import { rangeLabel } from '@/services/selfRace';
import { ARABIC_MONTHS } from '@/services/statsService';
import { toArabicDigits as ar } from '@/utils/arabicFormat';

const dayFmt = new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' });
const UNTIL: Record<CrownPeriod, string> = { day: 'حتى ينتهي اليوم', week: 'حتى ينتهي الأسبوع مساء الجمعة', month: 'حتى ينتهي الشهر' };
const SHOWN = 5;

/** «الأحد ٣٠ نوفمبر» / «أسبوع ٢١ – ٢٧ نوفمبر» / «نوفمبر ٢٠٢٦». */
function whenOf(w: Pick<CrownWin, 'period' | 'key'>): string {
  const start = parseISO(w.key);
  if (w.period === 'day') return dayFmt.format(start);
  if (w.period === 'week') return `أسبوع ${rangeLabel(start, parseISO(lastDayOf('week', w.key)))}`;
  return `${ARABIC_MONTHS[start.getMonth()]} ${ar(start.getFullYear())}`;
}

const people = (n: number) => (n === 2 ? 'مشاركَين' : `${ar(n)} ${n <= 10 ? 'مشاركين' : 'مشاركاً'}`);

/**
 * «خزانة تيجانك» (owner 2026-12-03: losing today's crown left no sign of the
 * days, weeks and months already won). Every finished period I ended first in
 * stays here: the count and longest run per crown, the crowns held right now
 * and what keeps them, and the record of each crowning. From the crown log
 * (leaderboard.ts → crowns.ts `vaultOf`).
 */
export function CrownVault({ focus = false }: { focus?: boolean }) {
  const vault = useCrownVault();
  const live = useMyEmblem();
  const [all, setAll] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const ready = !!vault;
  useEffect(() => {
    if (!focus || !ready) return;
    // After the board above has laid out, or the scroll lands short.
    const t = setTimeout(() => ref.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 450);
    return () => clearTimeout(t);
  }, [focus, ready]);
  if (!vault) return null;
  const wins = all ? vault.wins : vault.wins.slice(0, SHOWN);

  return (
    <section ref={ref} className="flex flex-col gap-2.5 scroll-mt-20" aria-labelledby="crown-vault-title">
      <SectionTitle title={<span id="crown-vault-title">خزانة تيجانك</span>} subtitle="ما تُوِّجت به حين انتهت مدّته يبقى لك" />
      <Card className="p-3 flex flex-col gap-3">
        <ul className="grid grid-cols-3 gap-2">
          {CROWN_PERIODS.map((p) => {
            const n = vault.count[p];
            return (
              <li key={p} className={['rounded-2xl px-1.5 pt-3 pb-2.5 flex flex-col items-center text-center', n ? 'bg-[image:var(--gradient-gold-soft)] ring-1 ring-gold/30' : 'bg-cream-dark/50 dark:bg-dark-surface'].join(' ')}>
                <span className={['h-14 flex items-end justify-center', n ? '' : 'opacity-35 grayscale'].join(' ')}>
                  <CrownEmblem emblem={{ periods: [p], dominant: false }} size={34} animate={false} />
                </span>
                <span className="mt-1.5 font-counter text-[24px] font-bold leading-none tabular-nums text-gold-dark dark:text-gold-light">{ar(n)}</span>
                <span className="mt-1 text-[12px] font-bold text-text-primary dark:text-text-on-dark">{crownTitle([p])}</span>
                <span className="mt-0.5 min-h-[1.25rem] text-[10.5px] leading-tight text-text-muted text-pretty">
                  {vault.best[p] >= 2 ? `أطولها ${streakText(p, vault.best[p])}` : n ? '' : 'لم يُنَل بعد'}
                </span>
              </li>
            );
          })}
        </ul>

        {live ? (
          <p className="flex items-center gap-2.5 rounded-xl bg-gold/10 ring-1 ring-gold/30 px-3 py-2 text-[12px] leading-relaxed text-text-secondary dark:text-text-on-dark/85 text-pretty">
            <CrownEmblem emblem={live} size={20} />
            <span>
              <b className="text-gold-dark dark:text-gold-light">{crownTitle(live.periods)}</b> بيدك الآن، ويُحفظ هنا إن بقيت في المقدمة{' '}
              {live.periods.length === 1 ? UNTIL[live.periods[0]] : 'حتى تنتهي مدّته'}.
            </span>
          </p>
        ) : null}

        {vault.wins.length ? (
          <div className="flex flex-col">
            <p className="px-1 pb-1 text-[11.5px] font-bold text-text-muted">سجلّ التتويج</p>
            <ol className="flex flex-col">
              {wins.map((w, i) => (
                <li key={`${w.period}|${w.key}`} className={['flex items-center gap-3 px-1 py-2', i > 0 ? 'border-t border-black/[0.05] dark:border-white/[0.06]' : ''].join(' ')}>
                  <span className="w-9 flex justify-center shrink-0">
                    <CrownEmblem emblem={{ periods: [w.period], dominant: false }} size={20} animate={false} />
                  </span>
                  <span className="flex-1 min-w-0 flex flex-col">
                    <span className="text-[13px] font-bold text-text-primary dark:text-text-on-dark">{crownTitle([w.period])}</span>
                    <span className="text-[11.5px] text-text-muted truncate">{whenOf(w)}</span>
                  </span>
                  <span className="flex flex-col items-end shrink-0">
                    <span className="font-counter text-[13px] font-bold tabular-nums text-gold-dark dark:text-gold-light">{ar(w.won.points)} نقطة</span>
                    <span className="text-[10.5px] text-text-muted">بين {people(w.won.total)}</span>
                  </span>
                </li>
              ))}
            </ol>
            {vault.wins.length > SHOWN ? (
              <button
                type="button"
                onClick={() => setAll((v) => !v)}
                aria-expanded={all}
                className="self-center mt-1 min-h-9 px-3 inline-flex items-center gap-1 text-[12px] font-semibold text-teal dark:text-teal-light"
              >
                {all ? 'أقلّ' : `السجلّ كاملاً (${ar(vault.wins.length)})`}
                <ChevronDown size={14} className={`transition-transform duration-200 ${all ? 'rotate-180' : ''}`} aria-hidden />
              </button>
            ) : null}
          </div>
        ) : !live ? (
          <p className="px-1 text-[12px] leading-relaxed text-text-muted text-pretty">
            لم تُتوَّج بعد. من كان الأول حين ينتهي يومه أو أسبوعه أو شهره حُفظ له تاجه هنا، ولا يزول.
          </p>
        ) : null}
      </Card>
    </section>
  );
}

/** One line of the vault where the live crown sits (Home card, «أنا»): each crown won and how often. */
export function CrownTally({ onAccent = false }: { onAccent?: boolean }) {
  const vault = useCrownVault();
  if (!vault?.wins.length) return null;
  const held = CROWN_PERIODS.filter((p) => vault.count[p]).reverse();
  const label = `في خزانتك: ${held.map((p) => `${crownTitle([p])} ${ar(vault.count[p])}`).join('، ')}`;
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={['inline-flex items-center gap-2.5 text-[11px] font-semibold', onAccent ? 'text-text-on-dark/85' : 'text-text-muted'].join(' ')}
    >
      في خزانتك
      {held.map((p) => (
        <span key={p} aria-hidden className="inline-flex items-center gap-0.5">
          <CrownEmblem emblem={{ periods: [p], dominant: false }} size={15} animate={false} />
          <span className={['font-counter font-bold tabular-nums', onAccent ? 'text-gold-light' : 'text-gold-dark dark:text-gold-light'].join(' ')}>×{ar(vault.count[p])}</span>
        </span>
      ))}
    </span>
  );
}
