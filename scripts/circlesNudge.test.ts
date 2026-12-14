/**
 * Executable check for «حلقات العلم» beyond their tab (src/services/circlesNudge.ts):
 * the rhythm, the Home focus, «يحتاج انتباهك» and the companion's circle nudges.
 *
 * Run: npx esbuild scripts/circlesNudge.test.ts --bundle --format=esm --platform=node
 *        --alias:@=./src "--define:import.meta.env={}" --outfile=.tmp-test/circlesNudge.test.mjs
 *      node .tmp-test/circlesNudge.test.mjs
 */
import assert from 'node:assert/strict';
import {
  circleActed, circleAttention, circleHomeFocus, circleNudges, circleRhythm, quietDays, sessionsOn,
} from '@/services/circlesNudge';
import { atTime, companionHorizon, dayKey, parseKey, planStudyReminders, shiftKey, type LessonLog, type StudyCircle } from '@/store/studyModel';

let checks = 0;
const ok = (cond: unknown, msg: string) => {
  assert.ok(cond, msg);
  checks++;
};

// Wednesday 2026-12-16, 18:00 local.
const today = '2026-12-16';
const now = atTime(parseKey(today), '18:00').getTime();
const at = (key: string, hm = '21:00') => atTime(parseKey(key), hm).getTime();
let seq = 0;
const log = (key: string, extra: Partial<LessonLog> = {}): LessonLog => ({ id: `l${++seq}`, date: at(key), status: 'watched', ...extra });
const circle = (over: Partial<StudyCircle>): StudyCircle => ({
  id: `c${++seq}`,
  title: 'شرح الأربعين',
  platform: 'youtube',
  subject: 'hadith',
  format: 'series',
  slots: [],
  sessions: [],
  reminderOffsets: [15],
  remindersEnabled: true,
  log: [],
  status: 'active',
  createdAt: at('2026-10-01', '10:00'),
  ...over,
});
const noTimes = () => null;

// ── rhythm: last 7 days, weeks in a row (Saturday weeks), partials count minutes not lessons ──
{
  const c = circle({
    log: [log(today, { durationMin: 30 }), log(shiftKey(today, -2), { durationMin: 20, partial: true }), log('2026-12-08'), log('2026-12-01', { backfill: true })],
  });
  const r = circleRhythm([c], now);
  ok(r.week.length === 7 && r.week[6].key === today && r.week[6].on, 'rhythm: today is the last cell');
  ok(r.days === 2 && r.minutes === 50 && r.lessons === 1, `rhythm: 2 days, 50 min, 1 lesson (got ${r.days}/${r.minutes}/${r.lessons})`);
  // Weeks start Saturday: 12-13 (this), 12-06 (12-08 studied); 11-29 only a backfill → 2 weeks.
  ok(r.weeks === 2, `rhythm: two weeks in a row (got ${r.weeks})`);
}

// ── quietDays: twice the median gap, clamped 3–10 ──
{
  const every2 = circle({ log: ['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-07'].map((k) => log(k)) });
  ok(quietDays(every2) === 4, 'quietDays: every 2 days → 4');
  ok(quietDays(circle({ log: [log('2026-12-01')] })) === 4, 'quietDays: too little history → 4');
  const weekly = circle({ log: ['2026-11-01', '2026-11-08', '2026-11-15'].map((k) => log(k)) });
  ok(quietDays(weekly) === 10, 'quietDays: weekly → capped at 10');
}

