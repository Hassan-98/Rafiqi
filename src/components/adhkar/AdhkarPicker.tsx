import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Check, ChevronLeft, Clock, Plus, Trash2, CircleDot, Headphones, Search, X } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { ArchMotif, Medallion, SectionTitle, Star8 } from '@/components/ui/Ornament';
import { HapticPressable } from '@/components/ui/HapticPressable';
import { SectionInsights } from '@/components/stats/SectionInsights';
import { freshSession, type DhikrSetProgress } from '@/store/dhikrSessionStore';
import { useTasbihStore } from '@/store/tasbihStore';
import { toArabicDigits } from '@/utils/arabicFormat';
import { normalizeArabic } from '@/lib/arabicSearch';
import { adhkarAudio } from '@/data/adhkarAudio';
import { Ring } from './Ring';
import { isItemDone, remainingMinutes, type NowSlot, type SetDescriptor } from './adhkarSets';
import { POST_PRAYER_NAME, POST_PRAYER_ORDER, postPrayerSetId } from './postPrayer';
import { usePrayerLogStore } from '@/store/prayerLogStore';
import type { PrayerName } from '@/types';

export interface SetProgress {
  total: number;
  completed: number;
  reps: number;
  minutes: number;
  started: boolean;
  done: boolean;
}

export function setProgress(set: SetDescriptor, raw: DhikrSetProgress | undefined): SetProgress {
  const { counts, skipped } = freshSession(raw);
  const total = set.items.length;
  let completed = 0;
  let reps = 0;
  for (const it of set.items) {
    if (isItemDone(it, counts, skipped)) completed++;
    reps += Math.min(it.count, counts[it.id] ?? 0);
  }
  return {
    total,
    completed,
    reps,
    minutes: remainingMinutes(set.items, counts, skipped),
    started: completed > 0 && completed < total,
    done: total > 0 && completed === total,
  };
}

const minutesLabel = (m: number) =>
  m <= 1 ? 'دقيقة واحدة' : m === 2 ? 'دقيقتان' : m <= 10 ? `${toArabicDigits(m)} دقائق` : `${toArabicDigits(m)} دقيقة`;
const dhikrCount = (n: number) =>
  n === 1 ? 'ذكر واحد' : n === 2 ? 'ذكران' : n <= 10 ? `${toArabicDigits(n)} أذكار` : `${toArabicDigits(n)} ذكراً`;

/** Does any dhikr in the set have a recitation? */
const canListen = (set: SetDescriptor) => set.items.some((it) => adhkarAudio(it.id));

/** The day's path, in the order it is lived. */
const PATH_ORDER = ['morning', 'postPrayer', 'evening', 'sleep'];

interface AdhkarPickerProps {
  sets: SetDescriptor[];
  sessions: Record<string, DhikrSetProgress>;
  slot: NowSlot;
  onOpen: (id: string) => void;
  /** Open the set already in listening mode. */
  onListen: (id: string) => void;
  onCreate: () => void;
  onDelete: (id: string) => void;
}

/**
 * The الأذكار landing (redesign 2026-12-18): the «الآن» hero, «مسار يومك» —
 * the day's adhkar on one timeline (morning → after each prayer → evening →
 * sleep) — the misbaha and the user's own sets, the searchable library, and
 * the insights last.
 */
