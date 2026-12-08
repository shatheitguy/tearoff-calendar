// iCalendar (RFC 5545) parsing, recurrence expansion and generation —
// just the parts a calendar app needs to read and write iCloud events.

import { addDays } from './dates';

export type Freq = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
export type Repeat = 'NONE' | Freq | 'CUSTOM';

export interface RRule {
  freq: Freq;
  interval: number;
  count?: number;
  until?: Date;
  byDay?: { n: number; wd: number }[];
  byMonthDay?: number[];
  byMonth?: number[];
}

/** What an entry is. Stored as a CATEGORIES value so other calendar apps can show it too. */
export type EventKind = 'event' | 'reminder' | 'birthday' | 'note';
const KIND_CATEGORY: Record<Exclude<EventKind, 'event'>, string> = { reminder: 'Reminder', birthday: 'Birthday', note: 'Note' };
export function kindOf(categories: string[]): EventKind {
  const c = categories.map((x) => x.trim().toLowerCase());
  if (c.some((x) => x === 'birthday' || x === 'birthdays' || x === 'anniversary')) return 'birthday';
  if (c.some((x) => x === 'reminder' || x === 'reminders' || x === 'task')) return 'reminder';
  if (c.some((x) => x === 'note' || x === 'notes')) return 'note';
  return 'event';
}

export interface VEvent {
  uid: string;
  summary: string;
  location: string;
  description: string;
  url: string;
  start: Date;
  end: Date; // exclusive (for all-day: midnight after the last day)
  allDay: boolean;
  rruleRaw?: string;
  rrule?: RRule;
  exdates: number[];
  recurrenceId?: number;
  status?: string;
  alarms: Alarm[];
  kind: EventKind;
}

/**
 * A reminder. `minutesBefore` is relative to the start (negative = after it,
 * e.g. -540 is "9 AM on the day" for all-day events); `at` is an absolute time.
 */
export interface Alarm {
  minutesBefore?: number;
  fromEnd?: boolean;
  at?: number;
}

export interface EventDraft {
  title: string;
  location: string;
  notes: string;
  url: string;
  start: Date;
  end: Date; // exclusive, same convention as VEvent
  allDay: boolean;
  repeat: Repeat;
  rruleRaw?: string; // kept when repeat === 'CUSTOM'
  /** undefined = keep the event's existing alerts; null = no alert; number = minutes before start. */
  alert?: number | null;
  /** undefined = keep the event's categories. */
  kind?: EventKind;
}

interface Prop {
  name: string;
  params: Record<string, string>;
  value: string;
}

// ---------------------------------------------------------------- parsing

export const unfold = (text: string) =>
  text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n[ \t]/g, '');

export function parseProp(line: string): Prop | null {
  let inQ = false;
  let idx = -1;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') inQ = !inQ;
    else if (c === ':' && !inQ) {
      idx = i;
      break;
    }
  }
  if (idx < 0) return null;
  const parts = line.slice(0, idx).split(';');
  const params: Record<string, string> = {};
  for (const p of parts.slice(1)) {
    const eq = p.indexOf('=');
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '');
  }
  return { name: parts[0].toUpperCase(), params, value: line.slice(idx + 1) };
}

const propName = (line: string) => line.split(/[;:]/)[0].toUpperCase();

export const unescapeText = (v: string) => v.replace(/\\([\\;,nN])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c));
export const escapeText = (v: string) =>
  v.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

// Time zones: convert a wall-clock time in an IANA zone to an instant using Intl.
const fmtCache: Record<string, Intl.DateTimeFormat | null> = {};
export function tzOffsetMs(utcMs: number, tz: string): number | null {
  try {
    let f = fmtCache[tz];
    if (f === undefined) {
      f = new Intl.DateTimeFormat('en-US', {
        timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
        hour: 'numeric', minute: 'numeric', second: 'numeric',
      });
      fmtCache[tz] = f;
    }
    if (!f) return null;
    const parts = f.formatToParts(new Date(utcMs));
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'));
    return Number.isFinite(asUtc) ? asUtc - utcMs : null;
  } catch {
    fmtCache[tz] = null; // unknown zone (e.g. a Windows zone name): fall back to device local time
    return null;
  }
}