// ── Home focus ──
{
  const series = circle({ totalLessons: 10, log: Array.from({ length: 8 }, (_, i) => log(shiftKey(today, -3 - i), { n: i + 1 })) });
  const f = circleHomeFocus([series], now);
  ok(f?.kind === 'finish' && f.left === 2 && f.n === 9, 'home: two lessons left → finish, next is 9');

  const long = circle({ totalLessons: 40, log: [log(shiftKey(today, -9), { n: 1 })] });
  const g = circleHomeFocus([long], now);
  ok(g?.kind === 'continue' && g.quiet === 9 && g.n === 2, 'home: a series nine days quiet → continue with quiet=9');

  const studiedToday = circle({ totalLessons: 40, log: [log(today, { n: 1 })] });
  ok(circleHomeFocus([studiedToday], now) === null, 'home: studied today and nothing scheduled → no card');

  const wd = parseKey(today).getDay();
  const tonight = circle({ format: 'live', slots: [{ weekday: wd, time: '21:00' }] });
  const h = circleHomeFocus([tonight, studiedToday], now);
  ok(h?.kind === 'session' && h.at === at(today, '21:00'), 'home: a session later today shows even after studying');
  ok(circleHomeFocus([circle({ status: 'paused', totalLessons: 5 })], now) === null, 'home: paused circles never show');
}

// ── attention: live / within the hour, then «هل حضرت؟» ──
{
  const wd = parseKey(today).getDay();
  const c = circle({ format: 'live', slots: [{ weekday: wd, time: '18:30', durationMin: 60 }] });
  const soon = circleAttention([c], now);
  ok(soon.length === 1 && soon[0].level === 'closing' && soon[0].icon === 'study', 'attention: 30 min before → closing');
  ok(circleAttention([c], at(today, '17:00')).length === 0, 'attention: 90 min before → nothing yet');
  const after = circleAttention([c], at(today, '20:00'));
  ok(after.length === 1 && after[0].level === 'suggest' && after[0].title.startsWith('هل حضرت'), 'attention: after it ends → «هل حضرت؟»');
  const logged = { ...c, log: [log(today, { status: 'attended', date: at(today, '19:31') })] };
  ok(circleAttention([logged], at(today, '20:00')).length === 0, 'attention: attendance logged → nothing');
  ok(sessionsOn(c, shiftKey(today, 1)).length === 0, 'sessionsOn: another weekday → none');
}

