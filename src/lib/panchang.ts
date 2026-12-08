// Tamil panchangam for one civil day at one place, computed on the device from
// astronomy (see astro.ts). Names come in Tamil and English.

import { elongation, nextChange, siderealMoon, siderealSun, sunEvent } from './astro';
import { tzOffsetMs, zonedToDate } from './ics';
import type { City } from './cities';
import { loc } from '../i18n';

export interface Name { ta: string; en: string }
const N = (ta: string, en: string): Name => ({ ta, en });

export const TAMIL_MONTHS: Name[] = [
  N('சித்திரை', 'Chithirai'), N('வைகாசி', 'Vaikasi'), N('ஆனி', 'Aani'), N('ஆடி', 'Aadi'),
  N('ஆவணி', 'Aavani'), N('புரட்டாசி', 'Purattasi'), N('ஐப்பசி', 'Aippasi'), N('கார்த்திகை', 'Karthigai'),
  N('மார்கழி', 'Margazhi'), N('தை', 'Thai'), N('மாசி', 'Maasi'), N('பங்குனி', 'Panguni'),
];
export const TAMIL_WEEKDAYS = ['ஞாயிறு', 'திங்கள்', 'செவ்வாய்', 'புதன்', 'வியாழன்', 'வெள்ளி', 'சனி'];
export const RASIS: Name[] = [
  N('மேஷம்', 'Mesham'), N('ரிஷபம்', 'Rishabam'), N('மிதுனம்', 'Mithunam'), N('கடகம்', 'Kadagam'),
  N('சிம்மம்', 'Simmam'), N('கன்னி', 'Kanni'), N('துலாம்', 'Thulam'), N('விருச்சிகம்', 'Viruchigam'),
  N('தனுசு', 'Dhanusu'), N('மகரம்', 'Magaram'), N('கும்பம்', 'Kumbam'), N('மீனம்', 'Meenam'),
];
const TITHI_BASE: Name[] = [
  N('பிரதமை', 'Prathamai'), N('துவிதியை', 'Dwithiyai'), N('திருதியை', 'Thrithiyai'), N('சதுர்த்தி', 'Chathurthi'),
  N('பஞ்சமி', 'Panchami'), N('சஷ்டி', 'Sashti'), N('சப்தமி', 'Sapthami'), N('அஷ்டமி', 'Ashtami'),
  N('நவமி', 'Navami'), N('தசமி', 'Dasami'), N('ஏகாதசி', 'Ekadasi'), N('துவாதசி', 'Dwadasi'),
  N('திரயோதசி', 'Thirayodasi'), N('சதுர்த்தசி', 'Chathurdasi'),
];
export const TITHIS: Name[] = [...TITHI_BASE, N('பௌர்ணமி', 'Pournami'), ...TITHI_BASE, N('அமாவாசை', 'Amavasai')];
export const NAKSHATRAS: Name[] = [
  N('அசுவினி', 'Aswini'), N('பரணி', 'Bharani'), N('கார்த்திகை', 'Karthigai'), N('ரோகிணி', 'Rohini'),
  N('மிருகசீரிடம்', 'Mirugasirisham'), N('திருவாதிரை', 'Thiruvathirai'), N('புனர்பூசம்', 'Punarpoosam'),
  N('பூசம்', 'Poosam'), N('ஆயில்யம்', 'Aayilyam'), N('மகம்', 'Magam'), N('பூரம்', 'Pooram'),
  N('உத்திரம்', 'Uthiram'), N('அஸ்தம்', 'Hastham'), N('சித்திரை', 'Chithirai'), N('சுவாதி', 'Swathi'),
  N('விசாகம்', 'Visakam'), N('அனுஷம்', 'Anusham'), N('கேட்டை', 'Kettai'), N('மூலம்', 'Moolam'),
  N('பூராடம்', 'Pooradam'), N('உத்திராடம்', 'Uthiradam'), N('திருவோணம்', 'Thiruvonam'), N('அவிட்டம்', 'Avittam'),
  N('சதயம்', 'Sathayam'), N('பூரட்டாதி', 'Poorattathi'), N('உத்திரட்டாதி', 'Uthirattathi'), N('ரேவதி', 'Revathi'),
];
export const YOGAS: Name[] = [
  N('விஷ்கம்பம்', 'Vishkambam'), N('ப்ரீதி', 'Preethi'), N('ஆயுஷ்மான்', 'Ayushman'), N('சௌபாக்கியம்', 'Saubhagyam'),
  N('சோபனம்', 'Sobanam'), N('அதிகண்டம்', 'Athigandam'), N('சுகர்மம்', 'Sukarmam'), N('திருதி', 'Dhrithi'),
  N('சூலம்', 'Soolam'), N('கண்டம்', 'Gandam'), N('விருத்தி', 'Vriddhi'), N('துருவம்', 'Dhruvam'),
  N('வியாகாதம்', 'Vyagatham'), N('ஹர்ஷணம்', 'Harshanam'), N('வஜ்ரம்', 'Vajram'), N('சித்தி', 'Siddhi'),
  N('வியதீபாதம்', 'Vyatheepatham'), N('வரியான்', 'Variyan'), N('பரிகம்', 'Parigam'), N('சிவம்', 'Sivam'),
  N('சித்தம்', 'Siddham'), N('சாத்தியம்', 'Sadhyam'), N('சுபம்', 'Subham'), N('சுக்லம்', 'Suklam'),
  N('பிரம்மம்', 'Brahmam'), N('ஐந்திரம்', 'Aindhiram'), N('வைதிருதி', 'Vaidhruthi'),
];
const KARANA_MOVING: Name[] = [
  N('பவம்', 'Bavam'), N('பாலவம்', 'Balavam'), N('கௌலவம்', 'Kaulavam'), N('தைதுலம்', 'Thaithulam'),
  N('கரசை', 'Garasai'), N('வணிசை', 'Vanisai'), N('பத்திரை', 'Bhadrai'),
];
export function karanaName(k: number): Name {
  if (k === 0) return N('கிம்ஸ்துக்கினம்', 'Kimsthughnam');
  if (k === 57) return N('சகுனி', 'Sakuni');
  if (k === 58) return N('சதுஷ்பாதம்', 'Chathushpadham');
  if (k === 59) return N('நாகவம்', 'Nagavam');
  return KARANA_MOVING[(k - 1) % 7];
}
export const TAMIL_YEARS: Name[] = [
  N('பிரபவ', 'Prabhava'), N('விபவ', 'Vibhava'), N('சுக்ல', 'Sukla'), N('பிரமோதூத', 'Pramodhootha'),
  N('பிரசோற்பத்தி', 'Prasorpathi'), N('ஆங்கீரச', 'Angirasa'), N('ஸ்ரீமுக', 'Srimukha'), N('பவ', 'Bhava'),
  N('யுவ', 'Yuva'), N('தாது', 'Dhathu'), N('ஈஸ்வர', 'Eswara'), N('வெகுதானிய', 'Vehudhanya'),
  N('பிரமாதி', 'Pramathi'), N('விக்கிரம', 'Vikrama'), N('விஷு', 'Vishu'), N('சித்திரபானு', 'Chitrabhanu'),
  N('சுபானு', 'Subhanu'), N('தாரண', 'Dharana'), N('பார்த்திப', 'Parthiba'), N('விய', 'Viya'),
  N('சர்வசித்து', 'Sarvajith'), N('சர்வதாரி', 'Sarvadhari'), N('விரோதி', 'Virodhi'), N('விக்ருதி', 'Vikruthi'),
  N('கர', 'Kara'), N('நந்தன', 'Nandhana'), N('விஜய', 'Vijaya'), N('ஜய', 'Jaya'),
  N('மன்மத', 'Manmatha'), N('துன்முகி', 'Dhunmuki'), N('ஹேவிளம்பி', 'Hevilambi'), N('விளம்பி', 'Vilambi'),
  N('விகாரி', 'Vikari'), N('சார்வரி', 'Sarvari'), N('பிலவ', 'Plava'), N('சுபகிருது', 'Subakrith'),
  N('சோபகிருது', 'Sobakrith'), N('குரோதி', 'Krodhi'), N('விசுவாவசு', 'Visuvasu'), N('பராபவ', 'Parabhava'),
  N('பிலவங்க', 'Plavanga'), N('கீலக', 'Keelaka'), N('சௌமிய', 'Saumya'), N('சாதாரண', 'Sadharana'),
  N('விரோதகிருது', 'Virodhakrith'), N('பரிதாபி', 'Paridhabi'), N('பிரமாதீச', 'Pramadhisa'), N('ஆனந்த', 'Aanandha'),
  N('ராட்சச', 'Rakshasa'), N('நள', 'Nala'), N('பிங்கள', 'Pingala'), N('காளயுக்தி', 'Kalayukthi'),
  N('சித்தார்த்தி', 'Siddharthi'), N('ரௌத்திரி', 'Raudhri'), N('துன்மதி', 'Dhunmathi'), N('துந்துபி', 'Dhundhubi'),
  N('ருத்ரோத்காரி', 'Rudhrodhgari'), N('ரக்தாட்சி', 'Rakthakshi'), N('குரோதன', 'Krodhana'), N('அட்சய', 'Akshaya'),
];