export function AdhkarPicker({ sets, sessions, slot, onOpen, onListen, onCreate, onDelete }: AdhkarPickerProps) {
  const progress = useMemo(() => {
    const out: Record<string, SetProgress> = {};
    for (const s of sets) out[s.id] = setProgress(s, sessions[s.id]);
    return out;
  }, [sets, sessions]);

  const path = PATH_ORDER.map((id) => sets.find((s) => s.id === id && !s.custom && !s.library)).filter(
    (s): s is SetDescriptor => !!s,
  );
  const custom = sets.filter((s) => s.custom);
  const library = sets.filter((s) => s.library);
  // Post-prayer time → the adhkar of the prayer that just passed.
  const nowId = slot.setId === 'postPrayer' ? postPrayerSetId(slot.prayer.prayer) : slot.setId;
  const nowSet = sets.find((s) => s.id === nowId) ?? path[0];

  return (
    <div className="flex flex-col gap-6">
      {nowSet ? (
        <NowHero
          set={nowSet}
          p={progress[nowSet.id]}
          kicker={slot.kicker}
          onOpen={() => onOpen(nowSet.id)}
          onListen={canListen(nowSet) && !progress[nowSet.id].done ? () => onListen(nowSet.id) : undefined}
        />
      ) : null}

      <DayPath path={path} progress={progress} slot={slot} onOpen={onOpen} onListen={onListen} />

      <div className="grid grid-cols-2 gap-3">
        <TasbihTile />
        <HapticPressable
          onClick={onCreate}
          className="relative w-full text-start rounded-[var(--radius-card)] p-4 flex flex-col gap-3 min-h-32 border border-dashed border-teal/30 bg-teal/[0.03] hover:bg-teal/5 transition-colors"
        >
          <span className="w-11 h-11 rounded-2xl bg-teal/10 text-teal dark:text-teal-light inline-flex items-center justify-center">
            <Plus size={20} aria-hidden />
          </span>
          <span className="mt-auto block">
            <span className="block text-[15px] font-bold text-text-primary dark:text-text-on-dark">مجموعة خاصة</span>
            <span className="block text-[11px] text-text-muted text-pretty">اختر أذكارك أو اكتبها بعددها</span>
          </span>
        </HapticPressable>
      </div>

      {custom.length > 0 ? <MySets sets={custom} progress={progress} onOpen={onOpen} onDelete={onDelete} /> : null}

      {library.length > 0 ? <Library sets={library} progress={progress} onOpen={onOpen} /> : null}

      <section className="flex flex-col gap-2.5">
        <SectionTitle title="تقدّمك في الأذكار" />
        <SectionInsights domain="dhikr" statsTo="/stats/dhikr" />
      </section>
    </div>
  );
}

function NowHero({
  set,
  p,
  kicker,
  onOpen,
  onListen,
}: {
  set: SetDescriptor;
  p: SetProgress;
  kicker: string;
  onOpen: () => void;
  onListen?: () => void;
}) {
  const status = p.done
    ? 'أتممتها اليوم، تقبّل الله منك'
    : p.started
      ? `قرأت ${toArabicDigits(p.completed)} من ${toArabicDigits(p.total)}، تابع من حيث توقفت`
      : `${dhikrCount(p.total)} تنتظرك الآن`;
  const cta = p.done ? 'مراجعة' : p.started ? 'متابعة' : 'ابدأ الآن';

  return (
    <Card variant="hero" className="p-5">
      <ArchMotif className="absolute -top-5 -end-6 w-40 opacity-[0.13]" />
      <p className="relative inline-flex items-center gap-1.5 rounded-full bg-on-accent/10 ring-1 ring-on-accent/15 px-2.5 py-1 text-[11.5px] text-on-accent/85">
        <Star8 size={10} className="text-gold-light" />
        الآن · {kicker}
      </p>
      <div className="relative mt-3 flex items-center gap-4">
        <div className="flex-1 min-w-0">
          <h2 className="font-ornate text-[34px] leading-[1.2] font-bold text-balance">{set.label}</h2>
          <p className="mt-1 text-[13px] text-on-accent/80 text-pretty">{status}</p>
        </div>
        <Ring value={p.total ? p.completed / p.total : 0} size={86} stroke={7} className="text-gold-light" trackClassName="text-on-accent/15">
          {p.done ? (
            <Check size={30} strokeWidth={2.6} className="text-gold-light" />
          ) : (
            <span className="flex flex-col items-center leading-none">
              <span className="font-counter text-xl font-bold tabular-nums">{toArabicDigits(p.completed)}</span>
              <span className="mt-1 text-[10px] text-on-accent/70 font-counter">من {toArabicDigits(p.total)}</span>
            </span>
          )}
        </Ring>
      </div>
      <div className="relative mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        <HapticPressable
          onClick={onOpen}
          haptic="medium"
          className="min-h-12 px-5 rounded-2xl bg-on-accent text-teal-dark font-bold text-[15px] inline-flex items-center gap-1.5 shadow-[var(--shadow-sm)]"
        >
          {cta}
          <ChevronLeft size={17} aria-hidden />
        </HapticPressable>
        {onListen ? (
          <HapticPressable
            onClick={onListen}
            aria-label={`استمع إلى ${set.label}`}
            className="min-h-12 px-4 rounded-2xl bg-on-accent/12 ring-1 ring-on-accent/20 text-on-accent font-semibold text-[14px] inline-flex items-center gap-1.5"
          >
            <Headphones size={16} aria-hidden />
            استمع
          </HapticPressable>
        ) : null}
        {!p.done && p.minutes > 0 ? (
          <span className="inline-flex items-center gap-1 text-xs text-on-accent/80">
            <Clock size={13} aria-hidden /> نحو {minutesLabel(p.minutes)}
          </span>
        ) : null}
      </div>
    </Card>
  );
}

