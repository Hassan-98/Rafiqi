/**
 * «محاسبة الجمعة» — the fixed Arabic content: the muhasaba questions, the
 * Friday sunan and the focus suggestions. Every quoted text carries its source
 * (Qur'an by surah:ayah, hadith by its collectors; no AI-written content).
 */
import type { SlipCause } from '@/services/fridayIntentions';

export const MUHASABA_VERSE = {
  text: 'يَا أَيُّهَا الَّذِينَ آمَنُوا اتَّقُوا اللَّهَ وَلْتَنظُرْ نَفْسٌ مَّا قَدَّمَتْ لِغَدٍ',
  source: 'الحشر: ١٨',
};

export interface MuhasabaQuestion {
  id: string;
  text: string;
  /** scale = 1–5 (5 = best); yesno = 1 / 0. */
  kind: 'scale' | 'yesno';
  source?: string;
}

/** Asked every week unless the user picks their own set. */
export const CORE_QUESTIONS = ['tongue', 'gaze', 'birr', 'khushu', 'time'];

export const QUESTION_BANK: MuhasabaQuestion[] = [
  {
    id: 'tongue',
    text: 'هل حفظت لسانك من الغيبة والنميمة والكذب؟',
    kind: 'scale',
    source: '«من كان يؤمن بالله واليوم الآخر فليقل خيراً أو ليصمت» — متفق عليه',
  },
  {
    id: 'gaze',
    text: 'هل غضضت بصرك عمّا حرّم الله؟',
    kind: 'scale',
    source: '﴿قُل لِّلْمُؤْمِنِينَ يَغُضُّوا مِنْ أَبْصَارِهِمْ﴾ — النور: ٣٠',
  },
  {
    id: 'birr',
    text: 'هل بررت والديك بكلمة أو زيارة أو اتصال؟',
    kind: 'yesno',
    source: '﴿وَبِالْوَالِدَيْنِ إِحْسَانًا﴾ — الإسراء: ٢٣',
  },
  {
    id: 'khushu',
    text: 'كيف كان خشوعك وحضور قلبك في الصلاة؟',
    kind: 'scale',
    source: '﴿قَدْ أَفْلَحَ الْمُؤْمِنُونَ ۝ الَّذِينَ هُمْ فِي صَلَاتِهِمْ خَاشِعُونَ﴾ — المؤمنون: ١–٢',
  },
  {
    id: 'time',
    text: 'هل حفظت وقتك من اللهو وما لا ينفع؟',
    kind: 'scale',
    source: '«نعمتان مغبون فيهما كثير من الناس: الصحة والفراغ» — رواه البخاري',
  },
  {
    id: 'heart',
    text: 'هل سلم قلبك من الحسد والبغضاء؟',
    kind: 'scale',
    source: '«لا تباغضوا، ولا تحاسدوا، ولا تدابروا، وكونوا عباد الله إخواناً» — متفق عليه',
  },
  {
    id: 'rahim',
    text: 'هل وصلت رحمك هذا الأسبوع؟',
    kind: 'yesno',
    source: '«من أحبّ أن يُبسط له في رزقه، ويُنسأ له في أثره، فليصل رحمه» — متفق عليه',
  },
  {
    id: 'family',
    text: 'هل أحسنت إلى أهلك ومن في بيتك؟',
    kind: 'scale',
    source: '«خيركم خيركم لأهله، وأنا خيركم لأهلي» — رواه الترمذي وصححه الألباني',
  },
  {
    id: 'amanah',
    text: 'هل أدّيت الأمانات وحقوق الناس؟',
    kind: 'scale',
    source: '﴿إِنَّ اللَّهَ يَأْمُرُكُمْ أَن تُؤَدُّوا الْأَمَانَاتِ إِلَىٰ أَهْلِهَا﴾ — النساء: ٥٨',
  },
  {
    id: 'niyyah',
    text: 'هل استحضرت النية لله في أعمالك؟',
    kind: 'scale',
    source: '«إنما الأعمال بالنيات، وإنما لكل امرئ ما نوى» — متفق عليه',
  },
  {
    id: 'tawbah',
    text: 'هل بادرت بالتوبة والاستغفار كلما زللت؟',
    kind: 'yesno',
    source: '«والله إني لأستغفر الله وأتوب إليه في اليوم أكثر من سبعين مرة» — رواه البخاري',
  },
  {
    id: 'tadabbur',
    text: 'هل تدبّرت شيئاً مما قرأت أو سمعت من القرآن؟',
    kind: 'yesno',
    source: '﴿أَفَلَا يَتَدَبَّرُونَ الْقُرْآنَ﴾ — النساء: ٨٢',
  },
  {
    id: 'halal',
    text: 'هل تحرّيت الحلال في كسبك ومطعمك؟',
    kind: 'yesno',
    source: '«إن الله طيب لا يقبل إلا طيباً» — رواه مسلم',
  },
];

export interface FridaySunnah {
  id: string;
  title: string;
  text: string;
  source: string;
  /** Tied to attending الجمعة — shown to men only. */
  menOnly?: boolean;
  to?: string;
}

