// Special days with an emoji, shown on the daily page, month sheet and year view.
// National days follow the page city's country; festivals of every faith are shown for all,
// in red only where they are a public holiday in that country.
// Islamic days come from the Umm al-Qura Hijri date; Tamil/Hindu ones from the same
// astronomy as the panchangam; Easter from the Gregorian computus.

import { City } from './cities';
import { hijri } from './hijri';
import { elongation, siderealSun, sunEvent } from './astro';
import { monthMarks } from './panchang';
import { zonedToDate } from './ics';

export interface Holiday {
  emoji: string;
  en: string;
  ta?: string;
  ar?: string;
  /** Printed in red, like a public holiday. */
  major: boolean;
}

const H = (emoji: string, en: string, major: boolean, ta?: string, ar?: string): Holiday => ({ emoji, en, major, ta, ar });

// month-day → holiday, per country (ISO code). Universal ones under '*'.
const FIXED: Record<string, Record<string, Holiday>> = {
  '*': {
    '1-1': H('🎉', "New Year's Day", true, 'புத்தாண்டு', 'رأس السنة'),
    '12-25': H('🎄', 'Christmas', true, 'கிறிஸ்துமஸ்', 'عيد الميلاد'),
    '12-31': H('🎆', "New Year's Eve", false, 'புத்தாண்டு முன்தினம்', 'ليلة رأس السنة'),
  },
  AE: {
    '11-3': H('🇦🇪', 'UAE Flag Day', false, 'அமீரகக் கொடி நாள்', 'يوم العلم'),
    '11-30': H('🕊️', 'Commemoration Day', true, 'நினைவு நாள்', 'يوم الشهيد'),
    '12-2': H('🇦🇪', 'UAE National Day', true, 'அமீரக தேசிய தினம்', 'عيد الاتحاد'),
    '12-3': H('🇦🇪', 'UAE National Day holiday', true, 'அமீரக தேசிய தின விடுமுறை', 'عطلة عيد الاتحاد'),
  },
  IN: {
    '1-26': H('🇮🇳', 'Republic Day', true, 'குடியரசு தினம்', 'يوم الجمهورية'),
    '8-15': H('🇮🇳', 'Independence Day', true, 'சுதந்திர தினம்', 'يوم الاستقلال'),
    '10-2': H('🕊️', 'Gandhi Jayanti', true, 'காந்தி ஜெயந்தி', 'ذكرى غاندي'),
  },
  LK: {
    '2-4': H('🇱🇰', 'Independence Day', true, 'சுதந்திர தினம்', 'يوم الاستقلال'),
  },
  SA: {
    '2-22': H('🇸🇦', 'Founding Day', true, 'நிறுவன நாள்', 'يوم التأسيس'),
    '9-23': H('🇸🇦', 'Saudi National Day', true, 'சவுதி தேசிய தினம்', 'اليوم الوطني'),
  },
  QA: { '12-18': H('🇶🇦', 'Qatar National Day', true, 'கத்தார் தேசிய தினம்', 'اليوم الوطني') },
  OM: { '11-20': H('🇴🇲', 'Oman National Day', true, 'ஓமான் தேசிய தினம்', 'العيد الوطني') },
  KW: {
    '2-25': H('🇰🇼', 'Kuwait National Day', true, 'குவைத் தேசிய தினம்', 'العيد الوطني'),
    '2-26': H('🇰🇼', 'Liberation Day', true, 'விடுதலை நாள்', 'عيد التحرير'),
  },
  BH: { '12-16': H('🇧🇭', 'Bahrain National Day', true, 'பஹ்ரைன் தேசிய தினம்', 'العيد الوطني') },
  SG: { '8-9': H('🇸🇬', 'National Day', true, 'தேசிய தினம்', 'اليوم الوطني') },
  MY: { '8-31': H('🇲🇾', 'Merdeka Day', true, 'மெர்டேகா தினம்', 'يوم الاستقلال') },
  US: { '7-4': H('🇺🇸', 'Independence Day', true, 'சுதந்திர தினம்', 'يوم الاستقلال') },
  CA: { '7-1': H('🇨🇦', 'Canada Day', true, 'கனடா தினம்', 'يوم كندا') },
  AU: { '1-26': H('🇦🇺', 'Australia Day', true, 'ஆஸ்திரேலியா தினம்', 'يوم أستراليا') },
  FR: { '7-14': H('🇫🇷', 'Bastille Day', true, 'பாஸ்டில் தினம்', 'العيد الوطني') },
};