/**
 * «مسار يومك»: the four daily readings on one line, in the order of the day.
 * The one for now is lifted; a finished one turns gold. أذكار بعد الصلاة
 * carries a chip per prayer that opens that prayer's own reading.
 */
function DayPath({
  path,
  progress,
  slot,
  onOpen,
  onListen,
}: {
  path: SetDescriptor[];
  progress: Record<string, SetProgress>;
  slot: NowSlot;
  onOpen: (id: string) => void;
  onListen: (id: string) => void;
}) {
  const day = usePrayerLogStore((s) => s.log[slot.prayer.dateKey]);
  const said = POST_PRAYER_ORDER.filter((p) => day?.[p]?.adhkar).length;
  const doneCount = path.filter((s) => (s.id === 'postPrayer' ? said === 5 : progress[s.id].done)).length;

  return (
    <section className="flex flex-col gap-3">
      <SectionTitle
        title="مسار يومك"
        subtitle="بترتيب يومك، ويُحفظ تقدّمك فتابع متى شئت"
        action={
          <span className="font-counter tabular-nums text-xs text-text-muted">
            {toArabicDigits(doneCount)}/{toArabicDigits(path.length)}
          </span>
        }
      />
      <Card className="p-1.5">
        <ol className="relative">
          {/* The thread through the beads, behind them. */}
          <span aria-hidden className="absolute start-[2.125rem] top-10 bottom-10 w-0.5 -translate-x-1/2 rtl:translate-x-1/2 rounded-full bg-teal/15" />
          {path.map((s) =>
            s.id === 'postPrayer' ? (
              <PostPrayerStop key={s.id} slot={slot} said={said} day={day} onOpen={(p) => onOpen(postPrayerSetId(p))} />
            ) : (
              <PathStop
                key={s.id}
                set={s}
                p={progress[s.id]}
                isNow={s.id === slot.setId}
                onOpen={() => onOpen(s.id)}
                onListen={canListen(s) && !progress[s.id].done ? () => onListen(s.id) : undefined}
              />
            ),
          )}
        </ol>
      </Card>
    </section>
  );
}

function StopBead({ value, done, children }: { value: number; done: boolean; children: ReactNode }) {
  return (
    <span className="relative z-[1] rounded-full bg-white dark:bg-dark-card">
      <Ring
        value={value}
        size={44}
        stroke={8}
        className={done ? 'text-gold' : 'text-teal dark:text-teal-light'}
        trackClassName={done ? 'text-gold/20' : 'text-cream-dark dark:text-dark-surface'}
      >
        <span
          className={[
            'w-8 h-8 rounded-full inline-flex items-center justify-center',
            done ? 'bg-gold/15 text-gold-dark dark:text-gold-light' : 'bg-teal/10 text-teal dark:text-teal-light',
          ].join(' ')}
        >
          {children}
        </span>
      </Ring>
    </span>
  );
}

const NowTag = () => (
  <span className="shrink-0 text-[10.5px] font-bold rounded-full px-2 py-0.5 bg-gold/20 text-gold-dark dark:text-gold-light">الآن</span>
);