// ── companion nudges ──
{
  const wd = parseKey(today).getDay();
  const live = circle({ format: 'live', slots: [{ weekday: wd, time: '20:00', durationMin: 60 }] });
  const n = circleNudges([live], new Date(now), noTimes);
  const after = n.filter((x) => x.key === `after_${live.id}`);
  ok(after.length === 1 && after[0].at.getTime() === at(today, '21:10'), '«هل حضرت؟» ten minutes after today’s session (weekly: once in the window)');
  ok(!circleNudges([{ ...live, remindersEnabled: false }], new Date(now), noTimes).length, 'the circle’s own reminder switch silences «هل حضرت؟»');

  // A series studied every two days at ~22:00, quiet for 5 days → «resume» at the usual minute.
  const keys = ['2026-11-25', '2026-11-27', '2026-11-29', '2026-12-01', '2026-12-03', '2026-12-05', shiftKey(today, -5)];
  const quiet = circle({ totalLessons: 30, log: keys.map((k, i) => log(k, { n: i + 1, date: at(k, '22:00') })) });
  const r = circleNudges([quiet], new Date(now), noTimes);
  const resume = r.find((x) => x.key === `resume_${quiet.id}`);
  ok(resume && dayKey(resume.at) === today && resume.at.getHours() === 22, `resume: today at the learned 22:00 (got ${resume?.at.toString()})`);
  ok(resume!.body.includes('٥ أيام') && resume!.body.includes('الدرس ٨'), `resume body names the gap and the next lesson (${resume?.body})`);

  // Two lessons left, last progress 3 days ago → «finish» wins over «resume».
  const near = circle({ totalLessons: 5, log: [1, 2, 3].map((k) => log(shiftKey(today, -3 - k), { n: k })) });
  const f = circleNudges([near, quiet], new Date(now), noTimes).filter((x) => dayKey(x.at) === today);
  ok(f.some((x) => x.key === `finish_${near.id}` && x.title.startsWith('درسان')), 'finish: «درسان وتُتمّ»');
  ok(!f.some((x) => x.key.startsWith('resume_')), 'one series nudge a day: finish takes the slot');

  // «ثمرة اليوم»: a lesson finished at 16:00 without a note → after 17:30 (90 min).
  const fruitC = circle({ totalLessons: 30, log: [log(today, { n: 1, date: at(today, '16:00') })] });
  const fr = circleNudges([fruitC], new Date(now), noTimes).find((x) => x.key === `fruit_${fruitC.id}`);
  ok(fr && fr.at.getTime() > now && fr.to.includes('?log='), 'fruit: tonight, deep-links to that lesson');
  const noted = { ...fruitC, log: [{ ...fruitC.log[0], notes: 'النية شرط القبول' }] };
  ok(!circleNudges([noted], new Date(now), noTimes).some((x) => x.key.startsWith('fruit_')), 'fruit: a note already written → none');

  // Recall: a note from exactly 7 days before tomorrow → tomorrow morning 08:30.
  const rc = circle({ totalLessons: 30, log: [log(shiftKey(today, -6), { n: 1, notes: 'إنما الأعمال بالنيات' })] });
  const rec = circleNudges([rc], new Date(now), noTimes).find((x) => x.key === 'recall');
  ok(rec && dayKey(rec.at) === shiftKey(today, 1) && rec.at.getHours() === 8 && rec.body.includes('قبل أسبوع'), 'recall: a week later, in the morning');

  // Paused / done circles never nudge; nor a series past 30 quiet days.
  ok(!circleNudges([{ ...quiet, status: 'paused' }], new Date(now), noTimes).length, 'paused → silent');
  const stale = circle({ totalLessons: 30, log: [log(shiftKey(today, -40), { n: 1 })] });
  ok(!circleNudges([stale], new Date(now), noTimes).some((x) => x.key.startsWith('resume_')), 'quiet > 30 days → no more nudges');

  // acted
  const slot = { key: `resume_${quiet.id}`, at: resume!.at };
  ok(circleActed([quiet], slot, new Date(now)) === null, 'acted: not yet');
  const moved = { ...quiet, log: [log(today, { n: 8, date: resume!.at.getTime() + 3_600_000 }), ...quiet.log] };
  ok(circleActed([moved], slot, new Date(resume!.at.getTime() + 7_200_000)) === true, 'acted: progress within a day');
  ok(circleActed([quiet], slot, new Date(resume!.at.getTime() + 25 * 3_600_000)) === false, 'acted: a day passed without progress');
  ok(circleActed([rc], { key: 'recall', at: new Date(now) }, new Date(now)) === null, 'acted: a recall is never judged');
}

