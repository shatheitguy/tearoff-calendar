// Places for sunrise/sunset and the Tamil calendar. Times are shown in the city's own zone.

import { tzOffsetMs } from './ics';

export interface City { id: string; name: string; lat: number; lon: number; tz: string; country: string }

export const CITIES: City[] = [
  { id: 'chennai', name: 'Chennai', lat: 13.0827, lon: 80.2707, tz: 'Asia/Kolkata', country: 'IN' },
  { id: 'madurai', name: 'Madurai', lat: 9.9252, lon: 78.1198, tz: 'Asia/Kolkata', country: 'IN' },
  { id: 'coimbatore', name: 'Coimbatore', lat: 11.0168, lon: 76.9558, tz: 'Asia/Kolkata', country: 'IN' },
  { id: 'trichy', name: 'Tiruchirappalli', lat: 10.7905, lon: 78.7047, tz: 'Asia/Kolkata', country: 'IN' },
  { id: 'bengaluru', name: 'Bengaluru', lat: 12.9716, lon: 77.5946, tz: 'Asia/Kolkata', country: 'IN' },
  { id: 'mumbai', name: 'Mumbai', lat: 19.076, lon: 72.8777, tz: 'Asia/Kolkata', country: 'IN' },
  { id: 'delhi', name: 'New Delhi', lat: 28.6139, lon: 77.209, tz: 'Asia/Kolkata', country: 'IN' },
  { id: 'colombo', name: 'Colombo', lat: 6.9271, lon: 79.8612, tz: 'Asia/Colombo', country: 'LK' },
  { id: 'jaffna', name: 'Jaffna', lat: 9.6615, lon: 80.0255, tz: 'Asia/Colombo', country: 'LK' },
  { id: 'dubai', name: 'Dubai', lat: 25.2048, lon: 55.2708, tz: 'Asia/Dubai', country: 'AE' },
  { id: 'abudhabi', name: 'Abu Dhabi', lat: 24.4539, lon: 54.3773, tz: 'Asia/Dubai', country: 'AE' },
  { id: 'sharjah', name: 'Sharjah', lat: 25.3463, lon: 55.4209, tz: 'Asia/Dubai', country: 'AE' },
  { id: 'doha', name: 'Doha', lat: 25.2854, lon: 51.531, tz: 'Asia/Qatar', country: 'QA' },
  { id: 'riyadh', name: 'Riyadh', lat: 24.7136, lon: 46.6753, tz: 'Asia/Riyadh', country: 'SA' },
  { id: 'muscat', name: 'Muscat', lat: 23.588, lon: 58.3829, tz: 'Asia/Muscat', country: 'OM' },
  { id: 'manama', name: 'Manama', lat: 26.2285, lon: 50.586, tz: 'Asia/Bahrain', country: 'BH' },
  { id: 'kuwait', name: 'Kuwait City', lat: 29.3759, lon: 47.9774, tz: 'Asia/Kuwait', country: 'KW' },
  { id: 'singapore', name: 'Singapore', lat: 1.3521, lon: 103.8198, tz: 'Asia/Singapore', country: 'SG' },
  { id: 'kualalumpur', name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869, tz: 'Asia/Kuala_Lumpur', country: 'MY' },
  { id: 'london', name: 'London', lat: 51.5074, lon: -0.1278, tz: 'Europe/London', country: 'GB' },
  { id: 'paris', name: 'Paris', lat: 48.8566, lon: 2.3522, tz: 'Europe/Paris', country: 'FR' },
  { id: 'toronto', name: 'Toronto', lat: 43.6532, lon: -79.3832, tz: 'America/Toronto', country: 'CA' },
  { id: 'newyork', name: 'New York', lat: 40.7128, lon: -74.006, tz: 'America/New_York', country: 'US' },
  { id: 'sydney', name: 'Sydney', lat: -33.8688, lon: 151.2093, tz: 'Australia/Sydney', country: 'AU' },
];

/** The device's current time zone (IANA name), or '' if the platform can't tell. */
export function systemZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  } catch {
    return '';
  }
}

// IANA zone → the listed city for it (old and alias names included).
const BY_ZONE: Record<string, string> = {
  'Asia/Kolkata': 'chennai', 'Asia/Calcutta': 'chennai', 'Asia/Colombo': 'colombo',
  'Asia/Dubai': 'dubai', 'Asia/Qatar': 'doha', 'Asia/Riyadh': 'riyadh', 'Asia/Muscat': 'muscat',
  'Asia/Kuwait': 'kuwait', 'Asia/Bahrain': 'manama', 'Asia/Singapore': 'singapore', 'Singapore': 'singapore',
  'Asia/Kuala_Lumpur': 'kualalumpur', 'Asia/Kuching': 'kualalumpur', 'Europe/London': 'london', 'GB': 'london',
  'Europe/Paris': 'paris', 'America/Toronto': 'toronto', 'America/Montreal': 'toronto',
  'America/New_York': 'newyork', 'US/Eastern': 'newyork', 'Australia/Sydney': 'sydney', 'Australia/Melbourne': 'sydney',
  'Australia/Canberra': 'sydney',
};

const autoCache = new Map<string, City>();
/**
 * The city for "Automatic": the listed city for the device's zone; for any other zone, a city
 * named after the zone that keeps the device's own zone (so every time shown is local), at the
 * longitude its offset implies and the latitude of the listed city nearest in offset. No country: only the
 * festivals shown everywhere, no national days.
 */
export function autoCity(tz = systemZone()): City {
  const hit = autoCache.get(tz);
  if (hit) return hit;
  let city: City;
  if (BY_ZONE[tz]) city = cityById(BY_ZONE[tz]);
  else if (!tz) city = cityById('chennai');
  else {
    const now = Date.now();
    const off = tzOffsetMs(now, tz);
    const near =
      off == null
        ? cityById('chennai')
        : CITIES.reduce((b, x) => (Math.abs((tzOffsetMs(now, x.tz) ?? 0) - off) < Math.abs((tzOffsetMs(now, b.tz) ?? 0) - off) ? x : b));
    // longitude from the zone's standard offset (15° an hour) keeps sunrise and sunset close to local;
    // latitude from the nearest listed city
    const jan = tzOffsetMs(Date.UTC(new Date().getUTCFullYear(), 0, 1), tz) ?? off ?? 0;
    const jul = tzOffsetMs(Date.UTC(new Date().getUTCFullYear(), 6, 1), tz) ?? off ?? 0;
    const lon = Math.max(-180, Math.min(180, (Math.min(jan, jul) / 3600000) * 15));
    city = { ...near, id: `system:${tz}`, name: tz.split('/').pop()!.replace(/_/g, ' '), lon, tz, country: '' };
  }
  autoCache.set(tz, city);
  return city;
}

/** Kept for older callers: the id of the automatic city. */
export const defaultCityId = (): string => autoCity().id;

export const cityById = (id: string) => CITIES.find((c) => c.id === id) ?? CITIES[0];