export function zonedToDate(y: number, mo: number, d: number, h: number, mi: number, s: number, tz: string): Date {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  const off1 = tzOffsetMs(guess, tz);
  if (off1 === null) return new Date(y, mo - 1, d, h, mi, s);
  let t = guess - off1;
  const off2 = tzOffsetMs(t, tz);
  if (off2 !== null && off2 !== off1) t = guess - off2;
  return new Date(t);
}

export function parseDate(value: string, params: Record<string, string>): { date: Date; allDay: boolean } | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  if (!m[4] || params.VALUE === 'DATE') return { date: new Date(y, mo - 1, d), allDay: true };
  const h = +m[4], mi = +m[5], s = +m[6];
  if (m[7]) return { date: new Date(Date.UTC(y, mo - 1, d, h, mi, s)), allDay: false };
  if (params.TZID) return { date: zonedToDate(y, mo, d, h, mi, s, params.TZID), allDay: false };
  return { date: new Date(y, mo - 1, d, h, mi, s), allDay: false };
}

function parseDuration(v: string): number | null {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v.trim());
  if (!m) return null;
  const ms = ((+(m[2] || 0) * 7 + +(m[3] || 0)) * 86400 + +(m[4] || 0) * 3600 + +(m[5] || 0) * 60 + +(m[6] || 0)) * 1000;
  return m[1] === '-' ? -ms : ms;
}

const WD = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

export function parseRRule(raw: string): RRule | undefined {
  const kv: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const [k, v] = part.split('=');
    if (k && v) kv[k.toUpperCase()] = v;
  }
  const freq = kv.FREQ as Freq;
  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(freq)) return undefined;
  const nums = (s?: string) => (s ? s.split(',').map(Number).filter((n) => Number.isFinite(n) && n !== 0) : undefined);
  return {
    freq,
    interval: Math.max(1, Number(kv.INTERVAL) || 1),
    count: kv.COUNT ? Number(kv.COUNT) : undefined,
    until: kv.UNTIL ? parseDate(kv.UNTIL, {})?.date : undefined,
    byDay: kv.BYDAY
      ? kv.BYDAY.split(',').flatMap((s) => {
          const m = /^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/i.exec(s.trim());
          return m ? [{ n: m[1] ? Number(m[1]) : 0, wd: WD.indexOf(m[2].toUpperCase()) }] : [];
        })
      : undefined,
    byMonthDay: nums(kv.BYMONTHDAY),
    byMonth: nums(kv.BYMONTH),
  };
}

function buildEvent(props: Prop[]): VEvent | null {
  const get = (n: string) => props.find((p) => p.name === n);
  const dtstart = get('DTSTART');
  if (!dtstart) return null;
  const s = parseDate(dtstart.value, dtstart.params);
  if (!s) return null;
  let end: Date | undefined;
  const dtend = get('DTEND');
  const dur = get('DURATION');
  if (dtend) end = parseDate(dtend.value, dtend.params)?.date;
  else if (dur) {
    const ms = parseDuration(dur.value);
    if (ms !== null) end = s.allDay ? addDays(s.date, Math.round(ms / 86400000)) : new Date(s.date.getTime() + ms);
  }
  if (!end) end = s.allDay ? addDays(s.date, 1) : s.date;
  if (s.allDay && end <= s.date) end = addDays(s.date, 1);

  const exdates: number[] = [];
  for (const p of props.filter((x) => x.name === 'EXDATE')) {
    for (const v of p.value.split(',')) {
      const d = parseDate(v, p.params);
      if (d) exdates.push(d.date.getTime());
    }
  }
  const rid = get('RECURRENCE-ID');
  const rruleRaw = get('RRULE')?.value;
  const text = (n: string) => unescapeText(get(n)?.value ?? '');
  return {
    uid: get('UID')?.value ?? '',
    summary: text('SUMMARY'),
    location: text('LOCATION'),
    description: text('DESCRIPTION'),
    url: get('URL')?.value ?? '',
    start: s.date,
    end,
    allDay: s.allDay,
    rruleRaw,
    rrule: rruleRaw ? parseRRule(rruleRaw) : undefined,
    exdates,
    recurrenceId: rid ? parseDate(rid.value, rid.params)?.date.getTime() : undefined,
    status: get('STATUS')?.value?.toUpperCase(),
    alarms: [],
    kind: kindOf(props.filter((x) => x.name === 'CATEGORIES').flatMap((x) => x.value.split(',')).map(unescapeText)),
  };
}