/** One spell of a tithi/nakshatra/etc. `end` is null when it runs past midnight. */
export interface Span { index: number; name: Name; end: Date | null }
export interface Period { start: Date; end: Date }

export interface Panchang {
  tamilYear: Name;
  tamilMonth: Name;
  tamilDay: number;
  weekdayTa: string;
  paksha: Name;
  tithi: Span[];
  nakshatra: Span[];
  yoga: Span[];
  karana: Span[];
  moonRasi: Span[];
  /** Rasis under chandrashtamam (Moon in their 8th house), in the same order as moonRasi. */
  chandrashtamam: Name[];
  sunrise: Date | null;
  sunset: Date | null;
  rahu: Period | null;
  yamagandam: Period | null;
  kuligai: Period | null;
  observances: Name[];
}

const NAK = 360 / 27;

/** Successive spells of f within [dayStart, dayEnd). */
function spans(f: (d: Date) => number, step: number, count: number, name: (i: number) => Name, dayStart: Date, dayEnd: Date): Span[] {
  const out: Span[] = [];
  let t = dayStart;
  for (let guard = 0; guard < 6; guard++) {
    const index = Math.floor(f(t) / step) % count;
    const end = nextChange(f, step, t, 40);
    if (!end || end >= dayEnd) {
      out.push({ index, name: name(index), end: null });
      break;
    }
    out.push({ index, name: name(index), end });
    t = end;
  }
  return out;
}

