import { useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Plus, Sparkles } from 'lucide-react';
import { motion } from '@/lib/motion';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Medallion } from '@/components/ui/Ornament';
import { TextArea, TextInput } from '@/components/ui/TextInput';
import { Pill, fieldClass } from '@/components/study/studyUi';
import { toArabicDigits } from '@/utils/arabicFormat';
import { toast } from '@/store/toastStore';
import { useFridayReviewStore } from '@/store/fridayReviewStore';
import { MUHASABA_ATHAR, SLIP_CAUSES, STEP_TEXT, type SourcedText } from '@/services/fridayReviewContent';
import { shiftWeek, type Pickable, type WeekCompare, type Week } from '@/services/fridayReview';
import {
  intentionsOf, newId, overallKept, suggestIntentions, verdictOf, type Intention, type Kept,
} from '@/services/fridayIntentions';
import { IntentionsList, useProgress, useReviewInput } from './IntentionsList';
import { Questions } from './MuhasabaForm';
import { iconFor } from './ReviewParts';

type StepId = 'close' | 'wins' | 'slip' | 'questions' | 'next';
const TITLE: Record<StepId, string> = {
  close: 'عزائم الأسبوع الذي مضى',
  wins: 'ما أحمد الله عليه',
  slip: 'ما أستدركه',
  questions: 'وقفة صادقة',
  next: 'عزائم الأسبوع القادم',
};
const MAX = 3;
const KEPT_OPTS: { v: Kept; l: string }[] = [
  { v: 'yes', l: 'وفّيت' },
  { v: 'partly', l: 'بعضه' },
  { v: 'no', l: 'لم أوفَّق' },
];
const EMPTY: Intention[] = [];

function Quote({ t }: { t: SourcedText }) {
  return (
    <p className="rounded-[var(--radius-inner)] bg-gold/[0.08] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-text-secondary dark:text-text-on-dark/85 text-pretty">
      {t.quran ? <span className="font-quran text-[16px]">﴿{t.text}﴾</span> : t.text}{' '}
      <span className="text-[11px] text-text-muted">— {t.source}</span>
    </p>
  );
}

export interface RitualData {
  cmp: WeekCompare;
  /** Plug-in sections (صلة الرحم…) that rose this week, for «ما أحمد الله عليه». */
  risen: { id: string; label: string; value: string; phrase: string }[];
  weak: Pickable | null;
  /** The weakest door's numbers, this week and last. */
  weakText?: { now: string; prev?: string };
  male: boolean;
  /** The page's own «أتممت» (score, points, best/weak snapshot). */
  onComplete: (kept: Kept | undefined) => void;
}

/**
 * «محاسبة الجمعة» as a short walk: close last week's intentions, thank God for
 * what went well, look gently at one slip and its cause, the honest questions,
 * then choose next week's intentions (1–3) from suggestions built on the logs.
 * Every step can be skipped; everything is saved as it is touched.
 */