function stopRowClass(isNow: boolean) {
  return [
    'relative flex items-center gap-3 rounded-[var(--radius-inner)] px-3 py-3',
    isNow ? 'bg-teal/[0.07] dark:bg-teal/10 ring-1 ring-teal/20' : '',
  ].join(' ');
}

function PathStop({
  set,
  p,
  isNow,
  onOpen,
  onListen,
}: {
  set: SetDescriptor;
  p: SetProgress;
  isNow: boolean;
  onOpen: () => void;
  onListen?: () => void;
}) {
  const status = p.done
    ? 'مكتملة اليوم'
    : p.started
      ? `${toArabicDigits(p.completed)} من ${toArabicDigits(p.total)} · بقي ${minutesLabel(p.minutes)}`
      : `نحو ${minutesLabel(p.minutes)}`;
  return (
    <li className={stopRowClass(isNow && !p.done)}>
      <button type="button" onClick={onOpen} aria-label={`${set.label} — ${status}`} className="flex-1 min-w-0 flex items-center gap-3 text-start">
        <StopBead value={p.total ? p.completed / p.total : 0} done={p.done}>
          {p.done ? <Check size={16} strokeWidth={2.8} /> : <set.Icon size={16} />}
        </StopBead>
        <span className="flex-1 min-w-0">
          <span className="flex items-center gap-2">
            <span className="truncate text-[15px] font-bold text-text-primary dark:text-text-on-dark">{set.label}</span>
            {isNow && !p.done ? <NowTag /> : null}
          </span>
          <span className="block text-[11px] text-text-muted">
            {set.when ? `${set.when} · ` : ''}
            {dhikrCount(p.total)}
          </span>
          <span
            className={[
              'block mt-0.5 text-[11.5px] font-semibold',
              p.done ? 'text-gold-dark dark:text-gold-light' : 'text-teal dark:text-teal-light',
            ].join(' ')}
          >
            {status}
          </span>
        </span>
      </button>
      {onListen ? (
        <HapticPressable
          onClick={onListen}
          aria-label={`استمع إلى ${set.label}`}
          className="w-11 h-11 rounded-2xl shrink-0 inline-flex items-center justify-center bg-teal/10 dark:bg-teal/15 text-teal dark:text-teal-light"
        >
          <Headphones size={17} aria-hidden />
        </HapticPressable>
      ) : (
        <ChevronLeft size={16} className="text-text-muted shrink-0" aria-hidden />
      )}
    </li>
  );
}

/** أذكار بعد الصلاة — five readings a day, one per fard, each a chip of its own. */
function PostPrayerStop({
  slot,
  said,
  day,
  onOpen,
}: {
  slot: NowSlot;
  said: number;
  day: Partial<Record<PrayerName, { adhkar?: boolean }>> | undefined;
  onOpen: (p: PrayerName) => void;
}) {
  const cur = slot.prayer.prayer;
  const curSaid = !!day?.[cur]?.adhkar;
  const isNow = slot.setId === 'postPrayer' && !curSaid;
  const all = said === 5;
  return (
    <li className={stopRowClass(isNow)}>
      <button
        type="button"
        onClick={() => onOpen(cur)}
        aria-label={`أذكار بعد ${POST_PRAYER_NAME[cur]} — قيلت بعد ${toArabicDigits(said)} من ٥ صلوات اليوم`}
        className="self-start"
      >
        <StopBead value={said / 5} done={all}>
          {all ? <Check size={16} strokeWidth={2.8} /> : <span className="font-counter text-[12px] font-bold">{toArabicDigits(said)}/٥</span>}
        </StopBead>
      </button>
      <span className="flex-1 min-w-0">
        <button type="button" onClick={() => onOpen(cur)} tabIndex={-1} aria-hidden className="block w-full text-start">
          <span className="flex items-center gap-2">
            <span className="truncate text-[15px] font-bold text-text-primary dark:text-text-on-dark">أذكار بعد الصلاة</span>
            {isNow ? <NowTag /> : null}
          </span>
          <span className="block text-[11px] text-text-muted">بعد كل فريضة، خمس مرات في اليوم</span>
        </button>
        <span className="mt-2 grid grid-cols-5 gap-1">
          {POST_PRAYER_ORDER.map((p) => {
            const done = !!day?.[p]?.adhkar;
            return (
              <button
                key={p}
                type="button"
                onClick={() => onOpen(p)}
                aria-label={`أذكار بعد ${POST_PRAYER_NAME[p]}${done ? '، قيلت' : ''}`}
                className={[
                  'min-h-8 rounded-lg inline-flex items-center justify-center gap-0.5 text-[11px] font-bold transition-colors',
                  done
                    ? 'bg-[image:var(--gradient-gold)] text-[#2a1d05]'
                    : p === cur
                      ? 'bg-teal/12 text-teal dark:text-teal-light ring-1 ring-teal/30'
                      : 'bg-cream-dark/60 dark:bg-dark-surface text-text-secondary hover:bg-teal/10',
                ].join(' ')}
              >
                {done ? <Check size={11} strokeWidth={3} aria-hidden /> : null}
                {POST_PRAYER_NAME[p].replace('ال', '')}
              </button>
            );
          })}
        </span>
      </span>
    </li>
  );
}