const local = (y: number, m: number, d: number, h: number, c: City) => zonedToDate(y, m, d, h, 0, 0, c.tz);

function sunsetOf(y: number, m: number, d: number, c: City): Date {
  return sunEvent(local(y, m, d, 12, c), c.lat, c.lon, 'set') ?? local(y, m, d, 18, c);
}

/** Tamil solar month: the sidereal sign the Sun is in at sunset (sankranti after sunset counts from the next day). */
function tamilSign(y: number, m: number, d: number, c: City): number {
  return Math.floor(siderealSun(sunsetOf(y, m, d, c)) / 30);
}

function eighth(rise: Date | null, set: Date | null, part: number): Period | null {
  if (!rise || !set) return null;
  const len = (set.getTime() - rise.getTime()) / 8;
  return { start: new Date(rise.getTime() + len * (part - 1)), end: new Date(rise.getTime() + len * part) };
}
// Which eighth of daylight (1–8) each period occupies, Sunday first.
const RAHU = [8, 2, 7, 5, 6, 4, 3];
const YAMA = [5, 4, 3, 2, 1, 7, 6];
const KULIGAI = [7, 6, 5, 4, 3, 2, 1];

/** Panchangam for the civil date y-m-d (1-based month) at city c. */
export function panchang(y: number, m: number, d: number, c: City): Panchang {
  const dayStart = local(y, m, d, 0, c);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  const dayEnd = local(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), 0, c);
  const noon = local(y, m, d, 12, c);
  const sunrise = sunEvent(noon, c.lat, c.lon, 'rise');
  const sunset = sunEvent(noon, c.lat, c.lon, 'set');
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();

  // Tamil date: count back to the first day of this solar month.
  const sign = tamilSign(y, m, d, c);
  let tamilDay = 1;
  for (let k = 1; k < 33; k++) {
    const p = new Date(Date.UTC(y, m - 1, d - k));
    if (tamilSign(p.getUTCFullYear(), p.getUTCMonth() + 1, p.getUTCDate(), c) !== sign) break;
    tamilDay++;
  }
  // The Tamil year starts on Chithirai 1 (mid-April). Prabhava began in April 1987.
  const startYear = m <= 4 && sign >= 8 ? y - 1 : y;
  const tamilYear = TAMIL_YEARS[(((startYear - 1987) % 60) + 60) % 60];

  const yogaF = (t: Date) => (siderealSun(t) + siderealMoon(t)) % 360;
  const tithi = spans(elongation, 12, 30, (i) => TITHIS[i], dayStart, dayEnd);
  const nakshatra = spans(siderealMoon, NAK, 27, (i) => NAKSHATRAS[i], dayStart, dayEnd);
  const yoga = spans(yogaF, NAK, 27, (i) => YOGAS[i], dayStart, dayEnd);
  const karana = spans(elongation, 6, 60, karanaName, dayStart, dayEnd);
  const moonRasi = spans(siderealMoon, 30, 12, (i) => RASIS[i], dayStart, dayEnd);
  const chandrashtamam = moonRasi.map((r) => RASIS[(r.index + 5) % 12]); // Moon in the 8th from that rasi

  const at = (t: Date | null, f: (d: Date) => number, step: number) => Math.floor(f(t ?? noon) / step);
  const tithiRise = at(sunrise, elongation, 12);
  const tithiSet = at(sunset, elongation, 12);
  const nakRise = at(sunrise, siderealMoon, NAK) % 27;
  const nakSet = at(sunset, siderealMoon, NAK) % 27;

  const obs = observancesFor(sign, tamilDay, tithiRise, tithiSet, nakRise, nakSet);

  return {
    tamilYear,
    tamilMonth: TAMIL_MONTHS[sign],
    tamilDay,
    weekdayTa: TAMIL_WEEKDAYS[weekday],
    paksha: tithiRise < 15 ? N('வளர்பிறை', 'Valarpirai (waxing)') : N('தேய்பிறை', 'Theipirai (waning)'),
    tithi, nakshatra, yoga, karana, moonRasi, chandrashtamam,
    sunrise, sunset,
    rahu: eighth(sunrise, sunset, RAHU[weekday]),
    yamagandam: eighth(sunrise, sunset, YAMA[weekday]),
    kuligai: eighth(sunrise, sunset, KULIGAI[weekday]),
    observances: obs,
  };
}

