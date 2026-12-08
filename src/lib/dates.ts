import { getLang, loc, tr } from '../i18n';

// Month and weekday names in the current UI language. These are live views over the
// locale tables, so `MONTHS[i]` always reads the language that is active right now.
const live = (pick: () => string[]) => new Proxy([] as string[], { get: (_, k) => (pick() as any)[k], has: (_, k) => k in pick() });
export const MONTHS = live(() => loc().months);
export const MONTHS_SHORT = live(() => (getLang() === 'en' ? loc().months.map((m) => m.slice(0, 3)) : loc().months));
export const WEEKDAYS = live(() => loc().weekdays);
export const WEEKDAY_LETTERS = live(() => loc().letters);
/** Short weekday names for wide headers ("Sun"; full names in Tamil/Arabic, which have no standard abbreviations). */
export const WEEKDAYS_SHORT = live(() => (getLang() === 'en' ? loc().weekdays.map((w) => w.slice(0, 3)) : loc().letters));

export const DAY_MS = 86400000;

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
export const addDays = (d: Date, n: number) => {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
};
export const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1);
export const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
export const sameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
export const startOfWeek = (d: Date) => addDays(startOfDay(d), -d.getDay());

/** Weeks (Sunday-first) needed to show a month; 4–6 rows like iOS. */
export function monthWeeks(year: number, month: number): Date[][] {
  const first = new Date(year, month, 1);
  let cursor = addDays(first, -first.getDay());
  const weeks: Date[][] = [];
  do {
    const week: Date[] = [];
    for (let i = 0; i < 7; i++) week.push(addDays(cursor, i));
    weeks.push(week);
    cursor = addDays(cursor, 7);
  } while (cursor.getMonth() === month && cursor.getFullYear() === year);
  return weeks;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function fmtTime(d: Date): string {
  const h = d.getHours();
  return `${h % 12 || 12}:${pad(d.getMinutes())} ${h < 12 ? loc().am : loc().pm}`;
}
export const fmtHour = (h: number) => (h === 0 || h === 24 ? `12 ${loc().am}` : h === 12 ? tr('Noon') : h < 12 ? `${h} ${loc().am}` : `${h - 12} ${loc().pm}`);
export const fmtDateLong = (d: Date) =>
  getLang() === 'en'
    ? `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`
    : `${WEEKDAYS[d.getDay()]}، ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`.replace('،', getLang() === 'ar' ? '،' : ',');
export const fmtDateMed = (d: Date) =>
  getLang() === 'en' ? `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
export const fmtDayHeader = (d: Date) =>
  getLang() === 'en' ? `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}` : `${WEEKDAYS[d.getDay()]}${getLang() === 'ar' ? '،' : ','} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const isoTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

export function fmtAgo(ms?: number): string {
  if (!ms) return tr('Never synced');
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return tr('Updated just now');
  if (s < 3600) return tr('Updated {n} min ago', { n: Math.round(s / 60) });
  if (s < 86400) return tr('Updated {n} hr ago', { n: Math.round(s / 3600) });
  return tr('Updated {d}', { d: fmtDateMed(new Date(ms)) });
}
