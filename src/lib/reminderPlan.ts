// Pure reminder planning (no native modules) so it can be unit-tested.
import type { EventItem } from '../store';
import { alarmTime } from './alerts';
import { shownTitle } from './kinds';
import { addDays, DAY_MS, fmtDateMed, fmtTime, sameDay, WEEKDAYS } from './dates';
import { tr } from '../i18n';

export const REMINDER_DAYS = 14;

function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

export function whenText(e: EventItem, fire: Date): string {
  const day = sameDay(e.start, fire)
    ? tr('Today')
    : sameDay(e.start, addDays(fire, 1))
      ? tr('Tomorrow')
      : e.start.getTime() - fire.getTime() < 6 * DAY_MS
        ? WEEKDAYS[e.start.getDay()]
        : fmtDateMed(e.start);
  const time = e.allDay ? tr('all-day') : `${fmtTime(e.start)} – ${fmtTime(e.end)}`;
  return `${day}, ${time}${e.location ? ` · ${e.location}` : ''}`;
}

export interface PlannedReminder {
  id: string;
  fireAt: number;
  title: string;
  body: string;
  href: string;
  instanceTime: number;
}

/** Work out which notifications should be pending right now. Pure: easy to test. */
export function planReminders(events: EventItem[], now: number, include: (e: EventItem) => boolean, maxPending: number): PlannedReminder[] {
  const horizon = now + REMINDER_DAYS * DAY_MS;
  const out: PlannedReminder[] = [];
  for (const e of events) {
    if (!include(e)) continue;
    const seen = new Set<number>();
    for (const a of e.alarms) {
      const fireAt = alarmTime(a, e.start, e.end);
      if (fireAt <= now || fireAt > horizon || seen.has(fireAt)) continue;
      seen.add(fireAt);
      const body = whenText(e, new Date(fireAt));
      out.push({
        id: 'r' + hash(`${e.href}|${e.instanceTime}|${fireAt}|${e.title}|${body}`),
        fireAt, title: shownTitle(e), body, href: e.href, instanceTime: e.instanceTime,
      });
    }
  }
  return out.sort((a, b) => a.fireAt - b.fireAt).slice(0, maxPending);
}

