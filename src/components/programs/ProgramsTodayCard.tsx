import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ChevronLeft, Sparkles } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { SectionTitle, Star8 } from '@/components/ui/Ornament';
import { useSettingsStore } from '@/store/settingsStore';
import { dayNumber, lengthText, nextMilestoneText } from '@/store/programsModel';
import { toArabicDigits as ar } from '@/utils/arabicFormat';
import { CheckIn } from './CheckIn';
import { todayLine } from './RunCard';
import { suggestNext } from './ProgramsHub';
import { IconChip, StatePill, isRunning, useProgramEvals, useSeason } from './programsUi';

/** Device-local: «لاحقاً» on the Home invite hides it this long. */
const INVITE_KEY = 'myzikr:programs-invite-until';
const INVITE_SNOOZE_MS = 14 * 86_400_000;
const inviteHidden = () => Number(localStorage.getItem(INVITE_KEY) ?? 0) > Date.now();

/** No program running: one quiet card with the season's program, or the next fitting one. */
function ProgramInvite() {
  const navigate = useNavigate();
  const gender = useSettingsStore((s) => s.gender);
  const { runs, evals } = useProgramEvals();
  const season = useSeason();
  const [hidden, setHidden] = useState(inviteHidden);
  const done = new Set(runs.filter((r) => evals.get(r.id)?.finishedOn).map((r) => r.templateId));
  const pick = season?.items.find((t) => !done.has(t.id)) ?? suggestNext(runs, evals, gender);
  if (hidden || !pick) return null;
  const fromSeason = season?.items.some((t) => t.id === pick.id);

  return (
    <Card variant="gold-rim" className="p-4 flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <IconChip def={{ icon: pick.icon, level: 3 }} size={46} />
        <div className="min-w-0 flex-1">
          <p className="inline-flex items-center gap-1 text-[11.5px] text-gold-dark dark:text-gold-light font-semibold">
            <Sparkles size={12} aria-hidden /> {fromSeason ? `برنامج ${season!.season.title}` : 'برنامجٌ يرافقك'}
          </p>
          <p className="text-[15px] font-bold leading-snug text-text-primary dark:text-text-on-dark text-balance">{pick.title}</p>
          <p className="text-[12.5px] text-text-muted text-pretty">
            {pick.short} · {lengthText(pick)}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="primary" size="sm" className="flex-1" onClick={() => navigate(`/programs?tpl=${pick.id}`)}>
          تعرّف عليه
        </Button>
        <Button variant="ghost" size="sm" onClick={() => navigate('/programs')}>
          كل البرامج
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            localStorage.setItem(INVITE_KEY, String(Date.now() + INVITE_SNOOZE_MS));
            setHidden(true);
          }}
        >
          لاحقاً
        </Button>
      </div>
    </Card>
  );
}

/**
 * Home: today's step of every running «برنامج تدرّج», with its one-tap
 * check-in and the milestone ahead — or, with none running, an invitation to
 * start one. Self-contained (reads the stores) — drop it anywhere: <ProgramsTodayCard />.
 */
export function ProgramsTodayCard({ max = 3 }: { max?: number }) {
  const navigate = useNavigate();
  const male = useSettingsStore((s) => s.gender) === 'male';
  const { runs, evals } = useProgramEvals();
  const live = runs.filter((r) => isRunning(r.status, evals.get(r.id)) && evals.get(r.id)!.started);
  if (!live.length) return runs.some((r) => isRunning(r.status, evals.get(r.id))) ? null : <ProgramInvite />;
  const doneCount = live.filter((r) => evals.get(r.id)!.today?.state === 'done').length;
  const due = live.filter((r) => ['pending', 'done'].includes(evals.get(r.id)!.today?.state ?? '')).length;

  return (
    <section className="flex flex-col gap-2.5">
      <SectionTitle
        title="برامج التدرّج"
        subtitle={due ? (doneCount === due ? 'أتممت خطوات اليوم كلها، بارك الله فيك' : `${ar(doneCount)} من ${ar(due)} خطوات اليوم`) : 'لا خطوات اليوم'}
        action={
          <button type="button" onClick={() => navigate('/programs')} className="inline-flex items-center gap-0.5 text-[12.5px] font-semibold text-teal dark:text-teal-light min-h-9 px-2">
            الكل <ChevronLeft size={14} aria-hidden />
          </button>
        }
      />
      <Card className="p-1.5">
        <ul className="flex flex-col divide-y divide-black/[0.05] dark:divide-white/[0.06]">
          {live.slice(0, max).map((r) => {
            const ev = evals.get(r.id)!;
            const t = ev.today;
            const ahead = nextMilestoneText(ev);
            return (
              <li key={r.id} className="px-2.5 py-3 flex flex-col gap-2.5">
                <button type="button" onClick={() => navigate(`/programs?run=${r.id}`)} className="flex items-center gap-3 text-start">
                  <IconChip def={ev.def} size={38} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[13.5px] font-bold text-text-primary dark:text-text-on-dark truncate">{ev.def.title}</span>
                    <span className="block text-[12px] text-text-muted truncate">
                      اليوم {ar(dayNumber(ev))} من {ar(ev.total)} · {todayLine(r, ev, male)}
                    </span>
                    {ahead ? (
                      <span className="mt-0.5 flex items-center gap-1 text-[11px] text-gold-dark dark:text-gold-light">
                        <Star8 size={10} filled={false} className="text-gold shrink-0" /> {ahead}
                      </span>
                    ) : null}
                  </span>
                  {!ev.paused ? <StatePill day={t} /> : null}
                </button>
                {t?.state === 'pending' && !ev.paused ? <CheckIn run={r} ev={ev} day={t} compact /> : null}
              </li>
            );
          })}
        </ul>
      </Card>
    </section>
  );
}