/** Read one VALARM's TRIGGER. Returns null for alarms we shouldn't fire (ACTION:NONE etc.). */
function parseAlarm(props: Prop[]): Alarm | null {
  const action = props.find((p) => p.name === 'ACTION')?.value.toUpperCase();
  if (action && action !== 'DISPLAY' && action !== 'AUDIO' && action !== 'EMAIL') return null;
  const trig = props.find((p) => p.name === 'TRIGGER');
  if (!trig) return null;
  if (trig.params.VALUE === 'DATE-TIME') {
    const d = parseDate(trig.value, trig.params);
    return d ? { at: d.date.getTime() } : null;
  }
  const ms = parseDuration(trig.value);
  if (ms === null) return null;
  return { minutesBefore: Math.round(-ms / 60000), fromEnd: trig.params.RELATED === 'END' };
}

/** Parse every VEVENT in an iCalendar object (master + recurrence overrides). */
export function parseCalendar(ics: string): VEvent[] {
  const events: VEvent[] = [];
  let cur: Prop[] | null = null;
  let alarms: Alarm[] = [];
  let alarm: Prop[] | null = null; // props of a VALARM directly inside the VEVENT
  let depth = 0;
  for (const line of unfold(ics).split('\n')) {
    if (!line.trim()) continue;
    const upper = line.trim().toUpperCase();
    if (upper === 'BEGIN:VEVENT' && !cur) {
      cur = [];
      alarms = [];
      depth = 0;
      continue;
    }
    if (!cur) continue;
    if (upper.startsWith('BEGIN:')) {
      depth++;
      if (depth === 1 && upper === 'BEGIN:VALARM') alarm = [];
    } else if (upper.startsWith('END:')) {
      if (depth > 0) {
        if (depth === 1 && alarm) {
          const a = parseAlarm(alarm);
          if (a) alarms.push(a);
          alarm = null;
        }
        depth--;
      } else if (upper === 'END:VEVENT') {
        const ev = buildEvent(cur);
        if (ev) events.push({ ...ev, alarms });
        cur = null;
      }
    } else {
      const p = parseProp(line);
      if (!p) continue;
      if (depth === 0) cur.push(p);
      else if (depth === 1 && alarm) alarm.push(p);
    }
  }
  return events;
}

// ---------------------------------------------------------------- recurrence

function monthDays(y: number, mo: number, r: RRule, start: Date): number[] {
  const dim = new Date(y, mo + 1, 0).getDate();
  if (r.byMonthDay) return r.byMonthDay.map((d) => (d < 0 ? dim + d + 1 : d)).filter((d) => d >= 1 && d <= dim);
  if (r.byDay) {
    const res = new Set<number>();
    for (const b of r.byDay) {
      const list: number[] = [];
      for (let d = 1; d <= dim; d++) if (new Date(y, mo, d).getDay() === b.wd) list.push(d);
      if (b.n === 0) list.forEach((d) => res.add(d));
      else {
        const d = b.n > 0 ? list[b.n - 1] : list[list.length + b.n];
        if (d) res.add(d);
      }
    }
    return [...res];
  }
  return start.getDate() <= dim ? [start.getDate()] : [];
}

