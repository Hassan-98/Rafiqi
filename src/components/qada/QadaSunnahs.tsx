import { subDays } from 'date-fns';
import { Card } from '@/components/ui/Card';
import { SectionTitle } from '@/components/ui/Ornament';
import { SunnahChip } from '@/components/modules/PrayerDaySheet';
import { useQadaStore } from '@/store/qadaStore';
import { useSettingsStore } from '@/store/settingsStore';
import { RAWATIB, duhaRakaatOf, rawatibOn, sunnahDayOver, usePrayerLogStore, type DuhaEntry, type PrayerDayLog } from '@/store/prayerLogStore';
import { makeUpNight, makeUpSunnah, toastMadeUp } from '@/services/qadaActions';
import { qiyamNightKey, useQiyamStore, type QiyamNight } from '@/store/qiyamStore';
import { hapticsService } from '@/services/HapticsService';
import { PRAYER_AR, SUNNAH_QADA_SHARE, dateOf, dayLabelAr, keyOf, sunnahQadaId, type SunnahQada, type SunnahSlot } from '@/services/qadaPlan';
import { toArabicDigits } from '@/utils/arabicFormat';
import type { PrayerName } from '@/types';
import { FiqhNote, Quote } from './qadaUi';

type Kept = `${PrayerName}:${'sunnahBefore' | 'sunnahAfter'}` | 'duha' | 'witr';

/** «سنة الفجر»، «قبلية الظهر»، «بعدية الجمعة»، «أذكار العصر»، «الوتر»… */
export function slotLabel(slot: SunnahSlot, forDay: string, male: boolean): string {
  if (slot === 'duha') return 'الضحى';
  if (slot === 'qiyam') return 'قيام الليل';
  if (slot === 'witr') return 'الوتر';
  const [p, type] = slot.split(':') as [PrayerName, string];
  if (type === 'adhkar') return `أذكار ${PRAYER_AR[p]}`;
  return (
    rawatibOn(forDay, male).find((r) => r.prayer === p && r.type === type)?.label ??
    RAWATIB.find((r) => r.prayer === p && r.type === type)?.label ??
    'سنة'
  );
}

interface Sources {
  log: Record<string, PrayerDayLog>;
  duha: Record<string, DuhaEntry>;
  nights: Record<string, QiyamNight>;
  excused: Record<string, true>;
}

function kept(slot: Kept, d: string, s: Sources): boolean {
  if (slot === 'duha') return duhaRakaatOf(s.duha[d]) > 0;
  if (slot === 'witr') return !!s.nights[d]?.witr;
  const [p, type] = slot.split(':') as [PrayerName, 'sunnahBefore' | 'sunnahAfter'];
  return !!s.log[d]?.[p]?.[type];
}

/**
 * The sunnahs the user keeps — logged on 3 or more of the last 14 days — that a
 * day of the last week is missing (or that were made up since). Excused days
 * and what is not over yet (the isha sunnah before 4am, tonight's witr) stay out.
 */
export function missedSunnahs(s: Sources, sunnahs: readonly SunnahQada[], male: boolean, now = new Date()) {
  const days = Array.from({ length: 14 }, (_, i) => keyOf(subDays(now, i + 1)));
  const slots: Kept[] = [...RAWATIB.map((r) => `${r.prayer}:${r.type}` as Kept), 'duha', 'witr'];
  const habit = slots.filter((slot) => days.filter((d) => kept(slot, d, s)).length >= 3);
  const night = qiyamNightKey(now);
  return days
    .slice(0, 7)
    .filter((d) => !s.excused[d])
    .map((d) => ({
      day: d,
      slots: habit
        .filter((slot) => {
          if (slot === 'witr') return d < night;
          if (slot === 'duha') return sunnahDayOver(d, null, now);
          const [p, type] = slot.split(':') as [PrayerName, string];
          return sunnahDayOver(d, p, now) && rawatibOn(d, male).some((r) => r.prayer === p && r.type === type);
        })
        .map((slot) => ({ slot, madeUp: sunnahs.some((r) => r.id === sunnahQadaId(slot, d)) }))
        .filter((x) => x.madeUp || !kept(x.slot, d, s)),
    }))
    .filter((x) => x.slots.length);
}

