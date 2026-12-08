// Import and export of whole .ics calendars (files, links, other apps).
import { newUid, unfold } from './ics';

export interface SplitEvent {
  uid: string;
  ics: string;
}
export interface SplitCalendar {
  name?: string;
  color?: string;
  events: SplitEvent[];
}

interface Block {
  kind: string;
  lines: string[];
}

/** Top-level components of every VCALENDAR in the text, and the calendar's own properties. */
function components(text: string): { props: string[]; blocks: Block[] } {
  const props: string[] = [];
  const blocks: Block[] = [];
  let cur: Block | null = null;
  let depth = 0; // 0 = outside, 1 = in VCALENDAR, 2+ = in a component
  for (const raw of unfold(text.replace(/^﻿/, '')).split('\n')) {
    const line = raw.replace(/\s+$/, '');
    if (!line) continue;
    const u = line.toUpperCase();
    if (u.startsWith('BEGIN:')) {
      depth++;
      if (depth === 2) cur = { kind: u.slice(6), lines: [] };
      if (cur) cur.lines.push(line);
      continue;
    }
    if (u.startsWith('END:')) {
      if (cur) cur.lines.push(line);
      if (depth === 2 && cur) {
        blocks.push(cur);
        cur = null;
      }
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (cur) cur.lines.push(line);
    else if (depth === 1) props.push(line);
  }
  return { props, blocks };
}

const value = (lines: string[], name: string) => {
  const re = new RegExp(`^${name}(;[^:]*)?:`, 'i');
  const l = lines.find((x) => re.test(x));
  return l ? l.slice(l.indexOf(':', name.length) + 1).trim() : undefined;
};

/** The block's own UID (not one inside a VALARM). */
const uidOf = (b: Block) => {
  let depth = 0;
  for (const l of b.lines) {
    const u = l.toUpperCase();
    if (u.startsWith('BEGIN:')) depth++;
    else if (u.startsWith('END:')) depth--;
    else if (depth === 1 && /^UID[;:]/i.test(l)) return l.slice(l.indexOf(':') + 1).trim();
  }
  return undefined;
};

const tzidOf = (b: Block) => value(b.lines, 'TZID');
const tzRefs = (lines: string[]) => {
  const out = new Set<string>();
  for (const l of lines) {
    const m = /;TZID=("?)([^";:]+)\1/i.exec(l.slice(0, l.indexOf(':') + 1));
    if (m) out.add(m[2]);
  }
  return out;
};

const wrap = (body: string[], extra: string[] = []) =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Calender//EN', 'CALSCALE:GREGORIAN', ...extra, ...body, 'END:VCALENDAR'].join('\r\n') + '\r\n';

const cleanColor = (c?: string) => {
  const m = c && /#([0-9a-f]{6})/i.exec(c);
  return m ? '#' + m[1].toUpperCase() : undefined;
};

/**
 * Splits a calendar file into one resource per event UID (a series together with its
 * changed instances), each with the time zones it refers to.
 */
export function splitIcs(text: string): SplitCalendar {
  const { props, blocks } = components(text);
  const zones = new Map<string, Block>();
  for (const b of blocks) if (b.kind === 'VTIMEZONE') {
    const id = tzidOf(b);
    if (id) zones.set(id, b);
  }
  const byUid = new Map<string, Block[]>();
  for (const b of blocks) {
    if (b.kind !== 'VEVENT') continue;
    let uid = uidOf(b);
    if (!uid) {
      uid = newUid();
      b.lines.splice(1, 0, `UID:${uid}`);
    }
    const list = byUid.get(uid) ?? [];
    list.push(b);
    byUid.set(uid, list);
  }
  const events: SplitEvent[] = [];
  for (const [uid, list] of byUid) {
    const lines = list.flatMap((b) => b.lines);
    const tz = [...tzRefs(lines)].flatMap((id) => zones.get(id)?.lines ?? []);
    events.push({ uid, ics: wrap([...tz, ...lines]) });
  }
  return {
    name: value(props, 'X-WR-CALNAME') ?? value(props, 'NAME'),
    color: cleanColor(value(props, 'X-APPLE-CALENDAR-COLOR') ?? value(props, 'COLOR')),
    events,
  };
}

/** One calendar file holding every event of the given resources. */
export function mergeIcs(resources: string[], name?: string): string {
  const zones = new Map<string, string[]>();
  const body: string[] = [];
  for (const ics of resources) {
    for (const b of components(ics).blocks) {
      if (b.kind === 'VTIMEZONE') {
        const id = tzidOf(b);
        if (id && !zones.has(id)) zones.set(id, b.lines);
      } else if (b.kind === 'VEVENT') body.push(...b.lines);
    }
  }
  const extra = name ? [`X-WR-CALNAME:${name.replace(/[\r\n]/g, ' ')}`] : [];
  return wrap([...[...zones.values()].flat(), ...body], extra);
}

/** webcal:// links are plain https feeds. */
export function feedUrl(link: string): string | null {
  const s = link.trim().replace(/^webcals?:\/\//i, 'https://');
  return /^https?:\/\/\S+$/i.test(s) ? s : null;
}
