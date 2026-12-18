import { useId, type ReactNode } from 'react';
import { moonIllumination, moonPhaseName, moonPosition } from '@/lib/sky';
import { formatPrayerTime } from '@/hooks/usePrayerTimes';
import { useSettingsStore } from '@/store/settingsStore';
import { toArabicDigits } from '@/utils/arabicFormat';
import type { PrayerTimesResult } from '@/types';

const ar = toArabicDigits;
const clock = (d: Date) => ar(formatPrayerTime(d));
const DAY = 86_400_000;
const HOUR = 3_600_000;
const dur = (ms: number) => {
  const h = Math.floor(ms / HOUR);
  const m = Math.floor((ms % HOUR) / 60_000);
  return h ? `${ar(h)} س ${ar(m)} د` : `${ar(m)} د`;
};

// The dial: a half circle over the horizon. By day it runs sunrise → maghrib
// and the sun rides it; by night maghrib → sunrise and the moon, in its true
// phase, rides it. It starts at the right, as the app reads.
const W = 320;
const H = 210;
const CX = 160;
const CY = 162;
const R = 132;

/** Point on the dial a share 0..1 of the way from the right end to the left. */
const at = (share: number, r = R) => {
  const a = Math.PI * Math.min(1, Math.max(0, share));
  return { x: CX + r * Math.cos(a), y: CY - r * Math.sin(a), cos: Math.cos(a) };
};
const arcPath = (from: number, to: number, r = R) => {
  const a = at(from, r);
  const b = at(to, r);
  return `M${a.x.toFixed(2)},${a.y.toFixed(2)} A${r},${r} 0 0 0 ${b.x.toFixed(2)},${b.y.toFixed(2)}`;
};

const INK = 'var(--color-on-accent)';
const GOLD = 'var(--color-gold-light)';
/** The ornament kit's eight-point star (Ornament.tsx), centred on 0,0. */
const STAR8 = 'M0-11l3.2 7.8L11 0l-7.8 3.2L0 11l-3.2-7.8L-11 0l7.8-3.2zM-7.8-7.8L0-4.6l7.8-3.2-3.2 7.8 3.2 7.8L0 4.6l-7.8 3.2 3.2-7.8z';
/** Faint stars in the night bowl, clear of the text under them. */
const STARS = [
  [92, 62, 1.1],
  [214, 46, 0.9],
  [250, 84, 1.2],
  [70, 104, 0.8],
  [136, 36, 0.8],
  [190, 70, 1],
] as const;

/** The moon's lit part in its true phase (outer half + terminator ellipse). */
function moonPath(r: number, fraction: number) {
  const rx = r * Math.abs(1 - 2 * fraction);
  return `M0,${-r} A${r},${r} 0 0 1 0,${r} A${rx.toFixed(2)},${r} 0 0 ${fraction > 0.5 ? 1 : 0} 0,${-r} Z`;
}

/**
 * «مدار يومك», the prayer hero's head: a dial of the day (or of the night)
 * with hour ticks, the prayers — and by night its middle and last third — as
 * beads, and the sun (the ornament star) or the moon moving on it with the
 * clock. `children`, the next prayer and its countdown, sit in the dial's bowl
 * on a phone and beside the dial on a wide screen.
 */
