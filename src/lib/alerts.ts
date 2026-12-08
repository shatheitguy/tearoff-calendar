import type { Alarm } from './ics';
import { getLang, tr } from '../i18n';

export interface AlertOption {
  value: number | null; // minutes before the start; negative = after (all-day: from midnight)
  label: string;
}

// Same choices as Apple's Calendar.
export const TIMED_ALERTS: AlertOption[] = [
  { value: null, label: 'None' },
  { value: 0, label: 'At time of event' },
  { value: 5, label: '5 minutes before' },
  { value: 10, label: '10 minutes before' },
  { value: 15, label: '15 minutes before' },
  { value: 30, label: '30 minutes before' },
  { value: 60, label: '1 hour before' },
  { value: 120, label: '2 hours before' },
  { value: 1440, label: '1 day before' },
  { value: 2880, label: '2 days before' },
  { value: 10080, label: '1 week before' },
];

export const ALL_DAY_ALERTS: AlertOption[] = [
  { value: null, label: 'None' },
  { value: -540, label: 'On day of event (9 AM)' },
  { value: 900, label: '1 day before (9 AM)' },
  { value: 2340, label: '2 days before (9 AM)' },
  { value: 9540, label: '1 week before (9 AM)' },
];

function plural(n: number, unit: string) {
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

export function alarmLabel(a: Alarm | undefined, allDay: boolean): string {
  if (!a) return tr('None');
  if (a.at !== undefined) {
    const d = new Date(a.at);
    return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
  }
  const m = a.minutesBefore ?? 0;
  const known = (allDay ? ALL_DAY_ALERTS : TIMED_ALERTS).find((o) => o.value === m);
  if (known && !a.fromEnd) return tr(known.label);
  const abs = Math.abs(m);
  const amount = abs % 1440 === 0 && abs ? plural(abs / 1440, 'day') : abs % 60 === 0 && abs ? plural(abs / 60, 'hour') : plural(abs, 'minute');
  if (m === 0) return tr(a.fromEnd ? 'At end of event' : 'At time of event');
  if (getLang() !== 'en') return `${m > 0 ? '−' : '+'}${abs >= 1440 && abs % 1440 === 0 ? abs / 1440 + 'd' : abs % 60 === 0 ? abs / 60 + 'h' : abs + 'm'}`;
  return `${amount} ${m > 0 ? 'before' : 'after'}${a.fromEnd ? ' end' : ''}`;
}

/** When an alarm fires for one occurrence of an event. */
export function alarmTime(a: Alarm, start: Date, end: Date): number {
  if (a.at !== undefined) return a.at;
  return (a.fromEnd ? end : start).getTime() - (a.minutesBefore ?? 0) * 60000;
}
