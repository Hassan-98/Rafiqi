import { useState } from 'react';
import { useNavigate } from 'react-router';
import { AlertTriangle, BadgeCheck, CalendarHeart, ChevronLeft, Clock, Footprints, PenLine, RotateCcw, Sparkles, Sprout, TrendingUp } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { ArchMotif, Medallion, SectionTitle } from '@/components/ui/Ornament';
import { Segmented } from '@/components/study/studyUi';
import { useSettingsStore } from '@/store/settingsStore';
import { AUTO_KINDS, lengthText, programBadgeFacts, WARN_RUNNING, type ProgramRun, type RunEval } from '@/store/programsModel';
import {
  CATEGORIES, LEVEL_LABEL, STEADY_HADITH, templateById, templatesFor, type ProgramCategory, type ProgramTemplate,
} from '@/data/programsCatalog';
import { parseKey } from '@/store/studyModel';
import { toArabicDigits as ar } from '@/utils/arabicFormat';
import { RunCard } from './RunCard';
import { IconChip, ProgramGlyph, isRunning, useProgramEvals, useSeason } from './programsUi';

const shortDate = (key: string) => {
  const d = parseKey(key);
  return `${ar(d.getDate())}/${ar(d.getMonth() + 1)}/${ar(d.getFullYear())}`;
};

const countAr = (n: number, one: string, two: string, few: string, many: string) =>
  n === 1 ? one : n === 2 ? two : n <= 10 ? `${ar(n)} ${few}` : `${ar(n)} ${many}`;

/** What to suggest next: the level after the latest finish, else a gentle first step. */
export function suggestNext(runs: ProgramRun[], evals: Map<string, RunEval>, gender: 'male' | 'female' | null): ProgramTemplate | undefined {
  const busy = new Set(runs.filter((r) => isRunning(r.status, evals.get(r.id))).map((r) => r.templateId));
  const allowed = new Set(templatesFor(gender).map((t) => t.id));
  const finished = runs
    .filter((r) => evals.get(r.id)?.finishedOn)
    .sort((a, b) => (evals.get(b.id)!.finishedOn! > evals.get(a.id)!.finishedOn! ? 1 : -1));
  for (const r of finished) {
    const next = templateById(templateById(r.templateId)?.next);
    if (next && allowed.has(next.id) && !busy.has(next.id)) return next;
  }
  const done = new Set(finished.map((r) => r.templateId));
  const first = gender === 'male' ? ['jamaah21', 'adhkar30', 'tawbah7', 'duha30'] : ['adhkar30', 'tawbah7', 'duha30', 'istighfar40'];
  return first.map((id) => templateById(id)!).find((t) => allowed.has(t.id) && !busy.has(t.id) && !done.has(t.id));
}

/** Length, daily time, level and «تلقائي» — the facts a tile carries. */
function MetaChips({ t, running }: { t: ProgramTemplate; running?: boolean }) {
  return (
    <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
      <span className="rounded-full bg-cream-dark/70 dark:bg-white/[0.07] px-2 py-0.5 text-text-secondary dark:text-text-on-dark/75">{lengthText(t)}</span>
      {t.perDay ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-cream-dark/70 dark:bg-white/[0.07] px-2 py-0.5 text-text-secondary dark:text-text-on-dark/75">
          <Clock size={11} aria-hidden /> {t.perDay}
        </span>
      ) : null}
      <span className={`rounded-full px-2 py-0.5 ${t.level === 3 ? 'bg-gold/15 text-gold-dark dark:text-gold-light' : 'bg-teal/10 text-teal dark:text-teal-light'}`}>
        {LEVEL_LABEL[t.level]}
      </span>
      {AUTO_KINDS.has(t.verify) ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-teal/10 px-2 py-0.5 text-teal dark:text-teal-light">
          <BadgeCheck size={11} aria-hidden /> يتحقّق تلقائياً
        </span>
      ) : null}
      {running ? <span className="rounded-full bg-teal text-on-accent px-2 py-0.5">جارٍ</span> : null}
    </span>
  );
}