function observancesFor(sign: number, tamilDay: number, tithiRise: number, tithiSet: number, nakRise: number, nakSet: number): Name[] {
  const obs: Name[] = [];
  if (sign === 0 && tamilDay === 1) obs.push(N('தமிழ்ப் புத்தாண்டு', 'Tamil New Year'));
  if (sign === 9 && tamilDay === 1) obs.push(N('தைப் பொங்கல்', 'Thai Pongal'));
  if (sign === 3 && tamilDay === 18) obs.push(N('ஆடிப் பெருக்கு', 'Aadi Perukku'));
  if (sign === 7 && nakSet === 2) obs.push(N('திருக்கார்த்திகை தீபம்', 'Karthigai Deepam'));
  if (sign === 9 && nakRise === 7) obs.push(N('தைப்பூசம்', 'Thaipusam'));
  if (sign === 8 && tithiRise === 10) obs.push(N('வைகுண்ட ஏகாதசி', 'Vaikunta Ekadasi'));
  else if (tithiRise === 10 || tithiRise === 25) obs.push(N('ஏகாதசி', 'Ekadasi'));
  if (tithiRise === 29) obs.push(N('அமாவாசை', 'Amavasai'));
  if (tithiRise === 14) obs.push(N('பௌர்ணமி', 'Pournami'));
  if (tithiRise === 5) obs.push(N('சஷ்டி விரதம்', 'Sashti Viratham'));
  if (tithiSet === 12 || tithiSet === 27) obs.push(N('பிரதோஷம்', 'Pradosham'));
  return obs;
}

