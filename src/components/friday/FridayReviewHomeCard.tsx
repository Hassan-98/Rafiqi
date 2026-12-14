import { useNavigate } from 'react-router';
import { ChevronLeft, NotebookPen, Target } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ArchMotif } from '@/components/ui/Ornament';
import { useNow } from '@/components/study/studyUi';
import { dk } from '@/services/fridayReview';
import { homeState, intentionsOf, type Intention } from '@/services/fridayIntentions';
import { useFridayReviewStore } from '@/store/fridayReviewStore';
import { toArabicDigits } from '@/utils/arabicFormat';
import { days } from '@/services/insightsEngine';
import { IntentionsList, useProgress } from './IntentionsList';
import type { Week } from '@/services/fridayReview';

const NONE: Intention[] = [];

/**
 * Home: «محاسبة الجمعة جاهزة» from Thursday evening through Saturday; the
 * rest of the week, «عزائم هذا الأسبوع» with how far each has come. Nothing
 * when there is neither.
 */
export function FridayReviewHomeCard() {
  const navigate = useNavigate();
  const reviews = useFridayReviewStore((s) => s.reviews);
  const now = new Date(useNow(60_000));
  const st = homeState(reviews, now);
  const running = st?.running ?? { week: { id: '', from: '', to: '', days: [] } as Week, list: NONE };
  const items = useProgress(running.list, running.week, now);
  if (!st) return null;
  const open = () => navigate('/friday-review');
  const tracked = items.filter((x) => x.p);
  const kept = tracked.filter((x) => x.p!.done >= x.p!.target).length;

  if (st.kind === 'ready') {
    return (
      <Card variant="gradient-edge" className="p-5">
        <ArchMotif className="absolute -top-6 -end-4 w-28 text-gold opacity-20" />
        <div className="relative flex items-start gap-3">
          <span className="w-11 h-11 shrink-0 rounded-xl bg-gold/15 text-gold-dark dark:text-gold-light inline-flex items-center justify-center">
            <NotebookPen size={21} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-text-muted">وقفة آخر الأسبوع</p>
            <h3 className="text-[18px] font-display font-bold text-text-primary dark:text-text-on-dark text-balance">
              {now.getDay() === 6 ? 'اليوم آخر يوم لمحاسبة أسبوعك' : 'محاسبة الجمعة جاهزة'}
            </h3>
            <p className="mt-1 text-[13px] text-text-secondary dark:text-text-on-dark/80 text-pretty">
              خمس خطوات قصيرة: ما وفّيت به، وما تحمد الله عليه، وما تستدركه، ثم عزائم أسبوعك القادم.
            </p>
            {tracked.length ? (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-gold/12 px-2.5 py-1 text-[12px] font-semibold text-gold-dark dark:text-gold-light">
                <Target size={13} aria-hidden />
                عزائم أسبوعك: وفّيت بـ {toArabicDigits(kept)} من {toArabicDigits(tracked.length)} حتى الآن
              </p>
            ) : null}
          </div>
        </div>
        <Button variant="primary" size="sm" className="relative mt-4" onClick={open}>
          ابدأ المحاسبة
        </Button>
      </Card>
    );
  }

  if (st.kind === 'done') {
    const next = intentionsOf(reviews[st.week.id]);
    return (
      <Card pressable onClick={open} className="p-1.5">
        <div className="flex items-center gap-3 rounded-[var(--radius-inner)] px-3 py-3 hover:bg-teal/5">
          <span className="w-9 h-9 shrink-0 rounded-xl bg-gold/15 text-gold-dark dark:text-gold-light inline-flex items-center justify-center">
            <NotebookPen size={18} aria-hidden />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[11px] text-text-muted">أتممت محاسبة الجمعة، تقبّل الله</span>
            <span className="block text-[14px] font-semibold text-text-primary dark:text-text-on-dark truncate">
              {next.length ? `عزائمك: ${next.map((i) => i.text).join('، ')}` : 'بلا عزائم للأسبوع القادم'}
            </span>
          </span>
          <ChevronLeft size={18} className="text-text-muted shrink-0" aria-hidden />
        </div>
      </Card>
    );
  }

  const left = running.week.days.filter((k) => k >= dk(now)).length;
  return (
    <Card className="p-1.5">
      <button
        type="button"
        onClick={open}
        className="w-full text-start flex items-center gap-3 rounded-[var(--radius-inner)] px-3 pt-3 pb-2 hover:bg-teal/5 transition-colors"
      >
        <span className="w-9 h-9 shrink-0 rounded-xl bg-gold/15 text-gold-dark dark:text-gold-light inline-flex items-center justify-center">
          <Target size={18} aria-hidden />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[15px] font-display font-bold text-text-primary dark:text-text-on-dark">عزائم هذا الأسبوع</span>
          <span className="block text-[11.5px] text-text-muted">
            {tracked.length && kept === tracked.length ? 'وفّيت بها كلها، الحمد لله' : `بقي ${days(left)} حتى الجمعة`} · من محاسبتك
          </span>
        </span>
        <ChevronLeft size={18} className="text-text-muted shrink-0" aria-hidden />
      </button>
      <IntentionsList items={items} />
    </Card>
  );
}
