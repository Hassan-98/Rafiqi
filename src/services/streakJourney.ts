/**
 * «سبحة الأيام» — PURE. How a streak reads everywhere in the app: each day a
 * bead, the stage it reached and the next one, the chain that just ended (so a
 * break is eased, never shamed), and the authentic words for each moment.
 *
 * Every text is Qur'an (sura: ayah) or a hadith from the two Sahihs, with its
 * collection. Copy uses `{male|female}` (services/mindful `gendered`).
 * Checked by scripts/streakJourney.test.ts.
 */
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { computeStreakFromActiveDates, dateKeyOf } from '@/services/statsService';

export interface StreakQuote {
  text: string;
  ref: string;
  ayah?: true;
}

export interface Milestone {
  at: number;
  /** The stage's name: «أسبوع كامل». */
  title: string;
  /** What reaching it means, one plain sentence. */
  meaning: string;
  quote: StreakQuote;
}

const q = (text: string, ref: string): StreakQuote => ({ text, ref });
const ay = (text: string, ref: string): StreakQuote => ({ text, ref, ayah: true });

/** The stages of a chain. The first full-screen moment is the week (FULL_FROM). */
export const MILESTONES: Milestone[] = [
  { at: 3, title: 'ثلاثة أيام', meaning: '{تجاوزتَ|تجاوزتِ} أصعب ما في الطريق: البداية.', quote: q('«أحبُّ الأعمال إلى الله أدومُها وإن قلّ»', 'متفق عليه') },
  { at: 7, title: 'أسبوع كامل', meaning: 'سبعة أيام متصلة: صار العمل جزءاً من أسبوعك.', quote: q('قالت عائشة رضي الله عنها: «كان عملُه دِيمةً»', 'متفق عليه') },
  { at: 14, title: 'أسبوعان', meaning: 'الثبات بعد الحماسة هو العلامة الحقيقية.', quote: ay('﴿وَاعْبُدْ رَبَّكَ حَتَّىٰ يَأْتِيَكَ الْيَقِينُ﴾', 'الحجر: ٩٩') },
  { at: 21, title: 'ثلاثة أسابيع', meaning: 'هكذا كان هديه ﷺ: ما بدأه من خير ثبت عليه.', quote: q('قالت عائشة رضي الله عنها: «كان رسولُ الله ﷺ إذا عمل عملاً أثبته»', 'رواه مسلم') },
  { at: 30, title: 'شهر كامل', meaning: 'شهر من المداومة، والهداية تزيد مع المجاهدة.', quote: ay('﴿وَالَّذِينَ جَاهَدُوا فِينَا لَنَهْدِيَنَّهُمْ سُبُلَنَا﴾', 'العنكبوت: ٦٩') },
  { at: 40, title: 'أربعون يوماً', meaning: 'أربعون: عدد الميقات الذي أتمّه الله لموسى عليه السلام.', quote: ay('﴿فَتَمَّ مِيقَاتُ رَبِّهِ أَرْبَعِينَ لَيْلَةً﴾', 'الأعراف: ١٤٢') },
  { at: 60, title: 'شهران', meaning: 'الاستقامة وعدٌ بالطمأنينة.', quote: ay('﴿إِنَّ الَّذِينَ قَالُوا رَبُّنَا اللَّهُ ثُمَّ اسْتَقَامُوا تَتَنَزَّلُ عَلَيْهِمُ الْمَلَائِكَةُ أَلَّا تَخَافُوا وَلَا تَحْزَنُوا﴾', 'فصلت: ٣٠') },
  { at: 100, title: 'مئة يوم', meaning: 'مئة يوم متصلة: هذه هي الاستقامة التي أوصى بها النبي ﷺ.', quote: q('«قُلْ: آمنتُ بالله، ثمّ استقِمْ»', 'رواه مسلم') },
  { at: 150, title: 'مئة وخمسون يوماً', meaning: 'طريق طويل {قطعتَه|قطعتِه} يوماً بيوم.', quote: ay('﴿فَاسْتَقِمْ كَمَا أُمِرْتَ﴾', 'هود: ١١٢') },
  { at: 200, title: 'مئتا يوم', meaning: 'حياة طيبة يبنيها العمل الصالح الدائم.', quote: ay('﴿مَنْ عَمِلَ صَالِحًا مِّن ذَكَرٍ أَوْ أُنثَىٰ وَهُوَ مُؤْمِنٌ فَلَنُحْيِيَنَّهُ حَيَاةً طَيِّبَةً﴾', 'النحل: ٩٧') },
  { at: 365, title: 'سنة كاملة', meaning: 'عام كامل من المداومة، والله لا يضيع شيئاً منه.', quote: ay('﴿إِنَّا لَا نُضِيعُ أَجْرَ مَنْ أَحْسَنَ عَمَلًا﴾', 'الكهف: ٣٠') },
];

/** From this stage a milestone earns the full-screen moment; earlier ones a toast. */
export const FULL_FROM = 7;

export const milestoneAt = (n: number): Milestone | undefined => MILESTONES.find((m) => m.at === n);

export interface Journey {
  current: number;
  /** The last stage reached (null before the first). */
  reached: Milestone | null;
  /** The next stage (null past the last one). */
  next: Milestone | null;
  /** Beads strung since the last stage, of the beads to the next one. */
  done: number;
  total: number;
}