// Hijri month-day → holiday.
const ISLAMIC: Record<string, Holiday> = {
  '1-1': H('🌙', 'Islamic New Year', true, 'இஸ்லாமியப் புத்தாண்டு', 'رأس السنة الهجرية'),
  '1-10': H('🌙', 'Ashura', false, 'ஆஷூரா', 'عاشوراء'),
  '3-12': H('🕌', "Prophet's Birthday", true, 'மீலாது நபி', 'المولد النبوي'),
  '7-27': H('✨', "Isra and Mi'raj", false, 'இஸ்ரா மிஃராஜ்', 'الإسراء والمعراج'),
  '9-1': H('🌙', 'Ramadan begins', false, 'ரமலான் தொடக்கம்', 'بداية رمضان'),
  '9-27': H('✨', 'Laylat al-Qadr', false, 'லைலத்துல் கத்ர்', 'ليلة القدر'),
  '10-1': H('🌙', 'Eid al-Fitr', true, 'ரமலான் பெருநாள்', 'عيد الفطر'),
  '10-2': H('🌙', 'Eid al-Fitr holiday', true, 'ரமலான் பெருநாள் விடுமுறை', 'عطلة عيد الفطر'),
  '12-9': H('🕋', 'Arafat Day', true, 'அரஃபா நாள்', 'يوم عرفة'),
  '12-10': H('🐑', 'Eid al-Adha', true, 'பக்ரீத்', 'عيد الأضحى'),
  '12-11': H('🐑', 'Eid al-Adha holiday', true, 'பக்ரீத் விடுமுறை', 'عطلة عيد الأضحى'),
};

/** Gregorian Easter Sunday (Anonymous Gregorian algorithm). */
export function easter(y: number): { m: number; d: number } {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return { m: Math.floor((h + l - 7 * m + 114) / 31), d: ((h + l - 7 * m + 114) % 31) + 1 };
}

/** Lunar festivals that need the tithi at sunrise and the Sun's sidereal longitude. */
function hinduOn(y: number, m: number, d: number, c: City): Holiday[] {
  const at = (dd: number, h: number) => zonedToDate(y, m, dd, h, 0, 0, c.tz); // dd may be 0 (day before)
  const riseOf = (dd: number) => sunEvent(at(dd, 12), c.lat, c.lon, 'rise') ?? at(dd, 6);
  const tithi = (t: Date) => Math.floor(elongation(t) / 12);
  const out: Holiday[] = [];
  const sun = siderealSun(at(d, 12));
  // Deepavali (Naraka Chaturdashi, as kept in Tamil Nadu): first sunrise in the waning 14th tithi, Sun in Thula.
  if (sun >= 183 && sun < 213 && tithi(riseOf(d)) === 28 && tithi(riseOf(d - 1)) !== 28) out.push(H('🪔', 'Deepavali', true, 'தீபாவளி', 'ديوالي'));
  // Vinayagar Chathurthi: first midday in the waxing 4th tithi, in Avani.
  if (sun >= 126 && sun < 156 && tithi(at(d, 12)) === 3 && tithi(at(d - 1, 12)) !== 3) out.push(H('🐘', 'Vinayagar Chathurthi', true, 'விநாயகர் சதுர்த்தி', 'غانيش تشاتورثي'));
  return out;
}

