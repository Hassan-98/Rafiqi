// npx esbuild scripts/sky.test.ts --bundle --format=esm --platform=node --alias:@=./src --outfile=.tmp-test/sky.mjs && node .tmp-test/sky.mjs
import assert from 'node:assert/strict';
import { moonIllumination, moonPhaseName, moonPosition, sunPosition } from '@/lib/sky';

const CAIRO = { lat: 30.0444, lng: 31.2357 };

// Winter solstice, Cairo solar noon (~09:58 UTC): altitude = 90 − 30.04 − 23.44 ≈ 36.5°, due south.
const noon = sunPosition(new Date(Date.UTC(2026, 11, 21, 9, 58)), CAIRO.lat, CAIRO.lng);
assert.ok(Math.abs(noon.altitude - 36.5) < 0.4, `noon altitude ${noon.altitude}`);
assert.ok(Math.abs(noon.azimuth - 180) < 3, `noon azimuth ${noon.azimuth}`);

// Midnight: deep below the horizon.
assert.ok(sunPosition(new Date(Date.UTC(2026, 11, 21, 22, 0)), CAIRO.lat, CAIRO.lng).altitude < -60);

// Sunrise in Cairo on 2026-12-21 is ≈ 06:44 local (04:44 UTC): altitude ≈ −0.83° (upper limb + refraction).
const rise = sunPosition(new Date(Date.UTC(2026, 11, 21, 4, 44)), CAIRO.lat, CAIRO.lng);
assert.ok(Math.abs(rise.altitude + 0.8) < 1, `sunrise altitude ${rise.altitude}`);
assert.ok(rise.azimuth > 110 && rise.azimuth < 125, `sunrise azimuth ${rise.azimuth}`);

// Moon phases of 2026: new moon 9 Dec, full moon 24 Dec.
const nm = moonIllumination(new Date(Date.UTC(2026, 11, 9, 0, 0)));
assert.ok(nm.fraction < 0.03, `new moon fraction ${nm.fraction}`);
assert.equal(moonPhaseName(nm.phase), 'محاق');
const fm = moonIllumination(new Date(Date.UTC(2026, 11, 24, 0, 0)));
assert.ok(fm.fraction > 0.97, `full moon fraction ${fm.fraction}`);
assert.equal(moonPhaseName(fm.phase), 'بدر');
// A week after new moon: waxing, near first quarter.
const fq = moonIllumination(new Date(Date.UTC(2026, 11, 16, 12, 0)));
assert.ok(fq.phase > 0.18 && fq.phase < 0.32, `first quarter phase ${fq.phase}`);

// Full moon rises at sunset: on 24 Dec ~ 15:00 UTC (17:00 Cairo) it is near the eastern horizon.
const fmRise = moonPosition(new Date(Date.UTC(2026, 11, 24, 15, 0)), CAIRO.lat, CAIRO.lng);
assert.ok(Math.abs(fmRise.altitude) < 12, `full moon at sunset altitude ${fmRise.altitude}`);
assert.ok(fmRise.azimuth > 30 && fmRise.azimuth < 90, `full moon at sunset azimuth ${fmRise.azimuth}`);

console.log('sky: ok');
