import type { EventItem } from '../store';

const MARK = { event: '', reminder: '🔔 ', birthday: '🎂 ', note: '📝 ' } as const;

/** Age on this birthday, when the birth year is known. */
export function birthdayAge(e: Pick<EventItem, 'kind' | 'start' | 'seriesStart'>): number | null {
  if (e.kind !== 'birthday') return null;
  const born = e.seriesStart.getFullYear();
  const age = e.start.getFullYear() - born;
  return born > 1900 && age > 0 && age < 130 ? age : null;
}

/** The title as shown in the calendar: a mark for reminders, birthdays and notes, and the age on birthdays. */
export function shownTitle(e: Pick<EventItem, 'kind' | 'title' | 'start' | 'seriesStart'>): string {
  const age = birthdayAge(e);
  return (MARK[e.kind] ?? '') + e.title + (age ? ` · ${age}` : '');
}