function CatalogRow({ t, running }: { t: ProgramTemplate; running: boolean }) {
  const navigate = useNavigate();
  return (
    <li>
      <button
        type="button"
        onClick={() => navigate(`/programs?tpl=${t.id}`)}
        className="w-full flex items-start gap-3 rounded-[var(--radius-inner)] px-3 py-3 text-start hover:bg-teal/5 active:bg-teal/10 transition-colors"
      >
        <IconChip def={t} size={44} />
        <span className="flex-1 min-w-0">
          <span className="block text-[14px] font-bold leading-snug text-text-primary dark:text-text-on-dark text-balance">{t.title}</span>
          <span className="block text-[12px] text-text-muted text-pretty">{t.short}</span>
          <MetaChips t={t} running={running} />
        </span>
        <ChevronLeft size={18} className="mt-3 text-text-muted shrink-0" aria-hidden />
      </button>
    </li>
  );
}

/** The season's programs: a gold-rimmed banner on top of the catalogue. */
function SeasonBanner({ busy }: { busy: Set<string | undefined> }) {
  const navigate = useNavigate();
  const s = useSeason();
  if (!s) return null;
  return (
    <section className="flex flex-col gap-2.5">
      <SectionTitle title={s.season.title} subtitle={s.season.text} />
      <Card variant="gold-rim" className="p-1.5">
        <ul className="flex flex-col divide-y divide-black/[0.05] dark:divide-white/[0.06]">
          {s.items.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => navigate(`/programs?tpl=${t.id}`)}
                className="w-full flex items-center gap-3 rounded-[var(--radius-inner)] px-3 py-3 text-start hover:bg-gold/[0.08] transition-colors"
              >
                <IconChip def={{ icon: t.icon, level: 3 }} size={44} />
                <span className="flex-1 min-w-0">
                  <span className="block text-[14px] font-bold leading-snug text-text-primary dark:text-text-on-dark text-balance">{t.title}</span>
                  <span className="block text-[12px] text-text-muted text-pretty">
                    {t.short} · {lengthText(t)}
                  </span>
                </span>
                {busy.has(t.id) ? (
                  <span className="rounded-full bg-teal text-on-accent px-2 py-0.5 text-[11px]">جارٍ</span>
                ) : (
                  <ChevronLeft size={18} className="text-text-muted shrink-0" aria-hidden />
                )}
              </button>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}

const HOW: { Icon: typeof Sprout; text: string }[] = [
  { Icon: Sprout, text: 'تبدأ بالقليل الذي تقدر عليه' },
  { Icon: TrendingUp, text: 'يزيد خطوةً بعد خطوة' },
  { Icon: Footprints, text: 'حتى تصير العبادة عادتك' },
];

type Filter = 'all' | ProgramCategory;

/** /programs: today's steps, the running programs, the season, the catalogue, the builder and the trophies. */
export function ProgramsHub({ onBuild }: { onBuild: () => void }) {
  const navigate = useNavigate();
  const gender = useSettingsStore((s) => s.gender);
  const female = gender === 'female';
  const { runs, evals, src } = useProgramEvals();
  const [filter, setFilter] = useState<Filter>('all');
  const running = runs.filter((r) => isRunning(r.status, evals.get(r.id)));
  const started = running.filter((r) => evals.get(r.id)!.started && !evals.get(r.id)!.paused);
  const dueToday = started.filter((r) => ['pending', 'done'].includes(evals.get(r.id)!.today?.state ?? ''));
  const doneToday = dueToday.filter((r) => evals.get(r.id)!.today?.state === 'done');
  const history = runs
    .filter((r) => !isRunning(r.status, evals.get(r.id)))
    .sort((a, b) => ((b.finishedOn ?? b.endedOn ?? '') > (a.finishedOn ?? a.endedOn ?? '') ? 1 : -1));
  const trophies = history.filter((r) => evals.get(r.id)?.finishedOn);
  const stopped = history.filter((r) => !evals.get(r.id)?.finishedOn);
  const busy = new Set(running.map((r) => r.templateId));
  const catalog = templatesFor(gender);
  const suggestion = suggestNext(runs, evals, gender);
  const pct = dueToday.length ? (doneToday.length / dueToday.length) * 100 : 0;
  const facts = programBadgeFacts(runs, src);
  const cats = CATEGORIES.filter((c) => catalog.some((t) => t.category === c.id));
  const shown = filter === 'all' ? cats : cats.filter((c) => c.id === filter);

  return (
    <div className="flex flex-col gap-6">
      {/* ── hero ── */}
      {running.length ? (
        <Card variant="hero" className="p-5">
          <ArchMotif className="absolute -top-6 -start-8 w-40 opacity-15" />
          <div className="relative flex items-center gap-4">
            <div className="relative shrink-0">
              <ProgressRing
                value={pct}
                size={76}
                strokeWidth={6}
                showPercent={false}
                colorFrom="var(--color-on-accent)"
                colorTo="var(--color-gold-light)"
                trackColor="color-mix(in srgb, var(--color-on-accent) 18%, transparent)"
              />
              <span className="absolute inset-0 flex items-center justify-center text-[15px] font-counter font-bold tabular-nums">
                {ar(doneToday.length)}/{ar(dueToday.length)}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-on-accent/75">خطوات اليوم</p>
              <h2 className="mt-1 text-xl font-display font-bold leading-snug text-balance">
                {!dueToday.length
                  ? 'لا خطوات اليوم'
                  : doneToday.length === dueToday.length
                    ? `${female ? 'أتممتِ' : 'أتممتَ'} خطوات اليوم كلها`
                    : `بقي ${ar(dueToday.length - doneToday.length)} من ${ar(dueToday.length)}`}
              </h2>
              <p className="mt-1 text-[12.5px] text-on-accent/80 text-pretty">«{STEADY_HADITH.text}»</p>
            </div>
          </div>
          {facts.stepsDone ? (
            <div className="relative mt-4 grid grid-cols-3 gap-2">
              {[
                { v: facts.stepsDone, l: 'خطوة أنجزتها' },
                { v: running.length, l: running.length === 1 ? 'برنامج جارٍ' : 'برامج جارية' },
                { v: facts.finished, l: 'برامج أتممتها' },
              ].map((x) => (
                <div key={x.l} className="rounded-2xl bg-on-accent/10 px-2 py-2.5 text-center">
                  <p className="text-lg font-counter font-bold tabular-nums leading-tight">{ar(x.v)}</p>
                  <p className="text-[10.5px] text-on-accent/75 leading-tight">{x.l}</p>
                </div>
              ))}
            </div>
          ) : null}
        </Card>
      ) : (
        <Card variant="hero" className="p-5">
          <ArchMotif className="absolute -top-6 -start-8 w-40 opacity-15" />
          <div className="relative">
            <p className="text-xs text-on-accent/75">برامج التدرّج</p>
            <h2 className="mt-1 text-[22px] font-display font-bold leading-snug text-balance">ابدأ صغيراً، ودُم عليه حتى يصير عادتك</h2>
            <ol className="mt-4 grid grid-cols-3 gap-2">
              {HOW.map(({ Icon, text }, i) => (
                <li key={text} className="rounded-2xl bg-on-accent/10 px-2 py-3 flex flex-col items-center gap-1.5 text-center">
                  <span className="relative inline-flex">
                    <Icon size={18} className="text-gold-light" aria-hidden />
                    <span className="absolute -top-2 -end-3 text-[10px] font-counter tabular-nums text-on-accent/70">{ar(i + 1)}</span>
                  </span>
                  <span className="text-[11.5px] leading-snug text-on-accent/90 text-balance">{text}</span>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-[12.5px] text-on-accent/80 text-pretty">
              «{STEADY_HADITH.text}» <span className="text-on-accent/65">{STEADY_HADITH.ref}</span>
            </p>
            {suggestion ? (
              <Button variant="gold" size="md" className="mt-4" leftIcon={<Sparkles size={16} />} onClick={() => navigate(`/programs?tpl=${suggestion.id}`)}>
                ابدأ بـ«{suggestion.title}»
              </Button>
            ) : null}
            {facts.finished ? (
              <p className="mt-3 text-[12px] text-on-accent/75">
                {female ? 'أتممتِ' : 'أتممتَ'} {countAr(facts.finished, 'برنامجاً واحداً', 'برنامجين', 'برامج', 'برنامجاً')} بفضل الله، فاختر ما بعده.
              </p>
            ) : null}
          </div>
        </Card>
      )}

      {running.length > WARN_RUNNING ? (
        <Card variant="inset" className="p-4 flex items-start gap-3">
          <AlertTriangle size={18} className="mt-0.5 text-warning shrink-0" aria-hidden />
          <p className="text-[12.5px] leading-relaxed text-text-secondary dark:text-text-on-dark/80 text-pretty">
            تحمل {ar(running.length)} برامج معاً. القليل الدائم خيرٌ من كثيرٍ منقطع، فأوقف مؤقتاً ما يُثقلك وأتمّ ما بين يديك.
          </p>
        </Card>
      ) : null}

      {running.length ? (
        <section className="flex flex-col gap-2.5">
          <SectionTitle title="برامجي الجارية" subtitle={countAr(running.length, 'برنامج واحد', 'برنامجان', 'برامج', 'برنامجاً')} />
          <div className="grid gap-3 lg:grid-cols-2">
            {running.map((r) => (
              <RunCard key={r.id} run={r} ev={evals.get(r.id)!} />
            ))}
          </div>
        </section>
      ) : null}

      {/* ── trophies ── */}
      {trophies.length ? (
        <section className="flex flex-col gap-2.5">
          <SectionTitle title="خزانة الإنجاز" subtitle={`${countAr(trophies.length, 'برنامجٌ أتممته', 'برنامجان أتممتهما', 'برامج أتممتها', 'برنامجاً أتممتها')} بفضل الله`} />
          <Card className="p-3">
            <ul className="grid grid-cols-3 gap-x-2 gap-y-4">
              {trophies.map((r) => {
                const ev = evals.get(r.id)!;
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => navigate(`/programs?run=${r.id}`)}
                      className="w-full flex flex-col items-center gap-1.5 text-center rounded-[var(--radius-inner)] px-1 py-2 hover:bg-gold/[0.08] transition-colors"
                    >
                      <Medallion size={58} tone="gold">
                        <ProgramGlyph icon={ev.def.icon} size={22} className="text-gold-dark dark:text-gold-light" />
                      </Medallion>
                      <span className="text-[12px] font-bold leading-snug text-text-primary dark:text-text-on-dark text-balance line-clamp-2">{ev.def.title}</span>
                      <span className="text-[10.5px] text-text-muted font-counter tabular-nums">{shortDate(ev.finishedOn!)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>
      ) : null}

      <SeasonBanner busy={busy} />

      {suggestion && running.length ? (
        <button
          type="button"
          onClick={() => navigate(`/programs?tpl=${suggestion.id}`)}
          className="text-start rounded-[var(--radius-card)] bg-gold/[0.08] dark:bg-gold/[0.06] ring-1 ring-gold/25 p-4 flex items-center gap-3 hover:bg-gold/[0.12] transition-colors"
        >
          <IconChip def={{ icon: suggestion.icon, level: 3 }} size={44} />
          <span className="flex-1 min-w-0">
            <span className="block text-[11.5px] text-text-muted">مقترحٌ لك بعد ما أتممت</span>
            <span className="block text-[14px] font-bold text-text-primary dark:text-text-on-dark text-balance">{suggestion.title}</span>
            <span className="block text-[12px] text-text-muted text-pretty">{suggestion.short}</span>
          </span>
          <ChevronLeft size={18} className="text-text-muted" aria-hidden />
        </button>
      ) : null}

      {/* ── catalogue ── */}
      <section className="flex flex-col gap-3">
        <SectionTitle title="اختر برنامجك" subtitle={`${ar(catalog.length)} برنامجاً، من بدايةٍ يسيرة إلى همّةٍ عالية`} />
        <Segmented
          scroll
          value={filter}
          onChange={setFilter}
          options={[{ value: 'all' as Filter, label: 'الكل' }, ...cats.map((c) => ({ value: c.id as Filter, label: c.title }))]}
        />
        <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
          {shown.map((c) => {
            const items = catalog.filter((t) => t.category === c.id);
            return (
              <section key={c.id} className="flex flex-col gap-2" aria-label={c.title}>
                {filter === 'all' ? (
                  <h3 className="px-1 text-[13px] font-bold text-text-secondary dark:text-text-on-dark/80">
                    {c.title} <span className="font-normal text-text-muted">· {c.subtitle}</span>
                  </h3>
                ) : (
                  <p className="px-1 text-[12.5px] text-text-muted">{c.subtitle}</p>
                )}
                <Card className="p-1.5">
                  <ul className="flex flex-col divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                    {items.map((t) => (
                      <CatalogRow key={t.id} t={t} running={busy.has(t.id)} />
                    ))}
                  </ul>
                </Card>
              </section>
            );
          })}
        </div>
      </section>

      <Card variant="gradient-edge" className="p-4 flex items-center gap-3">
        <span className="w-11 h-11 rounded-2xl bg-teal/10 text-teal dark:bg-teal/15 dark:text-teal-light inline-flex items-center justify-center shrink-0">
          <PenLine size={20} aria-hidden />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[14px] font-bold text-text-primary dark:text-text-on-dark">صمّم برنامجك</span>
          <span className="block text-[12px] text-text-muted text-pretty">أي عبادة بعدد أو ركعات أو صفحات، بالتدرّج الذي يناسبك</span>
        </span>
        <Button variant="soft" size="sm" onClick={onBuild}>
          ابدأ
        </Button>
      </Card>

      {stopped.length ? (
        <section className="flex flex-col gap-2.5">
          <SectionTitle title="برامج أوقفتها" subtitle="ما أنجزته فيها مكتوبٌ لك، والعودة متاحة متى شئت" />
          <Card className="p-1.5">
            <ul className="flex flex-col divide-y divide-black/[0.05] dark:divide-white/[0.06]">
              {stopped.map((r) => {
                const ev = evals.get(r.id)!;
                return (
                  <li key={r.id} className="flex items-center gap-2 pe-1.5">
                    <button
                      type="button"
                      onClick={() => navigate(`/programs?run=${r.id}`)}
                      className="flex-1 min-w-0 flex items-center gap-3 rounded-[var(--radius-inner)] px-3 py-3 text-start hover:bg-teal/5"
                    >
                      <span className="w-10 h-10 rounded-xl inline-flex items-center justify-center shrink-0 bg-cream-dark/70 dark:bg-white/[0.07] text-text-muted">
                        <ProgramGlyph icon={ev.def.icon} size={18} />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-[13.5px] font-bold text-text-primary dark:text-text-on-dark truncate">{ev.def.title}</span>
                        <span className="block text-[11.5px] text-text-muted">
                          أنجزت {ar(ev.doneCount)} من {ar(ev.total)}
                          {r.endedOn ? ` · ${shortDate(r.endedOn)}` : ''}
                        </span>
                      </span>
                    </button>
                    {r.templateId && templatesFor(gender).some((t) => t.id === r.templateId) && !busy.has(r.templateId) ? (
                      <Button variant="soft" size="sm" leftIcon={<RotateCcw size={14} />} onClick={() => navigate(`/programs?tpl=${r.templateId}`)}>
                        عُد إليه
                      </Button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>
      ) : null}

      {!running.length && !history.length ? (
        <p className="flex items-center justify-center gap-1.5 text-[12px] text-text-muted">
          <CalendarHeart size={13} aria-hidden /> البرنامج يذكّرك بخطوتك كل يوم، ويتحقّق بنفسه مما تسجّله في التطبيق
        </p>
      ) : null}
    </div>
  );
}
