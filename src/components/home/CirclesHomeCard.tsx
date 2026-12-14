import { useNavigate } from 'react-router';
import { Check, ChevronLeft, Clock, ExternalLink, GraduationCap, Hourglass, Play } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { SectionTitle } from '@/components/ui/Ornament';
import { useStudyStore } from '@/store/studyStore';
import { dayKey, durationAr, inAr, lessonsDone, platformPhrase, type StudyCircle } from '@/store/studyModel';
import { circleHomeFocus, circleRhythm, knowledgeText, quietDays, type HomeFocus } from '@/services/circlesNudge';
import { useQuickLog, whenAr } from '@/components/study/CirclesView';
import { openLink, useNow } from '@/components/study/studyUi';
import { toArabicDigits as ar } from '@/utils/arabicFormat';

const CIRCLES = '/targets?tab=circles';

/**
 * Home: «حلقات العلم» only when there is something to do — a series one or two
 * lessons from done, a session later today, or the series to continue while
 * nothing was studied today (circlesNudge.circleHomeFocus). A lesson live now or
 * within the hour is «يحتاج انتباهك»'s. One tap opens the lesson, one logs it.
 */
export function CirclesHomeCard() {
  const navigate = useNavigate();
  const circles = useStudyStore((s) => s.circles);
  const now = useNow();
  const focus = circleHomeFocus(circles, now);
  if (!focus) return null;
  const rhythm = circleRhythm(circles, now);
  const text = knowledgeText(dayKey(now));

  return (
    <section className="flex flex-col gap-2.5">
      <SectionTitle
        title="حلقات العلم"
        subtitle={rhythm.days ? `${ar(rhythm.days)} ${rhythm.days === 1 ? 'يوم' : rhythm.days === 2 ? 'يومان' : 'أيام'} تعلّم في أسبوعك` : 'طلب العلم عبادة'}
        action={
          <button type="button" onClick={() => navigate(CIRCLES)} className="inline-flex items-center gap-0.5 text-[12.5px] font-semibold text-teal dark:text-teal-light min-h-9 px-1">
            مكتبتي <ChevronLeft size={14} aria-hidden />
          </button>
        }
      />
      <Card className="p-4 flex flex-col gap-3">
        <button type="button" onClick={() => navigate(`/study/circle/${focus.c.id}`)} className="flex items-start gap-3 text-start">
          <span className="w-10 h-10 rounded-xl bg-teal/10 text-teal dark:bg-teal/15 dark:text-teal-light inline-flex items-center justify-center shrink-0">
            <GraduationCap size={19} aria-hidden />
          </span>
          <span className="flex-1 min-w-0">
            <Kicker focus={focus} now={now} />
            <span className="block text-[15px] font-bold text-text-primary dark:text-text-on-dark text-balance">{focus.c.title}</span>
            <Line focus={focus} />
          </span>
        </button>

        {focus.kind === 'finish' && focus.c.totalLessons ? (
          <div className="h-1.5 rounded-full bg-cream-dark/55 dark:bg-dark-surface overflow-hidden" aria-hidden>
            <div className="h-full rounded-full bg-[image:var(--gradient-gold)]" style={{ width: `${Math.min(100, (lessonsDone(focus.c) / focus.c.totalLessons) * 100)}%` }} />
          </div>
        ) : null}

        {focus.kind === 'session' ? (
          focus.c.link ? (
            <Button variant="soft" size="sm" className="self-start" leftIcon={<ExternalLink size={15} />} onClick={() => void openLink(focus.c.link!)}>
              افتح الرابط
            </Button>
          ) : null
        ) : (
          <LessonActions c={focus.c} n={focus.n} url={focus.url} />
        )}

        <p className="pt-2.5 border-t border-black/[0.05] dark:border-white/[0.06] text-[12px] leading-relaxed text-text-secondary dark:text-text-on-dark/75 text-pretty">
          <span className={text.quran ? 'font-quran text-[14px]' : 'font-ornate text-[13.5px]'}>{text.quran ? `﴿${text.text}﴾` : text.text}</span>{' '}
          <span className="text-text-muted">{text.source}</span>
        </p>
      </Card>
    </section>
  );
}

function Kicker({ focus, now }: { focus: NonNullable<HomeFocus>; now: number }) {
  const [Icon, label] =
    focus.kind === 'finish'
      ? [Hourglass, focus.left === 1 ? 'درس واحد وتُتمّها' : 'درسان وتُتمّها']
      : focus.kind === 'session'
        ? [Clock, `${whenAr(focus.at, now)}، ${inAr(focus.at - now)}`]
        : focus.quiet >= quietDays(focus.c)
          ? [Play, `تنتظرك منذ ${durationAr(focus.quiet * 1440)}`]
          : [Play, 'تابع من حيث توقفت'];
  return (
    <span className="flex items-center gap-1 text-[11.5px] font-semibold text-gold-dark dark:text-gold-light">
      <Icon size={12} aria-hidden /> {label}
    </span>
  );
}

function Line({ focus }: { focus: NonNullable<HomeFocus> }) {
  if (focus.kind === 'session') {
    const who = [focus.c.teacher, platformPhrase(focus.c.platform)].filter(Boolean).join('، ');
    return who ? <span className="block text-[12.5px] text-text-muted">{who}</span> : null;
  }
  const of = focus.c.totalLessons ? ` من ${ar(focus.c.totalLessons)}` : '';
  const dur = focus.kind === 'continue' && focus.durationMin ? `، ${durationAr(focus.durationMin)}` : '';
  return (
    <span dir="auto" className="block text-[12.5px] text-text-muted text-start text-pretty">
      التالي: الدرس {ar(focus.n)}
      {of}
      {focus.title ? `، ${focus.title}` : ''}
      {dur}
    </span>
  );
}

/** Open the next lesson, or log it — the same one-tap log as the circles tab. */
function LessonActions({ c, n, url }: { c: StudyCircle; n: number; url?: string }) {
  const { loggedToday, log } = useQuickLog(c);
  return (
    <div className="flex flex-wrap gap-2">
      {url ? (
        <Button variant="primary" size="sm" leftIcon={<ExternalLink size={15} />} onClick={() => void openLink(url)}>
          افتح الدرس {ar(n)}
        </Button>
      ) : null}
      <Button variant={url ? 'soft' : 'primary'} size="sm" leftIcon={<Check size={15} />} onClick={log} disabled={loggedToday}>
        {loggedToday ? 'سُجّل اليوم' : 'شاهدته'}
      </Button>
    </div>
  );
}