/** Occurrence start times of a recurring event, in order, up to `to` (exclusive). */
export function* iterateRule(start: Date, r: RRule, to: Date): Generator<Date> {
  let count = 0;
  const H = start.getHours(), M = start.getMinutes(), S = start.getSeconds();
  const at = (y: number, mo: number, d: number) => new Date(y, mo, d, H, M, S);
  const sy = start.getFullYear(), sm = start.getMonth(), sd = start.getDate();
  for (let i = 0; i < 20000; i++) {
    let cands: Date[] = [];
    if (r.freq === 'DAILY') {
      const d = at(sy, sm, sd + i * r.interval);
      const okDay = !r.byDay || r.byDay.some((b) => b.wd === d.getDay());
      const okMonth = !r.byMonth || r.byMonth.includes(d.getMonth() + 1);
      if (okDay && okMonth) cands = [d];
    } else if (r.freq === 'WEEKLY') {
      const ws = sd - start.getDay() + i * 7 * r.interval;
      const days = r.byDay?.length ? r.byDay.map((b) => b.wd) : [start.getDay()];
      cands = days.map((wd) => at(sy, sm, ws + wd));
    } else if (r.freq === 'MONTHLY') {
      const base = new Date(sy, sm + i * r.interval, 1);
      cands = monthDays(base.getFullYear(), base.getMonth(), r, start).map((d) => at(base.getFullYear(), base.getMonth(), d));
    } else {
      const y = sy + i * r.interval;
      const months = r.byMonth ? r.byMonth.map((m) => m - 1) : [sm];
      for (const mo of months) cands.push(...monthDays(y, mo, r, start).map((d) => at(y, mo, d)));
    }
    cands.sort((a, b) => a.getTime() - b.getTime());
    for (const c of cands) {
      if (c < start) continue;
      if (r.until && c > r.until) return;
      if (r.count && count >= r.count) return;
      count++;
      if (c >= to) return;
      yield c;
    }
  }
}

export interface Occurrence {
  start: Date;
  end: Date;
  ev: VEvent;
  /** Identifies this instance inside its series (RECURRENCE-ID value). */
  instanceTime: number;
  recurring: boolean;
}

/** Expand masters + overrides of one iCalendar object into instances overlapping [from, to). */
export function expandEvents(events: VEvent[], from: Date, to: Date): Occurrence[] {
  const out: Occurrence[] = [];
  const overrides = events.filter((e) => e.recurrenceId !== undefined);
  const overridden = new Set(overrides.map((o) => o.recurrenceId!));
  for (const m of events) {
    if (m.recurrenceId !== undefined || m.status === 'CANCELLED') continue;
    const durMs = m.end.getTime() - m.start.getTime();
    const durDays = Math.round(durMs / 86400000);
    if (!m.rrule) {
      if (m.end > from && m.start < to) out.push({ start: m.start, end: m.end, ev: m, instanceTime: m.start.getTime(), recurring: false });
      continue;
    }
    // Start iterating at the series start; long-lived series are bounded by iterateRule's cap.
    for (const s of iterateRule(m.start, m.rrule, to)) {
      const t = s.getTime();
      if (m.exdates.includes(t) || overridden.has(t)) continue;
      const e = m.allDay ? addDays(s, durDays) : new Date(t + durMs);
      if (e > from) out.push({ start: s, end: e, ev: m, instanceTime: t, recurring: true });
    }
  }
  for (const o of overrides) {
    if (o.status === 'CANCELLED') continue;
    if (o.end > from && o.start < to) out.push({ start: o.start, end: o.end, ev: o, instanceTime: o.recurrenceId!, recurring: true });
  }
  return out;
}

// ---------------------------------------------------------------- writing

