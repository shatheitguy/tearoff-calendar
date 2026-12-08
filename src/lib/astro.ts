// Low-precision solar and lunar positions (Meeus, "Astronomical Algorithms", ch. 25 and 47)
// plus sunrise/sunset. Accurate to roughly 0.01° (Sun) and 0.02° (Moon), i.e. panchangam
// change-over times to within a couple of minutes. Everything runs on the device.

const RAD = Math.PI / 180;
const norm = (x: number) => ((x % 360) + 360) % 360;
const sin = (d: number) => Math.sin(d * RAD);
const cos = (d: number) => Math.cos(d * RAD);

/** Julian Day (UT) of a JS Date. */
export const julianDay = (d: Date) => d.getTime() / 86400000 + 2440587.5;

/** Julian centuries of Terrestrial Time since J2000 (ΔT ≈ 70 s for the 2020s). */
const centuries = (d: Date) => (julianDay(d) + 70 / 86400 - 2451545.0) / 36525;

/** Apparent geocentric ecliptic longitude of the Sun (tropical, degrees). */
export function sunLongitude(d: Date): number {
  const T = centuries(d);
  const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
  const M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T;
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * sin(M) + (0.019993 - 0.000101 * T) * sin(2 * M) + 0.000289 * sin(3 * M);
  const omega = 125.04 - 1934.136 * T;
  return norm(L0 + C - 0.00569 - 0.00478 * sin(omega));
}

// Periodic terms for the Moon's longitude: [D, M, M', F, coefficient in 1e-6 degrees]
const MOON_TERMS: [number, number, number, number, number][] = [
  [0, 0, 1, 0, 6288774], [2, 0, -1, 0, 1274027], [2, 0, 0, 0, 658314], [0, 0, 2, 0, 213618],
  [0, 1, 0, 0, -185116], [0, 0, 0, 2, -114332], [2, 0, -2, 0, 58793], [2, -1, -1, 0, 57066],
  [2, 0, 1, 0, 53322], [2, -1, 0, 0, 45758], [0, 1, -1, 0, -40923], [1, 0, 0, 0, -34720],
  [0, 1, 1, 0, -30383], [2, 0, 0, -2, 15327], [0, 0, 1, 2, -12528], [0, 0, 1, -2, 10980],
  [4, 0, -1, 0, 10675], [0, 0, 3, 0, 10034], [4, 0, -2, 0, 8548], [2, 1, -1, 0, -7888],
  [2, 1, 0, 0, -6766], [1, 0, -1, 0, -5163], [1, 1, 0, 0, 4987], [2, -1, 1, 0, 4036],
  [2, 0, 2, 0, 3994], [4, 0, 0, 0, 3861], [2, 0, -3, 0, 3665], [0, 1, -2, 0, -2689],
  [2, 0, -1, 2, -2602], [2, -1, -2, 0, 2390], [1, 0, 1, 0, -2348], [2, -2, 0, 0, 2236],
  [0, 1, 2, 0, -2120], [0, 2, 0, 0, -2069], [2, -2, -1, 0, 2048], [2, 0, 1, -2, -1773],
  [2, 0, 0, 2, -1595], [4, -1, -1, 0, 1215], [0, 0, 2, 2, -1110], [3, 0, -1, 0, -892],
  [2, 1, 1, 0, -810], [4, -1, -2, 0, 759], [0, 2, -1, 0, -713], [2, 2, -1, 0, -700],
  [2, 1, -2, 0, 691], [2, -1, 0, -2, 596], [4, 0, 1, 0, 549], [0, 0, 4, 0, 537],
  [4, -1, 0, 0, 520], [1, 0, -2, 0, -487], [2, 1, 0, -2, -399], [0, 0, 2, -2, -381],
  [1, 1, 1, 0, 351], [3, 0, -2, 0, -340], [4, 0, -3, 0, 330], [2, -1, 2, 0, 327],
  [0, 2, 1, 0, -323], [1, 1, -1, 0, 299], [2, 0, 3, 0, 294],
];