function TasbihTile() {
  const navigate = useNavigate();
  const counters = useTasbihStore((s) => s.counters);
  const activeId = useTasbihStore((s) => s.activeId);
  const active = counters.find((c) => c.id === activeId);
  const lifetime = counters.reduce((n, c) => n + c.totalLifetimeCount, 0);
  return (
    <HapticPressable
      onClick={() => navigate('/tasbih')}
      className="relative isolate overflow-hidden w-full text-start rounded-[var(--radius-card)] p-4 flex flex-col gap-3 min-h-32 bg-[image:var(--gradient-hero-light)] dark:bg-[image:var(--gradient-hero-dark)] ring-1 ring-gold/30 dark:ring-gold/20 shadow-[var(--shadow-sm)]"
    >
      <span aria-hidden className="lattice lattice-fade text-gold" />
      <Medallion size={46} tone="gold">
        <CircleDot size={18} className="text-gold-dark dark:text-gold-light" />
      </Medallion>
      <span className="relative mt-auto block min-w-0">
        <span className="block text-[15px] font-bold text-text-primary dark:text-text-on-dark">السبحة</span>
        <span className="block text-[11px] text-text-muted truncate">
          {active ? `${active.name} · ` : ''}
          <span className="font-counter">{toArabicDigits(lifetime)}</span> تسبيحة
        </span>
      </span>
    </HapticPressable>
  );
}

function SetRing({ p, Icon }: { p: SetProgress; Icon: SetDescriptor['Icon'] }) {
  return (
    <Ring value={p.total ? p.completed / p.total : 0} size={40} stroke={9} className={p.done ? 'text-gold' : 'text-teal dark:text-teal-light'}>
      {p.done ? <Check size={15} className="text-gold-dark dark:text-gold-light" /> : <Icon size={15} className="text-teal dark:text-teal-light" />}
    </Ring>
  );
}

const setMeta = (p: SetProgress) =>
  `${dhikrCount(p.total)}${p.done ? ' · مكتملة اليوم' : p.completed > 0 ? ` · ${toArabicDigits(p.completed)} من ${toArabicDigits(p.total)}` : ''}`;

function MySets({
  sets,
  progress,
  onOpen,
  onDelete,
}: {
  sets: SetDescriptor[];
  progress: Record<string, SetProgress>;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <section className="flex flex-col gap-3">
      <SectionTitle title="مجموعاتي" subtitle="أذكار اخترتها أو كتبتها بنفسك" />
      <Card className="p-1.5">
        {sets.map((s, i) => (
          <div
            key={s.id}
            className={[
              'flex items-center gap-1 rounded-[var(--radius-inner)] hover:bg-teal/5',
              i > 0 ? 'border-t border-black/[0.04] dark:border-white/[0.05]' : '',
            ].join(' ')}
          >
            <button type="button" onClick={() => onOpen(s.id)} className="flex-1 min-w-0 flex items-center gap-3 px-3 py-3 text-start">
              <SetRing p={progress[s.id]} Icon={s.Icon} />
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-semibold text-text-primary dark:text-text-on-dark truncate">{s.label}</span>
                <span className="block text-[11px] text-text-muted">{setMeta(progress[s.id])}</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => onDelete(s.id)}
              aria-label={`حذف ${s.label}`}
              className="w-11 h-11 me-1 rounded-xl inline-flex items-center justify-center text-text-muted hover:text-danger hover:bg-danger/10 transition-colors shrink-0"
            >
              <Trash2 size={16} aria-hidden />
            </button>
          </div>
        ))}
      </Card>
    </section>
  );
}

