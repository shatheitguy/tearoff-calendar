// Daily prayer times from the AlAdhan API (https://aladhan.com, free, no key, open source).
// One request per city/month, cached on the device, so the app works offline after that.
// Only the chosen city's coordinates are sent, never the phone's location.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { zonedToDate } from './ics';
import type { City } from './cities';

export const PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;
export type PrayerName = (typeof PRAYERS)[number];
export type DayPrayers = Record<PrayerName | 'Sunrise', Date>;

/** AlAdhan method ids, as listed by https://api.aladhan.com/v1/methods */
export const METHODS: { id: number; name: string }[] = [
  { id: 16, name: 'Dubai (UAE)' },
  { id: 1, name: 'University of Islamic Sciences, Karachi' },
  { id: 4, name: 'Umm Al-Qura, Makkah' },
  { id: 8, name: 'Gulf Region' },
  { id: 9, name: 'Kuwait' },
  { id: 10, name: 'Qatar' },
  { id: 3, name: 'Muslim World League' },
  { id: 2, name: 'ISNA (North America)' },
  { id: 5, name: 'Egyptian General Authority of Survey' },
  { id: 11, name: 'MUIS (Singapore)' },
  { id: 17, name: 'JAKIM (Malaysia)' },
  { id: 12, name: 'UOIF (France)' },
  { id: 15, name: 'Moonsighting Committee' },
];

/** The method commonly used by mosques in each country. */
export function autoMethod(country: string): number {
  const byCountry: Record<string, number> = {
    AE: 16, SA: 4, KW: 9, QA: 10, OM: 8, BH: 8,
    IN: 1, LK: 1, PK: 1, BD: 1,
    SG: 11, MY: 17, FR: 12, US: 2, CA: 2, GB: 15, AU: 3,
  };
  return byCountry[country] ?? 3;
}

const cacheKey = (c: City, method: number, school: number, y: number, m: number) => `calender:prayer:${c.id}:${method}:${school}:${y}-${m}`;
type MonthTimes = Record<number, Record<string, string>>; // day of month → { Fajr: "05:30", ... }

const inflight = new Map<string, Promise<MonthTimes | null>>();

async function month(c: City, method: number, school: number, y: number, m: number): Promise<MonthTimes | null> {
  const key = cacheKey(c, method, school, y, m);
  const cached = await AsyncStorage.getItem(key).catch(() => null);
  if (cached) return JSON.parse(cached);
  if (inflight.has(key)) return inflight.get(key)!;
  const p = (async () => {
    const url =
      `https://api.aladhan.com/v1/calendar/${y}/${m}?latitude=${c.lat}&longitude=${c.lon}` +
      `&method=${method}&school=${school}&timezonestring=${encodeURIComponent(c.tz)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`AlAdhan ${res.status}`);
    const json = await res.json();
    const out: MonthTimes = {};
    for (const day of json.data as { timings: Record<string, string>; date: { gregorian: { day: string } } }[]) {
      const t: Record<string, string> = {};
      for (const k of [...PRAYERS, 'Sunrise']) t[k] = String(day.timings[k]).slice(0, 5); // "05:30 (+04)" → "05:30"
      out[parseInt(day.date.gregorian.day, 10)] = t;
    }
    await AsyncStorage.setItem(key, JSON.stringify(out)).catch(() => {});
    return out;
  })()
    .catch(() => null)
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

/** Prayer times for the civil date y-m-d (1-based month) in the city's zone, or null when offline and not cached. */
export async function prayerTimes(c: City, method: number, school: number, y: number, m: number, d: number): Promise<DayPrayers | null> {
  const mt = await month(c, method, school, y, m);
  const t = mt?.[d];
  if (!t) return null;
  const at = (hhmm: string) => {
    const [h, mi] = hhmm.split(':').map(Number);
    return zonedToDate(y, m, d, h, mi, 0, c.tz);
  };
  const out = {} as DayPrayers;
  for (const k of [...PRAYERS, 'Sunrise'] as const) out[k] = at(t[k]);
  return out;
}