/** Make a missed sunnah up now (always قضاء here), or take a make-up back. */
function setMadeUp(slot: Kept, d: string, on: boolean) {
  void hapticsService.selection();
  if (slot !== 'witr') return makeUpSunnah(slot, d, on);
  const q = useQiyamStore.getState();
  const n = q.nights[d];
  if (on) {
    makeUpNight(d, { rakaat: n?.rakaat ?? 0, witr: true, minutes: n?.minutes });
    return toastMadeUp();
  }
  if (n && !n.rakaat) return q.removeNight(d); // only the witr was made up: no night left
  q.logNight({ nightKey: d, rakaat: n?.rakaat ?? 0, witr: false, minutes: n?.minutes });
}

/**
 * «السنن والنوافل» in «قضاء ما فات»: the sunnahs the user keeps that a day of
 * the last week missed, to make up now (as قضاء, at half their points), and
 * how the Sunnah made them up.
 */
export function QadaSunnahs() {
  const male = useSettingsStore((s) => s.gender) === 'male';
  const log = usePrayerLogStore((s) => s.log);
  const duha = usePrayerLogStore((s) => s.duha);
  const excused = usePrayerLogStore((s) => s.excused);
  const nights = useQiyamStore((s) => s.nights);
  const sunnahs = useQadaStore((s) => s.sunnahs);
  const missed = missedSunnahs({ log, duha, nights, excused }, sunnahs, male);
  const share = toArabicDigits(Math.round(SUNNAH_QADA_SHARE * 100));

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2.5">
        <SectionTitle title="فاتتك هذا الأسبوع" subtitle="للقضاء: ما فاتك من سننك التي تحافظ عليها. اضغط ما قضيته فيُسجَّل قضاءً" />
        {missed.length ? (
          <Card className="p-1.5 divide-y divide-black/[0.05] dark:divide-white/[0.06]">
            {missed.map(({ day, slots }) => (
              <div key={day} className="flex flex-col gap-2 px-3 py-3">
                <p className="text-sm font-semibold text-text-primary dark:text-text-on-dark font-counter tabular-nums">{dayLabelAr(dateOf(day))}</p>
                <div className="flex flex-wrap gap-1.5">
                  {slots.map(({ slot, madeUp }) => (
                    <SunnahChip
                      key={slot}
                      label={slotLabel(slot, day, male)}
                      done={madeUp}
                      qada={madeUp}
                      onClick={() => setMadeUp(slot as Kept, day, !madeUp)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </Card>
        ) : (
          <Card variant="inset" className="p-5 text-center">
            <p className="text-sm text-text-secondary dark:text-text-on-dark/80 text-pretty">
              لا شيء فاتك من سننك هذا الأسبوع. وحين تحافظ على سنة كسنة الفجر أو الوتر ثم تفوتك يوماً، تظهر هنا لتقضيها.
            </p>
          </Card>
        )}
        <p className="px-1 text-[11.5px] text-text-muted text-pretty">
          ما تقضيه يُحسب في يوم قضائه بـ{share}٪ من نقاطه، ويظهر عليه «قضاء» في يومه. وإن صلّيتها في وقتها ونسيت تسجيلها فلا تقضها هنا: سجّلها من يومها في صفحة الصلاة، فتُحسب كاملة.
        </p>
      </section>

      <section className="flex flex-col gap-2.5">
        <SectionTitle title="قضاء السنن في السنة" subtitle="مستحبّ غير واجب، ومن داوم على عمل ثم فاته فقضاه فقد أحسن" />
        <Quote
          text="«يا بنتَ أبي أميّة، سألتِ عن الركعتين بعد العصر، وإنه أتاني ناسٌ من عبد القيس فشغلوني عن الركعتين اللتين بعد الظهر، فهما هاتان»"
          source="متفق عليه — قضاء سنة الظهر بعد العصر"
        />
        <Quote
          text="«ثم أذّن بلالٌ بالصلاة، فصلّى رسولُ الله ﷺ ركعتين، ثم صلّى الغداة، فصنع كما كان يصنع كلَّ يوم»"
          source="رواه مسلم — لمّا ناموا عن الفجر في سفر"
        />
        <Quote
          text="«كان رسولُ الله ﷺ إذا فاتته الصلاةُ من الليل من وجعٍ أو غيره، صلّى من النهار ثنتي عشرة ركعة»"
          source="رواه مسلم"
        />
        <FiqhNote>
          فمن فاته وتره بالليل قضاه من النهار شفعاً، يزيد ركعة. وسنة الفجر تُقضى بعد الفريضة أو بعد ارتفاع الشمس، والرواتب بعد وقتها متى ذكرها.
          «أحبُّ الأعمال إلى الله أدومُها وإن قلّ» — متفق عليه.
        </FiqhNote>
      </section>
    </div>
  );
}