const GULF = ['AE', 'SA', 'QA', 'OM', 'KW', 'BH'];
/**
 * Where each festival is a public holiday (printed red). Elsewhere it still shows, with its
 * sticker, but in ordinary ink. Festivals not listed keep their own setting.
 */
const PUBLIC: Record<string, string[]> = {
  "New Year's Day": ['AE', 'QA', 'OM', 'KW', 'BH', 'IN', 'LK', 'SG', 'MY', 'GB', 'US', 'CA', 'AU', 'FR'],
  Christmas: ['IN', 'LK', 'SG', 'MY', 'GB', 'US', 'CA', 'AU', 'FR'],
  'Good Friday': ['IN', 'LK', 'SG', 'GB', 'CA', 'AU'],
  'Islamic New Year': [...GULF.filter((c) => c !== 'SA'), 'IN', 'MY'],
  "Prophet's Birthday": ['AE', 'OM', 'KW', 'BH', 'IN', 'LK', 'MY'],
  'Eid al-Fitr': [...GULF, 'IN', 'LK', 'MY', 'SG'],
  'Eid al-Fitr holiday': [...GULF, 'MY'],
  'Arafat Day': GULF,
  'Eid al-Adha': [...GULF, 'IN', 'LK', 'MY', 'SG'],
  'Eid al-Adha holiday': [...GULF, 'MY'],
  Deepavali: ['IN', 'LK', 'MY', 'SG'],
  'Vinayagar Chathurthi': ['IN'],
  'Thai Pongal': ['IN', 'LK'],
  'Tamil New Year': ['IN', 'LK'],
};
const forRegion = (h: Holiday, country: string): Holiday => (PUBLIC[h.en] ? { ...h, major: PUBLIC[h.en].includes(country) } : h);

const cache = new Map<string, Holiday[]>();

/** Special days on the civil date y-m-d (1-based month) for the page's city. */
export function holidaysOn(y: number, m: number, d: number, c: City, hijriAdjust = 0): Holiday[] {
  const key = `${c.id}:${hijriAdjust}:${y}-${m}-${d}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const md = `${m}-${d}`;
  const out: Holiday[] = [];
  const add = (h?: Holiday) => h && out.push(h);
  add(FIXED['*'][md]);
  add(FIXED[c.country]?.[md]);
  const h = hijri(y, m, d, hijriAdjust);
  add(ISLAMIC[`${h.month}-${h.day}`]);
  const e = easter(y);
  const easterT = Date.UTC(y, e.m - 1, e.d);
  const diff = Math.round((Date.UTC(y, m - 1, d) - easterT) / 86400000);
  if (diff === -2) out.push(H('✝️', 'Good Friday', true, 'புனித வெள்ளி', 'الجمعة العظيمة'));
  if (diff === 0) out.push(H('🐣', 'Easter', true, 'ஈஸ்டர்', 'عيد الفصح'));
  for (const o of monthMarks(y, m, c)[d - 1]?.observances ?? []) {
    if (o.en === 'Thai Pongal') out.push(H('🌾', 'Thai Pongal', true, 'தைப் பொங்கல்', 'بونغال'));
    if (o.en === 'Tamil New Year') out.push(H('🌸', 'Tamil New Year', true, 'தமிழ்ப் புத்தாண்டு', 'السنة التاميلية الجديدة'));
    if (o.en === 'Karthigai Deepam') out.push(H('🪔', 'Karthigai Deepam', false, 'திருக்கார்த்திகை தீபம்', 'كارثيغاي ديبام'));
  }
  out.push(...hinduOn(y, m, d, c));
  const res = out.map((h) => forRegion(h, c.country));
  cache.set(key, res);
  return res;
}

/** The holiday's name in the UI language. */
export const holidayName = (h: Holiday, lang: string) => (lang === 'ta' && h.ta) || (lang === 'ar' && h.ar) || h.en;