export const FRIDAY_SUNAN: FridaySunnah[] = [
  {
    id: 'kahf',
    title: 'سورة الكهف',
    text: '«من قرأ سورة الكهف في يوم الجمعة أضاء له من النور ما بين الجمعتين»',
    source: 'رواه الحاكم والبيهقي، وصححه الألباني في صحيح الجامع (٦٤٧٠)',
    to: '/quran/read/18',
  },
  {
    id: 'salawat',
    title: 'الإكثار من الصلاة على النبي ﷺ',
    text: '«إن من أفضل أيامكم يوم الجمعة… فأكثروا عليّ من الصلاة فيه، فإن صلاتكم معروضة عليّ»',
    source: 'رواه أبو داود (١٠٤٧) والنسائي وابن ماجه، وصححه الألباني',
    to: '/tasbih',
  },
  {
    id: 'ghusl',
    title: 'الغسل والطيب',
    text: '«الغسل يوم الجمعة واجب على كل محتلم، وأن يستنّ، وأن يمسّ طيباً إن وجد»',
    source: 'متفق عليه',
    menOnly: true,
  },
  {
    id: 'early',
    title: 'التبكير إلى الجمعة',
    text: '«من اغتسل يوم الجمعة غسل الجنابة ثم راح فكأنما قرّب بدنة…»',
    source: 'متفق عليه',
    menOnly: true,
  },
  {
    id: 'hour',
    title: 'ساعة الإجابة',
    text: '«فيه ساعة لا يوافقها عبد مسلم وهو قائم يصلي يسأل الله شيئاً إلا أعطاه إياه» — «فالتمسوها آخر ساعة بعد العصر»',
    source: 'الأول متفق عليه، والثاني رواه أبو داود (١٠٤٨) والنسائي وصححه الألباني',
    to: '/duaa-library',
  },
];

// ── the guided review (2026-12-14) ─────────────────────────────────────────
export interface SourcedText {
  text: string;
  source: string;
  /** Qur'an (shown in the Mushaf face, without quote marks). */
  quran?: boolean;
}

/** Athar on محاسبة النفس — sayings of the Companions and the Tabi'in, labelled as such, never as hadith. */
export const MUHASABA_ATHAR: SourcedText[] = [
  {
    text: '«حاسِبوا أنفسَكم قبل أن تُحاسَبوا، وتزيَّنوا للعَرض الأكبر، وإنما يخِفُّ الحسابُ يومَ القيامة على مَن حاسب نفسَه في الدنيا»',
    source: 'أثرٌ عن عمر بن الخطاب رضي الله عنه، ذكره الترمذي في سننه عقب الحديث (٢٤٥٩)',
  },
  {
    text: '«لا يكون العبدُ تقيّاً حتى يحاسبَ نفسَه كما يحاسبُ شريكَه، من أين مطعمُه وملبسُه»',
    source: 'أثرٌ عن ميمون بن مِهران رحمه الله، ذكره الترمذي في سننه عقب الحديث (٢٤٥٩)',
  },
];

/** One text per step of the review. */
export const STEP_TEXT = {
  keep: { text: '«أحبُّ الأعمال إلى الله أدومُها وإن قلّ»', source: 'متفق عليه' },
  thanks: { text: 'لَئِن شَكَرْتُمْ لَأَزِيدَنَّكُمْ', source: 'إبراهيم: ٧', quran: true },
  slip: { text: '«إنّ الدينَ يُسرٌ، ولن يُشادَّ الدينَ أحدٌ إلا غلبه، فسدِّدوا وقارِبوا وأبشِروا»', source: 'رواه البخاري' },
} satisfies Record<string, SourcedText>;

/** «ما الذي أبعدك؟» — one cause, and what helps with it. */
export const SLIP_CAUSES: { id: SlipCause; label: string; tip: string }[] = [
  { id: 'busy', label: 'انشغال وعمل', tip: 'اربطه بعملٍ ثابت في يومك، بعد صلاةٍ بعينها، فلا يحتاج وقتاً جديداً.' },
  { id: 'sleep', label: 'سهر ونوم متأخر', tip: 'النوم المبكر مفتاح الفجر والضحى، وكان ﷺ في العشاء «يكره النوم قبلها والحديث بعدها» (متفق عليه).' },
  { id: 'forgot', label: 'نسيان', tip: 'سيظهر عزمك في الرئيسية كل يوم، ويذكّرك به رفيقك اليومي إن تأخّر.' },
  { id: 'lazy', label: 'فتور', tip: 'خفّف ولا تنقطع: سنقترح لك خطوة أصغر هذا الأسبوع، فالقليل الدائم خير من الكثير المنقطع.' },
  { id: 'travel', label: 'سفر أو مرض', tip: '«إذا مرض العبدُ أو سافر كُتب له مثلُ ما كان يعمل مقيماً صحيحاً» (رواه البخاري).' },
  { id: 'plan', label: 'لم أخطّط له', tip: 'اختر له وقتاً محدداً الآن، واجعله من عزائم الأسبوع القادم.' },
];
