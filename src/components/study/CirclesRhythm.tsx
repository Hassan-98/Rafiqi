import { useState } from 'react';
import { Check, Sprout } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { TextArea } from '@/components/ui/TextInput';
import { useStudyStore } from '@/store/studyStore';
import { dayKey, durationAr, parseKey, type StudyCircle } from '@/store/studyModel';
import { circleRhythm, knowledgeText } from '@/services/circlesNudge';
import { toast } from '@/store/toastStore';
import { toArabicDigits as ar } from '@/utils/arabicFormat';
import { fieldClass } from './studyUi';

/** Sunday … Saturday. */
const DAY_LETTER = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];
const daysAr = (n: number) => (n === 1 ? 'يوم واحد' : n === 2 ? 'يومان' : `${ar(n)} أيام`);
const weeksAr = (n: number) => (n === 2 ? 'أسبوعان' : `${ar(n)} ${n <= 10 ? 'أسابيع' : 'أسبوعاً'}`);

/**
 * «إيقاعك في الطلب» under the circles hero: the last seven days (a gentle weekly
 * rhythm, not a chain to break), the week's minutes, weeks in a row, today's
 * «ثمرة» to write in place, and why it matters — one authentic text a day.
 */
export function CirclesRhythm({ circles, now }: { circles: StudyCircle[]; now: number }) {
  if (!circles.length) return null;
  const r = circleRhythm(circles, now);
  const today = dayKey(now);
  const text = knowledgeText(today, 1);
  const line = r.days
    ? `${daysAr(r.days)} تعلّم هذا الأسبوع${r.minutes ? `، ${r.minutes >= 60 ? `نحو ${durationAr(Math.round(r.minutes / 60) * 60)}` : durationAr(r.minutes)}` : ''}`
    : 'درس قصير اليوم يفتح أسبوعك';

  return (
    <Card className="p-4 flex flex-col gap-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13.5px] font-bold text-text-primary dark:text-text-on-dark">إيقاعك في الطلب</p>
          <p className="text-[12px] text-text-muted text-pretty">
            {line}
            {r.weeks >= 2 ? `، و${weeksAr(r.weeks)} متصلة` : ''}
          </p>
        </div>
        <ol className="flex gap-1.5 shrink-0" aria-label={`أيام التعلّم في آخر سبعة أيام: ${daysAr(r.days)}`}>
          {r.week.map((d) => (
            <li key={d.key} className="flex flex-col items-center gap-1">
              <span
                className={[
                  'w-6 h-6 rounded-full inline-flex items-center justify-center transition-colors duration-200',
                  d.on ? 'bg-[image:var(--gradient-teal)] text-on-accent shadow-[var(--shadow-xs)]' : 'bg-cream-dark/55 dark:bg-dark-surface',
                  d.key === today ? 'ring-2 ring-gold/60' : '',
                ].join(' ')}
              >
                {d.on ? <Check size={12} strokeWidth={3} aria-hidden /> : null}
              </span>
              <span className={['text-[10px] leading-none', d.key === today ? 'font-bold text-teal dark:text-teal-light' : 'text-text-muted'].join(' ')}>
                {DAY_LETTER[parseKey(d.key).getDay()]}
              </span>
            </li>
          ))}
        </ol>
      </div>

      <TodayFruit circles={circles} today={today} />

      <p className="pt-3 border-t border-black/[0.05] dark:border-white/[0.06] text-[12px] leading-relaxed text-text-secondary dark:text-text-on-dark/75 text-pretty">
        <span className={text.quran ? 'font-quran text-[14px]' : 'font-ornate text-[13.5px]'}>{text.quran ? `﴿${text.text}﴾` : text.text}</span>{' '}
        <span className="text-text-muted">{text.source}</span>
      </p>
    </Card>
  );
}

/** «ثمرة اليوم»: today's latest finished lesson that has no note yet — write one line here. */
function TodayFruit({ circles, today }: { circles: StudyCircle[]; today: string }) {
  const updateLog = useStudyStore((s) => s.updateLog);
  const [text, setText] = useState('');
  const hit = circles
    .flatMap((c) => c.log.filter((l) => l.status !== 'missed' && !l.partial && !l.backfill && !l.notes?.trim() && dayKey(l.date) === today).map((l) => ({ c, l })))
    .sort((a, b) => b.l.date - a.l.date)[0];
  if (!hit) return null;
  const save = () => {
    if (!text.trim()) return;
    updateLog(hit.c.id, hit.l.id, { notes: text.trim() });
    setText('');
    toast.success('حُفظت الفائدة، نفعك الله بها');
  };
  return (
    <div className="rounded-[var(--radius-inner)] bg-gold/[0.08] ring-1 ring-gold/20 p-3 flex flex-col gap-2">
      <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-gold-dark dark:text-gold-light">
        <Sprout size={14} aria-hidden /> ثمرة اليوم من «{hit.c.title}»
      </p>
      <TextArea value={text} onValueChange={setText} rows={2} className={fieldClass} placeholder="فائدة واحدة تخرج بها من الدرس…" aria-label="ثمرة درس اليوم" />
      <Button variant="soft" size="sm" className="self-start" leftIcon={<Check size={15} />} onClick={save} disabled={!text.trim()}>
        احفظها
      </Button>
    </div>
  );
}
