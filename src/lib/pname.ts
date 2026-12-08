// A proper name (panchangam, holiday, Hijri month, prayer) in the UI language only.
import { getLang } from '../i18n';
import { NAMES } from './names';


export function pname(n: { en: string; ta?: string; ar?: string }): string {
  const l = getLang();
  if (l === 'en') return n.en;
  if (l === 'ta' && n.ta) return n.ta;
  if (l === 'ar' && n.ar) return n.ar;
  return NAMES[l][n.en] ?? n.en;
}

// Tamil month names that are also nakshatra names, written as the month.
const MONTH: Record<string, Partial<Record<string, string>>> = {
  Chithirai: { hi: 'चित्तिरै' },
  Karthigai: { hi: 'कार्तिगै' },
};
/** A Tamil month name in the UI language. */
export function monthName(n: { en: string; ta: string }): string {
  return MONTH[n.en]?.[getLang()] ?? pname(n);
}
