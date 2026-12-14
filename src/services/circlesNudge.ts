/**
 * «حلقات العلم» beyond their own tab — PURE (scripts/circlesNudge.test.ts).
 *
 *  circleRhythm     the last seven days studied, this week's minutes and lessons, weeks in a row.
 *  circleHomeFocus  the one thing Home's card shows (null: nothing worth a card).
 *  circleAttention  «يحتاج انتباهك»: a lesson live now or within the hour; «هل حضرت؟» after one.
 *  circleNudges     «رفيقك اليومي» candidates for today + 2 days: «قبل الدرس» before a live
 *                   lesson, «هل حضرت؟» after it, a series one or two lessons from done, a series
 *                   quiet longer than the user's own rhythm (at the hour they usually study),
 *                   today's «ثمرة», and a note from a week / a month ago to recall.
 *  circleActed      did the user act on a delivered nudge.
 *
 * «قبل الدرس» stands in for the circle's earliest own timed reminder up to the companion's
 * horizon (studyModel.handedOffset / companionHorizon); the rest of its reminders stay its own.
 */
import { differenceInCalendarDays } from 'date-fns';
import type { AttentionItem, DayTimes } from '@/services/dayAttention';
import type { CompanionCandidate } from '@/services/attention/registry';
import type { SnapshotEvent } from '@/services/insightsEngine';
import { usualMinute } from '@/services/attention/learning';
import {
  atTime, clockAr, dayKey, durationAr, handedOffset, inAr, lessonLead, lessonList, lessonsDone, nextLessonN, parseKey,
  platformPhrase, shiftKey, upNext, type LessonLog, type StudyCircle,
} from '@/store/studyModel';
import { toArabicDigits as ar } from '@/utils/arabicFormat';

const MIN = 60_000;
const HOUR = 60 * MIN;

/** Why it matters — Qur'an with its sura and ayah, hadith from the two Sahihs. One a day, by date. */
export const KNOWLEDGE_TEXTS: { text: string; source: string; quran?: boolean }[] = [
  { text: '«مَن سلك طريقاً يلتمس فيه علماً سهّل الله له به طريقاً إلى الجنة»', source: 'رواه مسلم' },
  { text: '«مَن يُرِدِ اللهُ به خيراً يُفقِّهْه في الدِّين»', source: 'متفق عليه' },
  { text: 'وَقُل رَّبِّ زِدْنِي عِلْمًا', source: 'طه ١١٤', quran: true },
  { text: '«أحبُّ الأعمال إلى الله أدومُها وإن قلّ»', source: 'متفق عليه' },
  { text: 'يَرْفَعِ اللَّهُ الَّذِينَ آمَنُوا مِنكُمْ وَالَّذِينَ أُوتُوا الْعِلْمَ دَرَجَاتٍ', source: 'المجادلة ١١', quran: true },
  {
    text: '«وما اجتمع قومٌ في بيتٍ من بيوت الله يتلون كتاب الله ويتدارسونه بينهم إلا نزلت عليهم السكينة، وغشيتهم الرحمة، وحفّتهم الملائكة، وذكرهم الله فيمن عنده»',
    source: 'رواه مسلم',
  },
  { text: 'قُلْ هَلْ يَسْتَوِي الَّذِينَ يَعْلَمُونَ وَالَّذِينَ لَا يَعْلَمُونَ', source: 'الزمر ٩', quran: true },
  { text: '«إذا مات الإنسان انقطع عنه عملُه إلا من ثلاثة: …أو علمٍ يُنتفَع به…»', source: 'رواه مسلم' },
];

/** The text of `key`'s day (the same one all day, a new one tomorrow). */
export function knowledgeText(key: string, shift = 0) {
  const n = Math.floor(parseKey(key).getTime() / 86_400_000) + shift;
  return KNOWLEDGE_TEXTS[((n % KNOWLEDGE_TEXTS.length) + KNOWLEDGE_TEXTS.length) % KNOWLEDGE_TEXTS.length];
}
const quoted = (t: { text: string; source: string; quran?: boolean }) => `${t.quran ? `﴿${t.text}﴾` : t.text} ${t.source}`;