export function SkyDome({ times, children }: { times: PrayerTimesResult; children?: ReactNode }) {
  const uid = useId().replace(/:/g, '');
  const coords = useSettingsStore((s) => s.coords);
  const now = new Date();
  const t = now.getTime();

  // ponytail: yesterday's maghrib / tomorrow's sunrise = today's ±24h (a minute or two off), fine for a dial.
  const sunrise = times.sunrise.getTime();
  const maghrib = times.maghrib.getTime();
  const day = t >= sunrise && t < maghrib;
  const start = day ? sunrise : t < sunrise ? maghrib - DAY : maghrib;
  const end = day ? maghrib : t < sunrise ? sunrise : sunrise + DAY;
  const span = end - start;
  const share = (x: number) => (x - start) / span;
  const nowShare = share(t);

  const shift = t < sunrise ? -DAY : 0;
  const fajr = times.fajr.getTime() + shift + DAY;
  const night = fajr - start;
  const beads = day
    ? [
        { key: 'dhuhr', name: 'الظهر', t: times.dhuhr.getTime() },
        { key: 'asr', name: 'العصر', t: times.asr.getTime() },
      ]
    : [
        { key: 'isha', name: 'العشاء', t: times.isha.getTime() + shift },
        { key: 'mid', name: 'منتصف الليل', t: start + night / 2 },
        { key: 'third', name: 'الثلث الأخير', t: start + (night * 2) / 3 },
        { key: 'fajr', name: 'الفجر', t: fajr },
      ];

  // A tick on the rim at each whole hour inside the arc.
  const ticks: number[] = [];
  for (let h = Math.ceil(start / HOUR) * HOUR; h < end; h += HOUR) ticks.push(share(h));

  const illum = moonIllumination(now);
  const moon = moonPosition(now, coords?.latitude ?? 30.0444, coords?.longitude ?? 31.2357);
  // Bright limb from the zenith; on screen (y down) it points to (−sin z, −cos z).
  const z = ((illum.angle - moon.parallacticAngle) * Math.PI) / 180;
  const tilt = (Math.atan2(-Math.cos(z), -Math.sin(z)) * 180) / Math.PI;
  const phaseName = moonPhaseName(illum.phase);
  const pct = Math.round(illum.fraction * 100);

  const traveller = at(nowShare);
  const left = dur(Math.max(0, end - t));
  const label = day
    ? `النهار من الشروق ${clock(times.sunrise)} إلى المغرب ${clock(times.maghrib)}، يبقى على الغروب ${left}`
    : `الليل من المغرب إلى الشروق، يبقى على الشروق ${left}. القمر ${phaseName}، مضاء ${ar(pct)}٪`;
  const ends = [
    { name: day ? 'الشروق' : 'المغرب', at: new Date(start), x: CX + R },
    { name: day ? 'المغرب' : 'الشروق', at: new Date(end), x: CX - R },
  ];
  const lit = day ? GOLD : INK;

  return (
    <div className="relative sm:flex sm:items-center sm:justify-center sm:gap-12 lg:gap-20">
      <div className="relative mx-auto w-full max-w-[22rem] sm:order-2 sm:mx-0 sm:w-[21rem] lg:w-[24rem] sm:shrink-0">
        <svg viewBox={`0 0 ${W} ${H}`} direction="rtl" className="block w-full h-auto overflow-visible" role="img" aria-label={label}>
          <defs>
            <radialGradient id={`${uid}-bowl`} cx="50%" cy="100%" r="100%" fx="50%" fy="100%">
              <stop offset="0" stopColor={lit} stopOpacity={day ? 0.22 : 0.1} />
              <stop offset="1" stopColor={lit} stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-horizon`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor={INK} stopOpacity="0" />
              <stop offset="0.1" stopColor={INK} stopOpacity="0.35" />
              <stop offset="0.9" stopColor={INK} stopOpacity="0.35" />
              <stop offset="1" stopColor={INK} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* The bowl and, by night, its stars */}
          <path d={`${arcPath(0, 1)} Z`} fill={`url(#${uid}-bowl)`} />
          {!day ? STARS.map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill={INK} fillOpacity="0.45" />) : null}

          {/* Hour ticks on the rim */}
          {ticks.map((s) => {
            const a = at(s, R + 6);
            const b = at(s, R + 10);
            return <line key={s} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={INK} strokeOpacity="0.3" strokeWidth="1" strokeLinecap="round" />;
          })}

          {/* The track, and the part of it already gone */}
          <path d={arcPath(0, 1)} fill="none" stroke={INK} strokeOpacity="0.16" strokeWidth="3" strokeLinecap="round" />
          <path d={arcPath(0, nowShare)} fill="none" stroke={lit} strokeOpacity={day ? 1 : 0.75} strokeWidth="3" strokeLinecap="round" />

          {/* Horizon */}
          <line x1="2" x2={W - 2} y1={CY} y2={CY} stroke={`url(#${uid}-horizon)`} strokeWidth="1" />

          {/* The beads; near the ends their names go inside the arc, so nothing spills off the card */}
          {beads.map((b) => {
            const s = share(b.t);
            if (s <= 0 || s >= 1) return null;
            const p = at(s);
            const low = Math.abs(p.cos) > 0.8;
            const lp = at(s, low ? R - 16 : R + 23);
            const outward = lp.cos > 0 ? 'end' : 'start'; // direction rtl: «end» grows to the right
            const anchor = Math.abs(lp.cos) < 0.25 ? 'middle' : low ? (outward === 'end' ? 'start' : 'end') : outward;
            const passed = b.t <= t;
            return (
              <g key={b.key}>
                <circle cx={p.x} cy={p.y} r={passed ? 4 : 3.5} fill={passed ? lit : INK} fillOpacity={passed ? 1 : 0.55} />
                <text x={lp.x} y={lp.y + 4} textAnchor={anchor} fontSize="11" fontWeight="700" fill={INK} fillOpacity={passed ? 0.95 : 0.7}>
                  {b.name}
                </text>
              </g>
            );
          })}

          {/* The two ends, under the horizon */}
          {ends.map((e) => (
            <g key={e.x}>
              <circle cx={e.x} cy={CY} r="3" fill={INK} fillOpacity="0.6" />
              <text x={e.x} y={CY + 20} textAnchor="middle" fontSize="11" fill={INK} fillOpacity="0.7">
                {e.name}
              </text>
              <text x={e.x} y={CY + 36} textAnchor="middle" fontSize="12" fontWeight="700" fill={INK} fillOpacity="0.95">
                {clock(e.at)}
              </text>
            </g>
          ))}

          {/* The traveller: the sun by day, the moon by night */}
          <g transform={`translate(${traveller.x.toFixed(2)} ${traveller.y.toFixed(2)})`}>
            {day ? (
              <>
                <circle r="17" fill={GOLD} fillOpacity="0.14" />
                <circle r="11" fill={GOLD} fillOpacity="0.22" />
                <path d={STAR8} fill={GOLD} transform="scale(0.8)" />
              </>
            ) : (
              <>
                <circle r="12" fill={INK} fillOpacity="0.1" />
                <circle r="8" fill={INK} fillOpacity="0.2" />
                {illum.fraction > 0.01 ? <path d={moonPath(8, illum.fraction)} fill={INK} transform={`rotate(${tilt.toFixed(1)})`} /> : null}
              </>
            )}
          </g>
        </svg>

        <p className="mt-1 text-center text-[11px] text-on-accent/75 font-counter">
          {day ? `النهار ${dur(span)} · يبقى على الغروب ${left}` : `القمر ${phaseName} ${ar(pct)}٪ · يبقى على الشروق ${left}`}
        </p>
      </div>

      {children ? (
        // Phone: the bowl's exact box (svg 320×156 above the horizon), text resting on the horizon.
        <div className="pointer-events-none absolute inset-x-0 top-0 mx-auto flex aspect-[320/156] max-w-[22rem] flex-col items-center justify-end text-center sm:pointer-events-auto sm:static sm:mx-0 sm:aspect-auto sm:max-w-none sm:flex-none sm:items-start sm:text-start">
          {children}
        </div>
      ) : null}
    </div>
  );
}