const LIBRARY_COLLAPSED = 8;

/** «مكتبة الأذكار»: every other islambook category, searchable by name or by the words of its adhkar. */
function Library({ sets, progress, onOpen }: { sets: SetDescriptor[]; progress: Record<string, SetProgress>; onOpen: (id: string) => void }) {
  const [all, setAll] = useState(false);
  const [query, setQuery] = useState('');
  const index = useMemo(
    () => sets.map((s) => ({ s, label: normalizeArabic(s.label), body: normalizeArabic(s.items.map((it) => it.arabic).join(' ')) })),
    [sets],
  );
  // Typed but nothing Arabic left after normalising (e.g. Latin) → no match, not «everything».
  const searching = query.trim().length > 0;
  const q = normalizeArabic(query);
  const found = !searching
    ? sets
    : q
      ? [...index.filter((x) => x.label.includes(q)), ...index.filter((x) => !x.label.includes(q) && x.body.includes(q))].map((x) => x.s)
      : [];
  const shown = searching || all ? found : found.slice(0, LIBRARY_COLLAPSED);

  return (
    <section className="flex flex-col gap-3">
      <SectionTitle title="مكتبة الأذكار" subtitle={`${toArabicDigits(sets.length)} باباً من أذكار اليوم والليلة والأدعية`} />
      <Input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="ابحث: السفر، المطر، الكرب…"
        aria-label="ابحث في مكتبة الأذكار"
        leftIcon={<Search size={16} />}
        enterKeyHint="search"
      />
      {shown.length > 0 ? (
        <div className="grid grid-cols-2 gap-2.5">
          {shown.map((s) => {
            const p = progress[s.id];
            return (
              <HapticPressable
                key={s.id}
                onClick={() => onOpen(s.id)}
                className="w-full text-start rounded-[var(--radius-inner)] bg-white dark:bg-dark-card ring-1 ring-black/[0.04] dark:ring-white/[0.06] shadow-[var(--shadow-xs)] p-3 flex items-center gap-2.5 min-h-16"
              >
                <SetRing p={p} Icon={s.Icon} />
                <span className="flex-1 min-w-0">
                  <span className="block text-[13px] font-semibold leading-snug text-text-primary dark:text-text-on-dark line-clamp-2">{s.label}</span>
                  <span className={`block text-[10.5px] ${p.done ? 'text-gold-dark dark:text-gold-light font-semibold' : 'text-text-muted'}`}>
                    {p.done ? 'مكتملة اليوم' : dhikrCount(p.total)}
                  </span>
                </span>
              </HapticPressable>
            );
          })}
        </div>
      ) : (
        <Card variant="inset" className="p-4 flex items-center justify-between gap-3">
          <p className="text-sm text-text-secondary text-pretty">لا باب ولا ذكر فيه «{query.trim()}»</p>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="shrink-0 min-h-10 px-3 rounded-xl text-xs font-bold text-teal dark:text-teal-light inline-flex items-center gap-1 hover:bg-teal/10"
          >
            <X size={14} aria-hidden /> امسح البحث
          </button>
        </Card>
      )}
      {!searching && sets.length > LIBRARY_COLLAPSED ? (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          aria-expanded={all}
          className="self-center min-h-10 px-4 text-xs font-bold text-teal dark:text-teal-light"
        >
          {all ? 'عرض أقل' : `عرض الأبواب كلها (${toArabicDigits(sets.length)})`}
        </button>
      ) : null}
    </section>
  );
}