/** "7:20 PM" in the city's time zone. */
/** h:mm with the UI language's AM/PM, or without it when `bare`. */
export function fmtClock(d: Date | null, tz: string, bare = false): string {
  if (!d) return '—';
  const off = tzOffsetMs(d.getTime(), tz) ?? -d.getTimezoneOffset() * 60000;
  const u = new Date(d.getTime() + off);
  const h = u.getUTCHours(), mi = u.getUTCMinutes();
  const hm = `${h % 12 || 12}:${String(mi).padStart(2, '0')}`;
  return bare ? hm : `${hm} ${h < 12 ? loc().am : loc().pm}`;
}

/** Illuminated fraction (0–1) and whether the Moon is waxing, at time t. */
export function moonPhase(t: Date): { lit: number; waxing: boolean } {
  const e = elongation(t);
  return { lit: (1 - Math.cos((e * Math.PI) / 180)) / 2, waxing: e < 180 };
}

export interface DayMark {
  tamilMonth: Name;
  tamilDay: number;
  /** Tithi index (0–29) at sunrise: 14 = Pournami, 29 = Amavasai. */
  tithi: number;
  observances: Name[];
}

const monthCache = new Map<string, DayMark[]>();

/** Light per-day marks for a whole Gregorian month (month sheet): Tamil date, tithi and observances. Index 0 = day 1. */
export function monthMarks(y: number, m: number, c: City): DayMark[] {
  const key = `${c.id}:${y}-${m}`;
  const hit = monthCache.get(key);
  if (hit) return hit;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const day = (k: number) => new Date(Date.UTC(y, m - 1, k)); // k may be ≤ 0
  // Tamil day: walk forward from before the month, counting days since the sign last changed.
  let prevSign = -1;
  let count = 0;
  const out: DayMark[] = [];
  for (let k = -33; k <= days; k++) {
    const p = day(k);
    const py = p.getUTCFullYear(), pm = p.getUTCMonth() + 1, pd = p.getUTCDate();
    const sign = tamilSign(py, pm, pd, c);
    count = sign === prevSign ? count + 1 : 1;
    prevSign = sign;
    if (k < 1) continue;
    const noon = local(py, pm, pd, 12, c);
    const rise = sunEvent(noon, c.lat, c.lon, 'rise') ?? noon;
    const set = sunEvent(noon, c.lat, c.lon, 'set') ?? noon;
    const tr = Math.floor(elongation(rise) / 12);
    const ts = Math.floor(elongation(set) / 12);
    const nr = Math.floor(siderealMoon(rise) / NAK) % 27;
    const ns = Math.floor(siderealMoon(set) / NAK) % 27;
    out.push({ tamilMonth: TAMIL_MONTHS[sign], tamilDay: count, tithi: tr, observances: observancesFor(sign, count, tr, ts, nr, ns) });
  }
  monthCache.set(key, out);
  return out;
}

/** Tamil year name in effect on y-m-d. */
export function tamilYearOn(y: number, m: number, d: number, c: City): Name {
  const sign = tamilSign(y, m, d, c);
  const startYear = m <= 4 && sign >= 8 ? y - 1 : y;
  return TAMIL_YEARS[(((startYear - 1987) % 60) + 60) % 60];
}