export function journeyOf(current: number): Journey {
  const n = Math.max(0, Math.floor(current));
  const reached = [...MILESTONES].reverse().find((m) => m.at <= n) ?? null;
  const next = MILESTONES.find((m) => m.at > n) ?? null;
  const from = reached?.at ?? 0;
  if (!next) return { current: n, reached, next, done: 1, total: 1 };
  return { current: n, reached, next, done: n - from, total: next.at - from };
}

export interface ChainBreak {
  /** The chain that ended. */
  lost: number;
  /** Its last day. */
  endedOn: string;
  /** Whole days since that last day (2 = it ended the day before yesterday). */
  daysSince: number;
}

/**
 * The chain that ended most recently, when it was worth easing (≥ `min`) and
 * ended within `withinDays`, while the run since is still shorter than it.
 * `bridged` days keep a chain alive without adding to it (rescue / freezes).
 */
export function lastBreak(
  activeKeys: readonly string[],
  now: Date = new Date(),
  bridged?: ReadonlySet<string>,
  min = 3,
  withinDays = 7,
): ChainBreak | null {
  const today = dateKeyOf(now);
  const keys = [...new Set(activeKeys)].filter((k) => k <= today).sort();
  if (!keys.length) return null;
  const current = computeStreakFromActiveDates(keys, now, bridged).current;
  // The run in progress covers the newest `current` active keys; the chain before it ends at the next one back.
  const before = keys.slice(0, Math.max(0, keys.length - current));
  const endedOn = before[before.length - 1];
  if (!endedOn) return null;
  const lost = computeStreakFromActiveDates(before, parseISO(endedOn), bridged).current;
  const daysSince = differenceInCalendarDays(now, parseISO(endedOn));
  if (lost < min || daysSince < 2 || daysSince > withinDays || current >= lost) return null;
  return { lost, endedOn, daysSince };
}

/** Words for a break: never blame, keep what was done, look to the next step. Rotated by day. */
export const EASE: { line: string; quote: StreakQuote }[] = [
  {
    line: 'انقطاع يوم لا يمحو ما مضى: كل يوم {عبدتَ|عبدتِ} الله فيه محفوظ عنده.',
    quote: ay('﴿إِنَّ اللَّهَ لَا يُضِيعُ أَجْرَ الْمُحْسِنِينَ﴾', 'التوبة: ١٢٠'),
  },
  {
    line: 'إن حبسك مرضٌ أو سفر، فقد كُتب لك ما {كنتَ تعمله|كنتِ تعملينه}.',
    quote: q('«إذا مرض العبدُ أو سافر، كُتب له مثلُ ما كان يعملُ مقيماً صحيحاً»', 'رواه البخاري'),
  },
  {
    line: 'العبرة بما {تختم|تختمين} به، لا بما فاتك. {ابدأ|ابدئي} اليوم بخطوة يسيرة.',
    quote: q('«إنما الأعمالُ بالخواتيم»', 'رواه البخاري'),
  },
  {
    line: 'نيّتك أن {تعود|تعودي} مكتوبةٌ لك من الآن، قبل أن {تبدأ|تبدئي}.',
    quote: q('«مَن همّ بحسنةٍ فلم يعملها كتبها الله له عنده حسنةً كاملة»', 'متفق عليه'),
  },
  {
    line: 'لا يُطلب منك الكمال، بل القرب منه والثبات بعد كل عثرة.',
    quote: q('«سدِّدوا وقارِبوا وأبشِروا»', 'رواه البخاري'),
  },
  {
    line: 'باب الرحمة لا يُغلق، والحسنة بعد التقصير تمحو أثره.',
    quote: ay('﴿إِنَّ الْحَسَنَاتِ يُذْهِبْنَ السَّيِّئَاتِ﴾', 'هود: ١١٤'),
  },
];

export const easeFor = (dayKey: string): (typeof EASE)[number] => {
  let h = 0;
  for (const ch of dayKey) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return EASE[h % EASE.length];
};

/** «ابدأ بخطوة يسيرة»: each completes a section, so the day counts again. */
export const FIRST_STEPS: { label: string; hint: string; to: string }[] = [
  { label: 'أذكار الصباح أو المساء', hint: 'دقائق قليلة', to: '/adhkar' },
  { label: 'صلواتك الخمس في وقتها', hint: '{سجّلها كما تصلّيها|سجّليها كما تصلّينها}', to: '/module/prayers' },
  { label: 'ركعتان من الليل', hint: 'ولو قبل النوم', to: '/targets?tab=qiyam' },
];

/** The unit under a big streak number, agreeing with it: ١ يوم متصل، ٢ يومان متصلان، ٣–١٠ أيام متصلة، ١١+ يوماً متصلاً. */
export function streakUnit(n: number, night = false): string {
  const m = n % 100;
  if (night) return n === 1 ? 'ليلة متصلة' : n === 2 ? 'ليلتان متصلتان' : m >= 3 && m <= 10 ? 'ليالٍ متصلة' : 'ليلةً متصلة';
  return n === 1 ? 'يوم متصل' : n === 2 ? 'يومان متصلان' : m >= 3 && m <= 10 ? 'أيام متصلة' : 'يوماً متصلاً';
}