/** Real study: not a missed session, not «watched before the app». */
const studied = (l: LessonLog) => l.status !== 'missed' && !l.backfill;
/** A finished lesson (or a session attended) — not part of one. */
const finished = (l: LessonLog) => studied(l) && !l.partial;

/** When this circle last moved forward (a lesson or part of one), else when it was added. */
export const lastProgress = (c: StudyCircle): number => Math.max(c.createdAt, ...c.log.filter(studied).map((l) => l.date));

/** Lessons left in a series of known size (null: not a series, or its size unknown). */
export function lessonsLeft(c: StudyCircle): number | null {
  if (c.format !== 'series' || !c.totalLessons) return null;
  return Math.max(0, c.totalLessons - lessonsDone(c));
}

/**
 * Quiet days before a series counts as waiting: twice the user's usual gap between
 * study days in it (its last dozen), 3–10; 4 until it has three days.
 */
export function quietDays(c: StudyCircle): number {
  const days = [...new Set(c.log.filter(studied).map((l) => dayKey(l.date)))].sort().slice(-12);
  if (days.length < 3) return 4;
  const gaps = days.slice(1).map((d, i) => differenceInCalendarDays(parseKey(d), parseKey(days[i]))).sort((a, b) => a - b);
  return Math.min(10, Math.max(3, gaps[Math.floor(gaps.length / 2)] * 2));
}

/** The minute of the day the user usually studies (≥3 days in the last month), else null. */
export function usualStudyMinute(circles: readonly StudyCircle[], now: Date): number | null {
  const events = circles.flatMap((c) =>
    c.log.filter(studied).map((l): SnapshotEvent => ({ ts: l.date, dateKey: dayKey(l.date), domain: 'study', title: c.title, amount: 1 })),
  );
  return usualMinute(events, () => true, now, false, 30);
}

/** The circle's sessions (weekly slots and one-offs) that start on day `key`, earliest first. `ref`: s<slot> | x<session id>. */
export function sessionsOn(c: StudyCircle, key: string): { at: number; endAt: number; ref: string; title?: string }[] {
  const day = parseKey(key);
  const out: { at: number; endAt: number; ref: string; title?: string }[] = [];
  c.slots.forEach((s, i) => {
    if (s.weekday !== day.getDay()) return;
    const at = atTime(day, s.time).getTime();
    out.push({ at, endAt: at + (s.durationMin ?? 60) * MIN, ref: `s${i}` });
  });
  for (const s of c.sessions) if (dayKey(s.at) === key) out.push({ at: s.at, endAt: s.at + (s.durationMin ?? 60) * MIN, ref: `x${s.id}`, title: s.title });
  return out.sort((a, b) => a.at - b.at);
}

/** Anything recorded for the circle on `key` (attended, missed or watched) answers that day's session. */
const answered = (c: StudyCircle, key: string) => c.log.some((l) => dayKey(l.date) === key);
const lessonMinutes = (c: StudyCircle, l: LessonLog) => l.durationMin ?? (c.format === 'series' && lessonList(c).length > 1 ? 0 : (c.durationMin ?? 0));

// ── the rhythm ───────────────────────────────────────────────────────────────

export interface Rhythm {
  /** The last seven days, oldest first: studied or not. */
  week: { key: string; on: boolean }[];
  /** Days studied of those seven, the minutes and the lessons finished in them. */
  days: number;
  minutes: number;
  lessons: number;
  /** Weeks (Saturday to Friday) in a row with a study day — this one, or the last while this one is still open. */
  weeks: number;
  today: boolean;
}