const p2 = (n: number) => String(n).padStart(2, '0');
export const fmtUtc = (d: Date) =>
  `${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}T${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}${p2(d.getUTCSeconds())}Z`;
export const fmtDateOnly = (d: Date) => `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}`;

function fold(line: string): string {
  if (line.length <= 73) return line;
  const parts = [line.slice(0, 73)];
  for (let i = 73; i < line.length; i += 72) parts.push(' ' + line.slice(i, i + 72));
  return parts.join('\r\n');
}

export const newUid = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 10)}`.toUpperCase();

function draftLines(d: EventDraft, sequence: number): string[] {
  const now = fmtUtc(new Date());
  const lines = d.allDay
    ? [`DTSTART;VALUE=DATE:${fmtDateOnly(d.start)}`, `DTEND;VALUE=DATE:${fmtDateOnly(d.end)}`]
    : [`DTSTART:${fmtUtc(d.start)}`, `DTEND:${fmtUtc(d.end)}`];
  lines.push(`SUMMARY:${escapeText(d.title || 'New Event')}`);
  if (d.location) lines.push(`LOCATION:${escapeText(d.location)}`);
  if (d.notes) lines.push(`DESCRIPTION:${escapeText(d.notes)}`);
  if (d.url) lines.push(`URL:${d.url}`);
  if (d.kind && d.kind !== 'event') lines.push(`CATEGORIES:${KIND_CATEGORY[d.kind]}`);
  if (d.repeat === 'CUSTOM' && d.rruleRaw) lines.push(`RRULE:${d.rruleRaw}`);
  else if (d.repeat !== 'NONE' && d.repeat !== 'CUSTOM') lines.push(`RRULE:FREQ=${d.repeat}`);
  lines.push(`DTSTAMP:${now}`, `LAST-MODIFIED:${now}`, `SEQUENCE:${sequence}`);
  return lines;
}

const serialize = (lines: string[]) => lines.map(fold).join('\r\n') + '\r\n';

export function buildIcs(uid: string, d: EventDraft): string {
  return serialize([
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Calender//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', `UID:${uid}`, `CREATED:${fmtUtc(new Date())}`, ...draftLines(d, 0),
    ...(d.alert != null ? alarmLines(d.alert) : []),
    'END:VEVENT', 'END:VCALENDAR',
  ]);
}

/** "-PT15M", "-P1DT15H", "PT9H"… from minutes before the start (negative = after). */
export function fmtTrigger(minutesBefore: number): string {
  const m = Math.abs(minutesBefore);
  const days = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mi = m % 60;
  const time = h || mi ? `T${h ? `${h}H` : ''}${mi ? `${mi}M` : ''}` : '';
  const body = days || time ? `P${days ? `${days}D` : ''}${time}` : 'PT0S';
  return (minutesBefore > 0 ? '-' : '') + body;
}

const alarmLines = (minutesBefore: number) => [
  'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Reminder', `TRIGGER:${fmtTrigger(minutesBefore)}`, 'END:VALARM',
];

/** Replace the alerts of every VEVENT (series and its exceptions) with one alert, or none. */
function replaceAlarms(lines: string[], alert: number | null): string[] {
  const out: string[] = [];
  let inEvent = false;
  let depth = 0;
  let skipping = false;
  for (const l of lines) {
    const u = l.trim().toUpperCase();
    if (!inEvent) {
      if (u === 'BEGIN:VEVENT') {
        inEvent = true;
        depth = 0;
      }
      out.push(l);
      continue;
    }
    if (u.startsWith('BEGIN:')) {
      depth++;
      if (depth === 1 && u === 'BEGIN:VALARM') skipping = true;
    } else if (u.startsWith('END:')) {
      if (depth === 0 && u === 'END:VEVENT') {
        if (alert !== null) out.push(...alarmLines(alert));
        inEvent = false;
        out.push(l);
        continue;
      }
      depth--;
      if (skipping && depth === 0) {
        skipping = false;
        continue;
      }
    }
    if (!skipping) out.push(l);
  }
  return out;
}

interface Block { begin: number; end: number; isMaster: boolean; rid?: number }

/** Find top-level VEVENT blocks (line ranges) inside an unfolded iCalendar object. */
function veventBlocks(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let depth = 0;
  let cur: Block | null = null;
  lines.forEach((l, i) => {
    const u = l.trim().toUpperCase();
    if (u === 'BEGIN:VEVENT' && !cur) {
      cur = { begin: i, end: -1, isMaster: true };
      depth = 0;
    } else if (cur) {
      if (u.startsWith('BEGIN:')) depth++;
      else if (u.startsWith('END:')) {
        if (depth > 0) depth--;
        else if (u === 'END:VEVENT') {
          cur.end = i;
          blocks.push(cur);
          cur = null;
        }
      } else if (depth === 0 && propName(l) === 'RECURRENCE-ID') {
        cur.isMaster = false;
        const p = parseProp(l);
        cur.rid = p ? parseDate(p.value, p.params)?.date.getTime() : undefined;
      }
    }
  });
  return blocks;
}

const REPLACED = new Set(['SUMMARY', 'LOCATION', 'DESCRIPTION', 'URL', 'DTSTART', 'DTEND', 'DURATION', 'DTSTAMP', 'LAST-MODIFIED', 'SEQUENCE', 'RRULE']);

/**
 * Apply an edit to the series master of an existing iCalendar object, keeping
 * everything we don't edit (alarms, attendees, overrides, X- props) intact.
 */
export function patchIcs(raw: string, d: EventDraft, uid?: string): string {
  let lines = unfold(raw).split('\n').filter((l) => l.trim().length);
  if (uid) lines = lines.map((l) => (propName(l) === 'UID' ? `UID:${uid}` : l));
  if (d.alert !== undefined) lines = replaceAlarms(lines, d.alert);
  const master = veventBlocks(lines).find((b) => b.isMaster);
  if (!master) return buildIcs(uid ?? newUid(), d);
  const body = lines.slice(master.begin + 1, master.end);
  let seq = 0;
  let depth = 0;
  const kept: string[] = [];
  for (const l of body) {
    const u = l.trim().toUpperCase();
    if (u.startsWith('BEGIN:')) depth++;
    if (depth === 0) {
      const n = propName(l);
      if (n === 'SEQUENCE') seq = Number(parseProp(l)?.value) || 0;
      // A series turned into a single event drops its exceptions too.
      if (REPLACED.has(n) || (n === 'CATEGORIES' && d.kind !== undefined) || (d.repeat === 'NONE' && (n === 'EXDATE' || n === 'RDATE'))) continue;
    }
    if (u.startsWith('END:')) depth--;
    kept.push(l);
  }
  const out = [...lines.slice(0, master.begin + 1), ...draftLines(d, seq + 1), ...kept, ...lines.slice(master.end)];
  return serialize(out);
}

/** Remove one instance from a series: add EXDATE to the master and drop any override for it. */
export function addExdate(raw: string, instanceTime: number, allDay: boolean): string {
  const lines = unfold(raw).split('\n').filter((l) => l.trim().length);
  const blocks = veventBlocks(lines);
  const master = blocks.find((b) => b.isMaster);
  if (!master) return raw;
  const t = new Date(instanceTime);
  const ex = allDay ? `EXDATE;VALUE=DATE:${fmtDateOnly(t)}` : `EXDATE:${fmtUtc(t)}`;
  const drop = new Set<number>();
  for (const b of blocks) if (!b.isMaster && b.rid === instanceTime) for (let i = b.begin; i <= b.end; i++) drop.add(i);
  const out: string[] = [];
  lines.forEach((l, i) => {
    if (drop.has(i)) return;
    if (i === master.end) out.push(ex);
    out.push(l);
  });
  return serialize(out);
}