// ── «قبل الدرس»: lead by platform, never later than the circle's own, replaces its earliest ──
{
  const wd = parseKey(today).getDay();
  const DAY = 86_400_000;
  const live = (over: Partial<StudyCircle>) => circle({ format: 'live', slots: [{ weekday: wd, time: '20:00' }], ...over });
  const before = (c: StudyCircle, t = now) => circleNudges([c], new Date(t), noTimes).filter((x) => x.key.startsWith('before_'));

  const online = live({ platform: 'zoom', link: 'https://zoom.us/j/1', reminderOffsets: [15] });
  const [b] = before(online);
  ok(b && b.key === `before_${online.id}_s0` && b.at.getTime() === at(today, '19:40'), `online: 20 min before (got ${b?.at.toString()})`);
  ok(b.weight === 'appointment' && b.quietOk && b.latest!.getTime() === at(today, '20:00'), 'placed first, past quiet hours, never after the start');
  ok(b.to === `/study/circle/${online.id}?join=1` && b.title.includes('الساعة ٨:٠٠ م'), `one tap opens the link; the time in the title (${b.title})`);
  ok(before(live({ platform: 'inperson' }))[0]?.at.getTime() === at(today, '19:00'), 'in person: an hour before (to get there)');
  ok(before(live({ reminderOffsets: [45, 10] }))[0]?.at.getTime() === at(today, '19:15'), 'never later than the circle’s own earliest reminder');
  ok(before(online, at(today, '19:50'))[0]?.at.getTime() === at(today, '19:52'), 'added / opened ten minutes before → now');
  ok(!before(online, at(today, '19:58')).length, 'about to start → none');

  // Which lesson, a line to get ready, the last lesson's fruit.
  const counted = live({
    platform: 'inperson',
    totalLessons: 20,
    log: [4, 3, 2, 1].map((n) => log(shiftKey(today, -7 * (5 - n)), { n, status: 'attended', ...(n === 4 ? { notes: 'الإخلاص قبل العمل' } : {}) })),
  });
  const cb = before(counted)[0];
  ok(cb.body.includes('حضورياً، الدرس ٥ من ٢٠') && cb.body.includes('اخرج مبكراً') && cb.body.includes('الإخلاص قبل العمل'), `content: lesson n of N, get ready, last fruit (${cb.body})`);
  const one = circle({ format: 'live', sessions: [{ id: 'q1', at: at(shiftKey(today, 1), '10:00'), title: 'باب الطهارة' }] });
  const ob = before(one)[0];
  ok(ob?.key === `before_${one.id}_xq1` && ob.body.includes('«باب الطهارة»') && dayKey(ob.at) === shiftKey(today, 1), 'a one-off: its own title, keyed by session (dateless)');

  // Pointless → skipped.
  ok(!before({ ...online, log: [log(today, { status: 'attended', date: at(today, '17:00') })] }).length, 'already marked attended → none');
  ok(!before({ ...online, status: 'paused' }).length && !before({ ...online, status: 'done' }).length, 'paused / finished → none');
  ok(!before({ ...online, remindersEnabled: false }).length, 'its reminders off → none (the user said no)');
  ok(!before(circle({ slots: [{ weekday: wd, time: '20:00' }] })).length, 'a recorded series’ watch time is no lesson → none');
  ok(circleActed([online], { key: b.key, at: b.at }, new Date(now + 2 * DAY)) === null, 'acted: never judged (never eased off)');

  // Dedupe with the circle's own reminders: the earliest waits past the horizon, the rest stay.
  const both = live({ reminderOffsets: [10, 0] });
  const own = (smart: boolean) => planStudyReminders([both], [], now, smart);
  const early = (smart: boolean) => own(smart).find((p) => p.id === `myzikr_study_${both.id}_0_10`)!;
  ok(early(false).at === at(today, '19:50') && !early(false).handed, 'companion off: the own 10-min reminder fires today');
  ok(early(true).at === at(shiftKey(today, 7), '19:50') && early(true).handed, 'companion on: it waits for the first lesson past the horizon');
  ok(own(true).find((p) => p.id === `myzikr_study_${both.id}_0_0`)!.at === at(today, '20:00'), '«عند البدء» stays the user’s');
  // Every lesson of the week: exactly one of the two reminds it (the companion's ends where the own one begins).
  const H = companionHorizon(now);
  for (let d = 0; d < 7; d++) {
    const key = shiftKey(today, d);
    const c = circle({ format: 'live', platform: 'inperson', slots: [{ weekday: parseKey(key).getDay(), time: '00:30' }], reminderOffsets: [10] });
    const start = at(key, '00:30') > now ? at(key, '00:30') : at(shiftKey(key, 7), '00:30');
    const smart = before(c).length;
    const firstOwn = planStudyReminders([c], [], now, true)[0].at + 10 * 60_000;
    ok(smart + (firstOwn === start ? 1 : 0) === 1 && (start < H) === (smart === 1), `${key} 00:30: reminded once (smart ${smart}, own from ${new Date(firstOwn).toString().slice(0, 21)})`);
  }
}

console.log(`circlesNudge: ${checks} checks passed`);
