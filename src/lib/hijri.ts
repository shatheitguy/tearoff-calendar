// Hijri (Islamic) date. Uses the device's Umm al-Qura calendar (the official Saudi
// calendar, also used across the Gulf) when its Intl support has it, otherwise the
// standard arithmetic (tabular) calendar. `adjust` shifts by whole days for local
// moon-sighting differences.

export interface HijriDate { day: number; month: number; year: number; source: 'umalqura' | 'tabular' }

export const HIJRI_MONTHS = [
  { ar: 'مُحَرَّم', en: 'Muharram' }, { ar: 'صَفَر', en: 'Safar' },
  { ar: 'رَبِيع الأوَّل', en: "Rabi' al-Awwal" }, { ar: 'رَبِيع الآخِر', en: "Rabi' al-Akhir" },
  { ar: 'جُمَادَى الأُولَى', en: 'Jumada al-Ula' }, { ar: 'جُمَادَى الآخِرَة', en: 'Jumada al-Akhirah' },
  { ar: 'رَجَب', en: 'Rajab' }, { ar: 'شَعْبَان', en: "Sha'ban" }, { ar: 'رَمَضَان', en: 'Ramadan' },
  { ar: 'شَوَّال', en: 'Shawwal' }, { ar: 'ذُو القَعْدَة', en: "Dhu al-Qa'dah" }, { ar: 'ذُو الحِجَّة', en: 'Dhu al-Hijjah' },
];
export const ARABIC_WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

/** Eastern Arabic digits: 1447 → ١٤٤٧ */
export const arabicDigits = (n: number | string) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);

let umalqura: Intl.DateTimeFormat | null | undefined;
function umalquraFormat(): Intl.DateTimeFormat | null {
  if (umalqura !== undefined) return umalqura;
  try {
    const f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { timeZone: 'UTC', day: 'numeric', month: 'numeric', year: 'numeric' });
    umalqura = f.resolvedOptions().calendar === 'islamic-umalqura' ? f : null;
  } catch {
    umalqura = null;
  }
  return umalqura;
}

/** Tabular Islamic calendar (civil epoch, 16 July 622). */
export function tabular(y: number, m: number, d: number): HijriDate {
  const jd = Math.floor((Date.UTC(y, m - 1, d) / 86400000) + 2440587.5 + 0.5);
  const days = jd - 1948440 + 10632;
  const n = Math.floor((days - 1) / 10631);
  const r = days - 10631 * n + 354;
  const j = Math.floor((10985 - r) / 5316) * Math.floor((50 * r) / 17719) + Math.floor(r / 5670) * Math.floor((43 * r) / 15238);
  const r2 = r - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) - Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
  const month = Math.floor((24 * r2) / 709);
  const day = r2 - Math.floor((709 * month) / 24);
  const year = 30 * n + j - 30;
  return { day, month, year, source: 'tabular' };
}

/** Hijri date for the civil date y-m-d (1-based month), shifted by `adjust` days. */
export function hijri(y: number, m: number, d: number, adjust = 0): HijriDate {
  const t = new Date(Date.UTC(y, m - 1, d + adjust));
  const f = umalquraFormat();
  if (f) {
    const parts = f.formatToParts(t);
    const get = (type: string) => parseInt(parts.find((p) => p.type === type)?.value ?? '', 10);
    const out = { day: get('day'), month: get('month'), year: get('year') || get('relatedYear') };
    if (out.day && out.month && out.year) return { ...out, source: 'umalqura' };
  }
  return tabular(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}