/** Apparent geocentric ecliptic longitude of the Moon (tropical, degrees). */
export function moonLongitude(d: Date): number {
  const T = centuries(d);
  const Lp = 218.3164477 + 481267.88123421 * T - 0.0015786 * T * T;
  const D = 297.8501921 + 445267.1114034 * T - 0.0018819 * T * T;
  const M = 357.5291092 + 35999.0502909 * T - 0.0001536 * T * T;
  const Mp = 134.9633964 + 477198.8675055 * T + 0.0087414 * T * T;
  const F = 93.272095 + 483202.0175233 * T - 0.0036539 * T * T;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  const A1 = 119.75 + 131.849 * T;
  const A2 = 53.09 + 479264.29 * T;
  let sum = 3958 * sin(A1) + 1962 * sin(Lp - F) + 318 * sin(A2);
  for (const [d, m, mp, f, c] of MOON_TERMS) {
    const e = Math.abs(m) === 1 ? E : Math.abs(m) === 2 ? E * E : 1;
    sum += c * e * sin(d * D + m * M + mp * Mp + f * F);
  }
  const omega = 125.04452 - 1934.136261 * T;
  return norm(Lp + sum / 1e6 - 0.00478 * sin(omega));
}

/** Lahiri (Chitrapaksha) ayanamsa in degrees. */
export function ayanamsa(d: Date): number {
  const years = (julianDay(d) - 2451545.0) / 365.25;
  return 23.85709 + (50.2879 / 3600) * years;
}

export const siderealSun = (d: Date) => norm(sunLongitude(d) - ayanamsa(d));
export const siderealMoon = (d: Date) => norm(moonLongitude(d) - ayanamsa(d));
/** Moon–Sun elongation, 0–360°: drives tithi, karana and the moon phase. */
export const elongation = (d: Date) => norm(moonLongitude(d) - sunLongitude(d));

/**
 * Sunrise or sunset (upper limb, standard refraction) for the UT calendar day that
 * contains `noonUtc` (pass the location's local noon). Returns null in polar day/night.
 */
export function sunEvent(noonUtc: Date, lat: number, lon: number, kind: 'rise' | 'set'): Date | null {
  let t = noonUtc.getTime();
  for (let i = 0; i < 4; i++) {
    const d = new Date(t);
    const T = centuries(d);
    const lambda = sunLongitude(d);
    const eps = 23.439291 - 0.0130042 * T;
    const ra = Math.atan2(cos(eps) * sin(lambda), cos(lambda)) / RAD;
    const dec = Math.asin(sin(eps) * sin(lambda)) / RAD;
    // Greenwich mean sidereal time → local hour angle of the Sun at time t
    const jd = julianDay(d);
    const gmst = norm(280.46061837 + 360.98564736629 * (jd - 2451545.0));
    let ha = norm(gmst + lon - ra);
    if (ha > 180) ha -= 360;
    const cosH = (sin(-0.833) - sin(lat) * sin(dec)) / (cos(lat) * cos(dec));
    if (cosH < -1 || cosH > 1) return null;
    const H = Math.acos(cosH) / RAD;
    const target = kind === 'rise' ? -H : H;
    // the Sun's hour angle advances ~360° per solar day (15°/hour)
    let diff = target - ha;
    if (diff > 180) diff -= 360;
    if (diff < -180) diff += 360;
    t += (diff / 360) * 86400000;
  }
  return new Date(t);
}

/**
 * First instant in (from, from + maxHours] where `f` moves into a new `step`-sized
 * segment (f is increasing mod 360). Bisection to ~20 s.
 */
export function nextChange(f: (d: Date) => number, step: number, from: Date, maxHours = 36): Date | null {
  const seg = (d: Date) => Math.floor(f(d) / step);
  const s0 = seg(from);
  const stepMs = 30 * 60000;
  let a = from.getTime();
  for (let b = a + stepMs; b <= from.getTime() + maxHours * 3600000; b += stepMs) {
    if (seg(new Date(b)) !== s0) {
      let lo = a, hi = b;
      while (hi - lo > 20000) {
        const mid = (lo + hi) / 2;
        if (seg(new Date(mid)) === s0) lo = mid;
        else hi = mid;
      }
      return new Date(hi);
    }
    a = b;
  }
  return null;
}