export function circleRhythm(circles: readonly StudyCircle[], now: number): Rhythm {
  const today = dayKey(now);
  const keys = Array.from({ length: 7 }, (_, i) => shiftKey(today, i - 6));
  const on = new Set<string>();
  let minutes = 0;
  let lessons = 0;
  for (const c of circles) {
    for (const l of c.log) {
      if (!studied(l)) continue;
      const k = dayKey(l.date);
      on.add(k);
      if (k < keys[0] || k > today) continue;
      minutes += lessonMinutes(c, l);
      if (!l.partial) lessons++;
    }
  }
  const weekOf = (k: string) => shiftKey(k, -((parseKey(k).getDay() + 1) % 7));
  const weeksOn = new Set([...on].map(weekOf));
  let w = weekOf(today);
  if (!weeksOn.has(w)) w = shiftKey(w, -7);
  let weeks = 0;
  while (weeksOn.has(w) && weeks < 520) {
    weeks++;
    w = shiftKey(w, -7);
  }
  const week = keys.map((key) => ({ key, on: on.has(key) }));
  return { week, days: week.filter((d) => d.on).length, minutes, lessons, weeks, today: on.has(today) };
}

// ── Home ─────────────────────────────────────────────────────────────────────

export type HomeFocus =
  | { kind: 'finish'; c: StudyCircle; left: number; n: number; title?: string; url?: string }
  | { kind: 'session'; c: StudyCircle; at: number }
  | { kind: 'continue'; c: StudyCircle; n: number; title?: string; durationMin?: number; url?: string; quiet: number }
  | null;

/** A series' next lesson, as upNext reads it (null: none to watch now). */
function nextLesson(c: StudyCircle, now: number) {
  const up = upNext(c, now);
  return up?.kind === 'lesson' ? up : null;
}

/**
 * The card's one thing: a series one or two lessons from done › a session later
 * today (within the hour it is «يحتاج انتباهك»'s) › the series to continue, while
 * nothing was studied today. Null when there is nothing worth a card.
 */
export function circleHomeFocus(circles: readonly StudyCircle[], now: number): HomeFocus {
  const active = circles.filter((c) => c.status === 'active');
  if (!active.length) return null;
  const today = dayKey(now);
  const todayStudied = (c: StudyCircle) => c.log.some((l) => studied(l) && dayKey(l.date) === today);
  const series = active
    .map((c) => ({ c, up: nextLesson(c, now) }))
    .filter((x): x is { c: StudyCircle; up: NonNullable<ReturnType<typeof nextLesson>> } => !!x.up)
    .sort((a, b) => lastProgress(b.c) - lastProgress(a.c));

  for (const { c, up } of series) {
    const left = lessonsLeft(c);
    if (left && left <= 2 && c.log.some(studied) && !todayStudied(c)) return { kind: 'finish', c, left, n: up.n, title: up.title, url: up.url };
  }
  const later = active
    .flatMap((c) => sessionsOn(c, today).filter((s) => s.at - now > HOUR).map((s) => ({ c, at: s.at })))
    .sort((a, b) => a.at - b.at)[0];
  if (later) return { kind: 'session', ...later };
  if (active.some(todayStudied)) return null;
  const s = series[0];
  if (!s) return null;
  const quiet = differenceInCalendarDays(now, lastProgress(s.c));
  return { kind: 'continue', c: s.c, n: s.up.n, title: s.up.title, durationMin: s.up.durationMin, url: s.up.url, quiet };
}