export function ReviewRitual({ week, data }: { week: Week; data: RitualData }) {
  const entry = useFridayReviewStore((s) => s.reviews[week.id]);
  const lastEntry = useFridayReviewStore((s) => s.reviews[shiftWeek(week, -1).id]);
  const patch = useFridayReviewStore((s) => s.patch);
  const last = useMemo(() => intentionsOf(lastEntry), [lastEntry]);
  const now = new Date();
  const lastItems = useProgress(last.length ? last : EMPTY, week, now);
  const input = useReviewInput();

  const steps: StepId[] = [...(last.length ? (['close'] as const) : []), 'wins', 'slip', 'questions', 'next'];
  const [editing, setEditing] = useState(false);
  const [at, setAt] = useState(0);
  const [carry, setCarry] = useState<Set<string>>(() => new Set());
  const step = steps[Math.min(at, steps.length - 1)];

  const chosen = entry?.intentions ?? EMPTY;
  const setChosen = (list: Intention[]) =>
    patch(week.id, { intentions: list, focus: list[0] ? { text: list[0].text, domain: list[0].kind } : undefined });

  const suggestions = useMemo(
    () => suggestIntentions(input, week, { male: data.male, cause: entry?.cause, carry: last.filter((i) => carry.has(i.id)) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ids are minted per call; recompute only on real changes
    [input, week.id, data.male, entry?.cause, carry, last],
  );

  const keptLast = lastItems.filter(({ p }) => p && p.done >= p.target);
  const wins = [
    ...keptLast.map(({ i }) => ({ id: `i-${i.id}`, icon: 'awrad', label: 'وفّيت بعزمك', value: i.text, phrase: 'تقبّل الله' })),
    ...data.cmp.rows
      .filter((r) => r.tracked && ['تامّة، تقبّل الله', 'أحسن من الأسبوع الماضي', 'بداية طيبة هذا الأسبوع'].includes(r.phrase))
      .sort((a, b) => (b.now.score ?? 0) - (a.now.score ?? 0))
      .map((r) => ({ id: r.id, icon: r.id, label: r.label, value: r.now.text, phrase: r.phrase })),
    ...data.risen.map((r) => ({ ...r, icon: r.id })),
  ].slice(0, 4);

  const finish = () => {
    const outcomes = entry?.outcomes ?? {};
    const verdicts = lastItems.map(({ i, p }) => (p ? verdictOf(p) : outcomes[i.id])).filter((k): k is Kept => !!k);
    data.onComplete(overallKept(verdicts));
    setEditing(false);
    setAt(0);
    toast.success('تقبّل الله منك', chosen.length ? 'عزائمك في الرئيسية طوال الأسبوع' : 'بارك الله لك في أسبوعك القادم');
  };

  // ── done: the week's summary ──
  if (entry?.doneAt && !editing) {
    return (
      <Card variant="gold-rim" className="p-5 flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <Medallion size={56} tone="gold" className="text-gold-dark dark:text-gold-light">
            <Check size={22} strokeWidth={2.6} aria-hidden />
          </Medallion>
          <div className="min-w-0">
            <p className="text-[11px] text-text-muted">أتممت محاسبة هذا الأسبوع</p>
            <h3 className="text-[18px] font-display font-bold text-text-primary dark:text-text-on-dark">تقبّل الله منك</h3>
          </div>
        </div>
        {chosen.length ? (
          <div className="flex flex-col gap-2">
            <p className="text-[13px] font-semibold text-text-secondary dark:text-text-on-dark/80">عزائمك للأسبوع القادم</p>
            <ul className="flex flex-col gap-1.5">
              {chosen.map((i) => (
                <li key={i.id} className="flex items-center gap-2 rounded-[var(--radius-inner)] bg-teal/[0.06] px-3 py-2.5 text-[14px] font-semibold text-text-primary dark:text-text-on-dark">
                  <Sparkles size={15} className="shrink-0 text-gold-dark dark:text-gold-light" aria-hidden />
                  {i.text}
                </li>
              ))}
            </ul>
            <p className="text-[12px] text-text-muted text-pretty">تراها في الرئيسية كل يوم بتقدّمها، ويذكّرك رفيقك اليومي إن ضاقت مهلتها، وتختمها المحاسبة القادمة.</p>
          </div>
        ) : (
          <p className="text-[13px] text-text-secondary dark:text-text-on-dark/80 text-pretty">لم تختر عزائم للأسبوع القادم. عزمٌ واحد صغير تدوم عليه يكفي.</p>
        )}
        <Button variant="soft" size="sm" className="self-start" onClick={() => setEditing(true)}>
          {chosen.length ? 'راجع محاسبتك' : 'اختر عزماً'}
        </Button>
      </Card>
    );
  }

  const isLast = at >= steps.length - 1;
  const next = () => (isLast ? finish() : setAt((n) => n + 1));

  return (
    <Card variant="elevated" className="p-5 flex flex-col gap-4">
      {/* Where you are: one segment per step */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between text-[11.5px] text-text-muted">
          <span>
            الخطوة {toArabicDigits(at + 1)} من {toArabicDigits(steps.length)}
          </span>
          {!isLast ? (
            <button type="button" onClick={next} className="min-h-9 px-2 rounded-lg font-semibold text-teal dark:text-teal-light hover:bg-teal/5">
              تخطَّ
            </button>
          ) : null}
        </div>
        <div className="flex gap-1" aria-hidden>
          {steps.map((s, i) => (
            <span key={s} className={['h-1.5 flex-1 rounded-full transition-colors duration-300', i <= at ? 'bg-[image:var(--gradient-teal)]' : 'bg-track'].join(' ')} />
          ))}
        </div>
      </div>

      <motion.div key={step} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.22 }} className="flex flex-col gap-3.5">
        {step !== 'questions' ? <h3 className="text-[20px] font-display font-bold text-text-primary dark:text-text-on-dark text-balance">{TITLE[step]}</h3> : null}

        {step === 'close' ? (
          <>
            <Quote t={STEP_TEXT.keep} />
            <div className="rounded-[var(--radius-inner)] ring-1 ring-black/[0.04] dark:ring-white/[0.06]">
              <IntentionsList
                items={lastItems}
                closed={!data.cmp.partial}
                trailing={(i) => {
                  const p = lastItems.find((x) => x.i.id === i.id)?.p;
                  const on = carry.has(i.id);
                  const flip = () =>
                    setCarry((c) => {
                      const n = new Set(c);
                      if (!n.delete(i.id)) n.add(i.id);
                      return n;
                    });
                  return (
                    <div className="flex flex-wrap gap-1.5">
                      {!p
                        ? KEPT_OPTS.map((o) => (
                            <Pill
                              key={o.v}
                              active={entry?.outcomes?.[i.id] === o.v}
                              onClick={() => patch(week.id, { outcomes: { ...entry?.outcomes, [i.id]: o.v } })}
                            >
                              {o.l}
                            </Pill>
                          ))
                        : null}
                      {!p || p.done < p.target ? (
                        <Pill active={on} onClick={flip}>
                          {on ? 'أكمل عليه ✓' : 'أكمل عليه'}
                        </Pill>
                      ) : null}
                    </div>
                  );
                }}
              />
            </div>
            <p className="text-[12px] text-text-muted text-pretty">ما لم تبلغه لا يُحسب عليك تقصيراً، بل خطوة تكمل عليها: اختر «أكمل عليه» ليبقى معك الأسبوع القادم.</p>
          </>
        ) : null}

        {step === 'wins' ? (
          <>
            <Quote t={STEP_TEXT.thanks} />
            {wins.length ? (
              <ul className="flex flex-col gap-2">
                {wins.map((w) => {
                  const Icon = iconFor(w.icon);
                  return (
                    <li key={w.id} className="flex items-center gap-3 rounded-[var(--radius-inner)] bg-gold/[0.07] px-3 py-3">
                      <span className="w-9 h-9 shrink-0 rounded-xl bg-gold/15 text-gold-dark dark:text-gold-light inline-flex items-center justify-center">
                        <Icon size={18} aria-hidden />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-[14px] font-semibold text-text-primary dark:text-text-on-dark text-pretty">{w.label}</span>
                        <span className="block text-[12px] text-text-muted">{w.phrase}</span>
                      </span>
                      <span className="shrink-0 max-w-[45%] text-end text-[13px] font-counter font-bold text-gold-dark dark:text-gold-light text-pretty">{w.value}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-[13px] text-text-secondary dark:text-text-on-dark/80 text-pretty">
                لم يظهر في سجلّك ما ارتفع هذا الأسبوع، ونعم الله أكثر من أن تُسجَّل: اكتب واحدة منها.
              </p>
            )}
            <Note label="نعمة أو طاعة يسّرها الله لك" value={entry?.thanks} onChange={(v) => patch(week.id, { thanks: v })} />
          </>
        ) : null}

        {step === 'slip' ? (
          <>
            {data.weak ? (
              <div className="rounded-[var(--radius-inner)] bg-cream-dark/50 dark:bg-white/[0.04] px-3.5 py-3">
                <p className="text-[15px] font-bold text-text-primary dark:text-text-on-dark">{data.weak.label}</p>
                <p className="mt-0.5 text-[12.5px] text-text-secondary dark:text-text-on-dark/80 font-counter">
                  {data.weakText?.now ?? `${toArabicDigits(Math.round(data.weak.score * 100))}٪`}
                  {data.weakText?.prev ? ` · الأسبوع الماضي ${data.weakText.prev}` : ''}
                </p>
              </div>
            ) : (
              <p className="text-[13px] text-text-secondary dark:text-text-on-dark/80">أبوابك تامّة هذا الأسبوع، الحمد لله.</p>
            )}
            <Quote t={STEP_TEXT.slip} />
            {data.weak ? (
              <div className="flex flex-col gap-2">
                <p className="text-[13px] font-semibold text-text-secondary dark:text-text-on-dark/80">ما الذي أبعدك عنه؟</p>
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="السبب">
                  {SLIP_CAUSES.map((c) => (
                    <Pill key={c.id} active={entry?.cause === c.id} onClick={() => patch(week.id, { cause: entry?.cause === c.id ? undefined : c.id })}>
                      {c.label}
                    </Pill>
                  ))}
                </div>
                {entry?.cause ? (
                  <p className="text-[12.5px] leading-relaxed text-teal dark:text-teal-light text-pretty">{SLIP_CAUSES.find((c) => c.id === entry.cause)?.tip}</p>
                ) : null}
              </div>
            ) : null}
            <Note label="ما أستغفر الله منه" value={entry?.istighfar} onChange={(v) => patch(week.id, { istighfar: v })} />
          </>
        ) : null}

        {step === 'questions' ? <Questions week={week.id} /> : null}

        {step === 'next' ? (
          <NextIntentions
            athar={MUHASABA_ATHAR[0]}
            suggestions={suggestions.map((s) => ({ ...s, on: chosen.some((c) => c.text === s.intention.text) }))}
            chosen={chosen}
            onToggle={(i) => {
              const has = chosen.find((c) => c.text === i.text);
              if (has) setChosen(chosen.filter((c) => c !== has));
              else if (chosen.length < MAX) setChosen([...chosen, i]);
              else toast.info('ثلاث عزائم تكفي', 'أزل واحدة لتختار غيرها');
            }}
            onRemove={(i) => setChosen(chosen.filter((c) => c.id !== i.id))}
          />
        ) : null}
      </motion.div>

      <div className="flex items-center gap-2 pt-1">
        {at > 0 ? (
          <Button variant="ghost" size="sm" leftIcon={<ChevronRight size={16} />} onClick={() => setAt((n) => n - 1)}>
            السابق
          </Button>
        ) : null}
        <Button variant={isLast ? 'gold' : 'primary'} className="ms-auto min-w-36" rightIcon={isLast ? undefined : <ChevronLeft size={16} />} onClick={next}>
          {isLast ? 'أتممت محاسبتي' : 'التالي'}
        </Button>
      </div>
    </Card>
  );
}

function Note({ label, value, onChange }: { label: string; value?: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[13px] font-semibold text-text-secondary dark:text-text-on-dark/80">{label} (اختياري، لا يراه أحد)</span>
      <TextArea value={value ?? ''} onValueChange={onChange} rows={2} className={`${fieldClass} resize-y leading-relaxed`} />
    </label>
  );
}

function NextIntentions({
  athar,
  suggestions,
  chosen,
  onToggle,
  onRemove,
}: {
  athar: SourcedText;
  suggestions: { intention: Intention; reason: string; carried?: boolean; on: boolean }[];
  chosen: Intention[];
  onToggle: (i: Intention) => void;
  onRemove: (i: Intention) => void;
}) {
  const [draft, setDraft] = useState('');
  const own = chosen.filter((c) => !suggestions.some((s) => s.intention.text === c.text));
  const add = () => {
    if (!draft.trim()) return;
    onToggle({ id: newId(), text: draft.trim() });
    setDraft('');
  };
  return (
    <>
      <Quote t={athar} />
      <p className="text-[13px] text-text-secondary dark:text-text-on-dark/80 text-pretty">
        اختر من عزم إلى ثلاثة، كلٌّ منها خطوة فوق أسبوعك الماضي. تتابعها الرئيسية يوماً بيوم من سجلّك، دون أن تسجّلها مرتين.
      </p>
      <ul className="flex flex-col gap-2">
        {suggestions.map((s) => (
          <li key={s.intention.text}>
            <button
              type="button"
              aria-pressed={s.on}
              onClick={() => onToggle(s.intention)}
              className={[
                'w-full text-start flex items-center gap-3 rounded-[var(--radius-inner)] px-3.5 py-3 transition-[background-color,box-shadow] duration-200',
                s.on
                  ? 'bg-teal/10 ring-2 ring-teal/50 dark:bg-teal/15 dark:ring-teal-light/50'
                  : 'bg-cream-dark/50 dark:bg-white/[0.04] ring-1 ring-black/[0.04] dark:ring-white/[0.06] hover:bg-teal/5',
              ].join(' ')}
            >
              <span
                className={[
                  'w-6 h-6 shrink-0 rounded-full inline-flex items-center justify-center transition-colors',
                  s.on ? 'bg-[image:var(--gradient-teal)] text-on-accent' : 'ring-2 ring-black/[0.1] dark:ring-white/[0.14]',
                ].join(' ')}
              >
                {s.on ? <Check size={14} strokeWidth={3} aria-hidden /> : null}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-[14px] font-semibold text-text-primary dark:text-text-on-dark text-pretty">{s.intention.text}</span>
                <span className={['block text-[11.5px]', s.carried ? 'text-gold-dark dark:text-gold-light' : 'text-text-muted'].join(' ')}>{s.reason}</span>
              </span>
            </button>
          </li>
        ))}
        {own.map((i) => (
          <li key={i.id} className="flex items-center gap-3 rounded-[var(--radius-inner)] bg-teal/10 ring-2 ring-teal/50 px-3.5 py-3">
            <span className="w-6 h-6 shrink-0 rounded-full bg-[image:var(--gradient-teal)] text-on-accent inline-flex items-center justify-center">
              <Check size={14} strokeWidth={3} aria-hidden />
            </span>
            <span className="flex-1 min-w-0 text-[14px] font-semibold text-text-primary dark:text-text-on-dark">{i.text}</span>
            <button type="button" onClick={() => onRemove(i)} className="min-h-9 px-2 rounded-lg text-[12px] text-text-muted hover:text-danger">
              أزِل
            </button>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <TextInput
          value={draft}
          onValueChange={setDraft}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          placeholder="أو اكتب عزماً بنفسك: أبرّ والديّ بزيارة…"
          aria-label="عزم بكلماتك"
          className={fieldClass}
        />
        <Button variant="soft" size="sm" onClick={add} disabled={!draft.trim()} aria-label="أضف العزم" leftIcon={<Plus size={15} />}>
          أضف
        </Button>
      </div>
      <p className="text-[12px] text-text-muted">
        {chosen.length ? `اخترت ${toArabicDigits(chosen.length)} من ${toArabicDigits(MAX)}` : 'لم تختر بعد — وتستطيع أن تُتمّ بلا عزم'}
      </p>
    </>
  );
}
