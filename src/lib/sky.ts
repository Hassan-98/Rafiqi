/**
 * Where the sun and the moon are, for «سماء يومك» on Home.
 *
 * Low-precision ephemeris (Meeus-style formulas, the same model as the
 * well-known suncalc): the sun to about a hundredth of a degree, the moon to
 * about a degree — far finer than a phone-sized sky can show. Angles out are
 * in DEGREES; `lat`/`lng` in degrees, east positive.
 */

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
const J1970 = 2440588;
const J2000 = 2451545;
const OBLIQUITY = RAD * 23.4397;

const toDays = (date: Date) => date.valueOf() / DAY_MS - 0.5 + J1970 - J2000;

const rightAscension = (l: number, b: number) =>
  Math.atan2(Math.sin(l) * Math.cos(OBLIQUITY) - Math.tan(b) * Math.sin(OBLIQUITY), Math.cos(l));
const declination = (l: number, b: number) =>
  Math.asin(Math.sin(b) * Math.cos(OBLIQUITY) + Math.cos(b) * Math.sin(OBLIQUITY) * Math.sin(l));
const siderealTime = (d: number, lw: number) => RAD * (280.16 + 360.9856235 * d) - lw;
const altitudeOf = (H: number, phi: number, dec: number) =>
  Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
/** Azimuth from north, clockwise (east = 90). */
const azimuthOf = (H: number, phi: number, dec: number) =>
  Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)) + Math.PI;

function sunCoords(d: number) {
  const M = RAD * (357.5291 + 0.98560028 * d);
  const C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const L = M + C + RAD * 102.9372 + Math.PI;
  return { dec: declination(L, 0), ra: rightAscension(L, 0) };
}

function moonCoords(d: number) {
  const L = RAD * (218.316 + 13.176396 * d);
  const M = RAD * (134.963 + 13.064993 * d);
  const F = RAD * (93.272 + 13.22935 * d);
  const l = L + RAD * 6.289 * Math.sin(M);
  const b = RAD * 5.128 * Math.sin(F);
  return { ra: rightAscension(l, b), dec: declination(l, b), dist: 385001 - 20905 * Math.cos(M) };
}

export interface SkyPosition {
  /** Degrees above the horizon (negative = below). */
  altitude: number;
  /** Degrees from north, clockwise. */
  azimuth: number;
}

export function sunPosition(date: Date, lat: number, lng: number): SkyPosition {
  const d = toDays(date);
  const lw = RAD * -lng;
  const phi = RAD * lat;
  const c = sunCoords(d);
  const H = siderealTime(d, lw) - c.ra;
  return { altitude: altitudeOf(H, phi, c.dec) / RAD, azimuth: azimuthOf(H, phi, c.dec) / RAD };
}

export function moonPosition(date: Date, lat: number, lng: number): SkyPosition & { parallacticAngle: number } {
  const d = toDays(date);
  const lw = RAD * -lng;
  const phi = RAD * lat;
  const c = moonCoords(d);
  const H = siderealTime(d, lw) - c.ra;
  let h = altitudeOf(H, phi, c.dec);
  // Atmospheric refraction lifts it a little near the horizon.
  if (h > -0.08) h += 0.0002967 / Math.tan(h + 0.00312536 / (h + 0.08901179));
  const pa = Math.atan2(Math.sin(H), Math.tan(phi) * Math.cos(c.dec) - Math.sin(c.dec) * Math.cos(H));
  return { altitude: h / RAD, azimuth: azimuthOf(H, phi, c.dec) / RAD, parallacticAngle: pa / RAD };
}

export interface MoonIllumination {
  /** Lit share of the disk, 0–1. */
  fraction: number;
  /** 0 new → 0.25 first quarter → 0.5 full → 0.75 last quarter → 1 new. */
  phase: number;
  /** Position angle of the bright limb's midpoint, degrees east of north. */
  angle: number;
}

export function moonIllumination(date: Date): MoonIllumination {
  const d = toDays(date);
  const s = sunCoords(d);
  const m = moonCoords(d);
  const sdist = 149598000;
  const phi = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra));
  const inc = Math.atan2(sdist * Math.sin(phi), m.dist - sdist * Math.cos(phi));
  const angle = Math.atan2(
    Math.cos(s.dec) * Math.sin(s.ra - m.ra),
    Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra),
  );
  return {
    fraction: (1 + Math.cos(inc)) / 2,
    phase: 0.5 + (0.5 * inc * (angle < 0 ? -1 : 1)) / Math.PI,
    angle: angle / RAD,
  };
}

/** The moon's Arabic phase name. */
export function moonPhaseName(phase: number): string {
  if (phase < 0.03 || phase > 0.97) return 'محاق';
  if (phase < 0.22) return 'هلال متزايد';
  if (phase < 0.28) return 'تربيع أول';
  if (phase < 0.47) return 'أحدب متزايد';
  if (phase < 0.53) return 'بدر';
  if (phase < 0.72) return 'أحدب متناقص';
  if (phase < 0.78) return 'تربيع أخير';
  return 'هلال متناقص';
}