/** «يحتاج انتباهك»: a session live now or within the hour; after a live one, «هل حضرت؟» for three hours. */
export function circleAttention(circles: readonly StudyCircle[], now: number): AttentionItem[] {
  const today = dayKey(now);
  const out: AttentionItem[] = [];
  for (const c of circles) {
    if (c.status !== 'active' || answered(c, today)) continue;
    const where = platformPhrase(c.platform);
    for (const s of sessionsOn(c, today)) {
      const to = `/study/circle/${c.id}`;
      if (now < s.endAt && s.at - now <= HOUR) {
        const live = s.at <= now;
        out.push({
          id: `circle-${c.id}-${s.at}`,
          level: 'closing',
          icon: 'study',
          kicker: live ? 'يُبث الآن' : 'حلقات العلم',
          title: live ? `«${c.title}» الآن${where ? ` ${where}` : ''}` : `«${c.title}» ${inAr(s.at - now)}`,
          body: quoted(knowledgeText(today)),
          to,
          deadline: new Date(s.endAt),
          weight: 'extra',
          since: new Date(s.at - HOUR),
        });
      } else if (c.format === 'live' && now >= s.endAt && now - s.endAt < 3 * HOUR) {
        out.push({
          id: `circle-attend-${c.id}-${s.at}`,
          level: 'suggest',
          icon: 'study',
          kicker: 'حلقات العلم',
          title: `هل حضرت «${c.title}»؟`,
          body: 'سجّل حضورك، ودوّن فائدة واحدة منه قبل أن تُنسى.',
          to,
          weight: 'extra',
          since: new Date(s.endAt),
        });
      }
    }
  }
  return out;
}

// ── «رفيقك اليومي» ───────────────────────────────────────────────────────────

const pick = <T,>(xs: readonly T[], seed: number): T => xs[((seed % xs.length) + xs.length) % xs.length];
const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const lessonLine = (n: number, title?: string, durationMin?: number) =>
  `الدرس ${ar(n)}${title ? ` «${short(title, 48)}»` : ''}${durationMin ? `، ${durationAr(durationMin)}` : ''}`;

/** At most this many circle nudges a day besides «قبل الدرس» (the companion's own cap still applies). */
const PER_DAY = 3;

/**
 * «قبل الدرس»: when and where, which lesson (a one-off's title, or «الدرس n من N» when the
 * circle counts them), a line to get ready, and the last lesson's fruit — or, every other day, a text.
 */
function beforeLesson(c: StudyCircle, s: { at: number; ref: string; title?: string }, at: number, seed: number): CompanionCandidate {
  const n = nextLessonN(c);
  const ep = c.episodes?.[n - 1];
  const which = s.title
    ? `«${short(s.title, 48)}»`
    : c.totalLessons || ep || c.log.some((l) => l.n)
      ? `الدرس ${ar(n)}${c.totalLessons ? ` من ${ar(c.totalLessons)}` : ''}${ep?.title ? ` «${short(ep.title, 48)}»` : ''}`
      : '';
  const ready =
    c.platform === 'inperson'
      ? 'جدّد نيّتك، وخذ دفترك، واخرج مبكراً لتدرك أوّله'
      : `جدّد نيّتك، وجهّز دفترك${c.link ? '، وادخل قبل البدء بدقائق' : ''}`;
  const fruit = c.log.filter(finished).sort((a, b) => b.date - a.date)[0]?.notes?.trim();
  const tail = fruit ? `ومن الدرس الماضي: ${short(fruit, 90)}` : seed % 2 === 0 ? quoted(knowledgeText(dayKey(s.at))) : '';
  return {
    key: `before_${c.id}_${s.ref}`,
    title: `درسك «${short(c.title, 40)}» ${dayKey(at) === dayKey(s.at) ? '' : 'غداً '}الساعة ${clockAr(s.at)}`,
    body: [[platformPhrase(c.platform), which].filter(Boolean).join('، '), ready, tail].filter(Boolean).join('. '),
    at: new Date(at),
    // Never after the start; bound to the user's own time, so quiet hours don't hold it.
    latest: new Date(s.at),
    quietOk: true,
    weight: 'appointment',
    // One tap: the circle opens its link (Zoom / Telegram…) on arrival.
    to: `/study/circle/${c.id}${c.link ? '?join=1' : ''}`,
    label: 'قبل الدرس',
  };
}

/**
 * Candidates for today and the next two days. `timesOf` gives the prayer times
 * of a day (null without a location) for the defaults.
 */
export function circleNudges(circles: readonly StudyCircle[], nowD: Date, timesOf: (d: Date) => DayTimes | null): CompanionCandidate[] {
  const now = nowD.getTime();
  const active = circles.filter((c) => c.status === 'active');
  if (!active.length) return [];
  const usual = usualStudyMinute(circles, nowD);
  const out: CompanionCandidate[] = [];
  const today = dayKey(now);

  for (let i = 0; i < 3; i++) {
    const key = shiftKey(today, i);
    const day = parseKey(key);
    const times = timesOf(day);
    const seed = Math.floor(day.getTime() / 86_400_000);
    const ahead = (at: number) => at > now + 5 * MIN;
    const list: CompanionCandidate[] = [];

    // 0) «قبل الدرس» — each live lesson not yet answered, `lessonLead` before it (one about to
    //    start still gets it now). It replaces the circle's own earliest reminder: outside the three.
    for (const c of active) {
      if (handedOffset(c) == null || answered(c, key)) continue;
      for (const s of sessionsOn(c, key)) {
        if (s.at - now < 3 * MIN) continue;
        out.push(beforeLesson(c, s, Math.max(s.at - lessonLead(c) * MIN, now + 2 * MIN), seed));
      }
    }

    // 1) «هل حضرت؟» — after the day's last session of a live circle with its reminders on.
    for (const c of active) {
      if (!c.remindersEnabled || c.format !== 'live' || answered(c, key)) continue;
      const last = sessionsOn(c, key).slice(-1)[0];
      const at = last ? last.endAt + 10 * MIN : 0;
      if (!last || !ahead(at)) continue;
      list.push({
        key: `after_${c.id}`,
        title: `هل حضرت «${short(c.title, 40)}»؟`,
        body: 'سجّل حضورك ليبقى مجلسك في سجلّك، واكتب فائدة واحدة منه.',
        at: new Date(at),
        latest: new Date(at + 80 * MIN),
        to: `/study/circle/${c.id}`,
        label: 'حلقات العلم',
      });
    }

    // 2) one series: one or two lessons from done, else the one quiet longer than its rhythm.
    const studyAt = (() => {
      const d = new Date(day);
      if (usual != null) d.setHours(Math.floor(usual / 60), usual % 60, 0, 0);
      else if (times) d.setTime(times.isha.getTime() + 40 * MIN);
      else d.setHours(20, 30, 0, 0);
      return d.getTime();
    })();
    if (ahead(studyAt)) {
      const series = active
        .filter((c) => !c.dailyGoal?.enabled && !c.log.some((l) => studied(l) && dayKey(l.date) === key))
        .map((c) => ({ c, up: nextLesson(c, now), left: lessonsLeft(c), quiet: differenceInCalendarDays(day, lastProgress(c)) }))
        .filter((x) => x.up && x.quiet <= 30);
      const finish = series.find((x) => x.left && x.left <= 2 && x.quiet >= 2 && x.c.log.some(studied));
      const waiting = series.filter((x) => x.quiet >= quietDays(x.c)).sort((a, b) => lastProgress(b.c) - lastProgress(a.c))[0];
      const x = finish ?? waiting;
      if (x?.up) {
        const t = short(x.c.title, 40);
        list.push(
          x === finish
            ? {
                key: `finish_${x.c.id}`,
                title: x.left === 1 ? `درس واحد وتُتمّ «${t}»` : `درسان وتُتمّ «${t}»`,
                body: `التالي: ${lessonLine(x.up.n, x.up.title, x.up.durationMin)}. ${quoted(KNOWLEDGE_TEXTS[3])}`,
                at: new Date(studyAt),
                latest: new Date(studyAt + 2 * HOUR),
                to: `/study/circle/${x.c.id}`,
                label: 'حلقات العلم',
              }
            : {
                key: `resume_${x.c.id}`,
                title: pick([`«${t}» تنتظرك`, `نكمل «${t}»؟`, `عودة إلى «${t}»`], seed),
                body: `مضى ${durationAr(x.quiet * 1440)} على آخر درس، والتالي ${lessonLine(x.up.n, x.up.title, x.up.durationMin)}. ${quoted(knowledgeText(key))}`,
                at: new Date(studyAt),
                latest: new Date(studyAt + 2 * HOUR),
                to: `/study/circle/${x.c.id}`,
                label: 'حلقات العلم',
              },
        );
      }
    }

    // 3) «ثمرة اليوم» — today's latest finished lesson without a note, in the evening.
    if (i === 0) {
      const done = active
        .flatMap((c) => c.log.filter((l) => finished(l) && !l.notes?.trim() && dayKey(l.date) === key).map((l) => ({ c, l })))
        .sort((a, b) => b.l.date - a.l.date)[0];
      // Fixed moments (a re-plan must not slide it): 90 min after the lesson, else after Isha (21:00 without times).
      const evening = times ? times.isha.getTime() + 30 * MIN : atTime(day, '21:00').getTime();
      const at = done ? [done.l.date + 90 * MIN, evening].sort((a, b) => a - b).find(ahead) ?? 0 : 0;
      if (done && at && dayKey(at) === key) {
        list.push({
          key: `fruit_${done.c.id}`,
          title: 'ما ثمرة درس اليوم؟',
          body: `فائدة واحدة من «${short(done.c.title, 40)}» تكتبها الآن تبقى معك. ${quoted(KNOWLEDGE_TEXTS[2])}`,
          at: new Date(at),
          latest: new Date(at + 2 * HOUR),
          to: `/study/circle/${done.c.id}?log=${done.l.id}`,
          label: 'ثمرة الدرس',
        });
      }
    }

    // 4) recall — a note written a week or a month before this day, in its morning.
    const note = circles
      .flatMap((c) => c.log.filter((l) => studied(l) && l.notes?.trim()).map((l) => ({ c, l, ago: differenceInCalendarDays(day, l.date) })))
      .filter((x) => x.ago === 7 || x.ago === 30)
      .sort((a, b) => b.l.date - a.l.date)[0];
    const morning = times ? times.fajr.getTime() + 90 * MIN : atTime(day, '08:30').getTime();
    if (note && ahead(morning)) {
      list.push({
        key: 'recall',
        title: 'تذكّر ما تعلّمت',
        body: `قبل ${note.ago === 7 ? 'أسبوع' : 'شهر'} من «${short(note.c.title, 36)}»: ${short(note.l.notes!.trim(), 110)}`,
        at: new Date(morning),
        latest: new Date(morning + 3 * HOUR),
        to: `/study/circle/${note.c.id}?tab=notes`,
        label: 'تذكّر الفوائد',
      });
    }

    out.push(...list.slice(0, PER_DAY));
  }
  return out;
}

/**
 * Did the user act on a delivered nudge: a log that day (after), progress within a
 * day (finish/resume), the note written (fruit). Null while it can't tell yet;
 * a recall is never judged.
 */
export function circleActed(circles: readonly StudyCircle[], slot: { key: string; at: Date }, nowD: Date): boolean | null {
  const [kind, id] = slot.key.split('_');
  const c = circles.find((x) => x.id === id);
  // A lesson reminder is never eased off: it stands in for one the user set.
  if (!c || kind === 'recall' || kind === 'before') return null;
  const at = slot.at.getTime();
  const k = dayKey(at);
  const over = dayKey(nowD) > k;
  if (kind === 'after') return answered(c, k) ? true : over ? false : null;
  if (kind === 'fruit') return c.log.some((l) => dayKey(l.date) === k && finished(l) && l.notes?.trim()) ? true : over ? false : null;
  const moved = c.log.some((l) => studied(l) && l.date >= at - HOUR && l.date <= at + 24 * HOUR);
  return moved ? true : nowD.getTime() > at + 24 * HOUR ? false : null;
}
