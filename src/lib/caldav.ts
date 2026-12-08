// CalDAV client for iCloud Calendar (works with any CalDAV server).
// iCloud requires an *app-specific password* (account.apple.com → Sign-In and
// Security → App-Specific Passwords); the normal Apple ID password won't work.

import { parseMultistatus, textOf, find, findAll } from './xml';
import { fmtUtc } from './ics';

export const ICLOUD_CALDAV = 'https://caldav.icloud.com';

export interface Creds {
  username: string;
  password: string;
  serverUrl?: string;
}

export interface RemoteCalendar {
  url: string;
  name: string;
  color?: string;
  ctag?: string;
}

export interface RemoteEvent {
  href: string;
  etag?: string;
  ics: string;
}

export class CalDavError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
  }
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function base64(str: string): string {
  const bytes: number[] = [];
  for (const ch of str) {
    const cp = ch.codePointAt(0)!;
    if (cp < 0x80) bytes.push(cp);
    else if (cp < 0x800) bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
    else if (cp < 0x10000) bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    else bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
  }
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const [a, b = 0, c = 0] = [bytes[i], bytes[i + 1], bytes[i + 2]];
    const n = (a << 16) | (b << 8) | c;
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    out += i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? B64[n & 63] : '=';
  }
  return out;
}

/** Resolve an href from the server against the URL it came from. */
export function resolveUrl(base: string, href: string): string {
  if (/^https?:\/\//i.test(href)) return href;
  const origin = /^(https?:\/\/[^/]+)/i.exec(base)?.[1] ?? '';
  if (href.startsWith('/')) return origin + href;
  return base.replace(/[^/]*$/, '') + href;
}

const ensureSlash = (u: string) => (u.endsWith('/') ? u : u + '/');

async function dav(
  creds: Creds,
  method: string,
  url: string,
  body?: string,
  headers: Record<string, string> = {},
): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: {
        Authorization: 'Basic ' + base64(`${creds.username}:${creds.password}`),
        ...(body !== undefined && !headers['Content-Type'] ? { 'Content-Type': 'application/xml; charset=utf-8' } : {}),
        ...headers,
      },
      body,
    });
  } catch (e) {
    throw new CalDavError(
      'Could not reach iCloud. Check your internet connection.' +
        (typeof document !== 'undefined' ? ' (Browsers block iCloud CalDAV — use the iOS/Android app.)' : ''),
    );
  }
  if (res.status === 401 || (res.status === 403 && method === 'PROPFIND')) {
    throw new CalDavError('iCloud rejected the sign-in. Use your Apple ID email and an app-specific password.', res.status);
  }
  if (res.status === 412) throw new CalDavError('This event was changed on another device. Refresh and try again.', 412);
  if (res.status === 403) throw new CalDavError('This calendar is read-only.', 403);
  if (res.status >= 400) throw new CalDavError(`iCloud returned an error (${res.status}).`, res.status);
  return res;
}

const PROPFIND = (props: string) =>
  `<?xml version="1.0" encoding="utf-8"?>
<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:cs="http://calendarserver.org/ns/" xmlns:ic="http://apple.com/ns/ical/">
  <d:prop>${props}</d:prop>
</d:propfind>`;

/** Find the user's calendar home URL (e.g. https://p42-caldav.icloud.com/123456/calendars/). */
export async function discover(creds: Creds): Promise<{ principalUrl: string; homeUrl: string }> {
  const base = ensureSlash(creds.serverUrl ?? ICLOUD_CALDAV);
  const r1 = await dav(creds, 'PROPFIND', base, PROPFIND('<d:current-user-principal/>'), { Depth: '0' });
  const resp1 = parseMultistatus(await r1.text());
  const principalHref = textOf(find(resp1[0]?.props['current-user-principal'], 'href'));
  if (!principalHref) throw new CalDavError('iCloud did not return a calendar account for this Apple ID.');
  const principalUrl = resolveUrl(r1.url || base, principalHref);

  const r2 = await dav(creds, 'PROPFIND', principalUrl, PROPFIND('<c:calendar-home-set/>'), { Depth: '0' });
  const resp2 = parseMultistatus(await r2.text());
  const homeHref = textOf(find(resp2[0]?.props['calendar-home-set'], 'href'));
  if (!homeHref) throw new CalDavError('Could not find your iCloud calendars.');
  return { principalUrl, homeUrl: ensureSlash(resolveUrl(r2.url || principalUrl, homeHref)) };
}

const normColor = (c?: string) => {
  const m = /^#?([0-9a-fA-F]{6})/.exec((c ?? '').trim());
  return m ? '#' + m[1].toUpperCase() : undefined;
};

export async function listCalendars(creds: Creds, homeUrl: string): Promise<RemoteCalendar[]> {
  const res = await dav(
    creds,
    'PROPFIND',
    homeUrl,
    PROPFIND('<d:displayname/><d:resourcetype/><ic:calendar-color/><cs:getctag/><c:supported-calendar-component-set/>'),
    { Depth: '1' },
  );
  const out: RemoteCalendar[] = [];
  for (const r of parseMultistatus(await res.text())) {
    const type = r.props.resourcetype;
    if (!type || !type.children.some((c) => c.name === 'calendar')) continue;
    const comps = r.props['supported-calendar-component-set'];
    if (comps && !findAll(comps, 'comp').some((c) => (c.attrs.name ?? '').toUpperCase() === 'VEVENT')) continue; // Reminders lists
    out.push({
      url: ensureSlash(resolveUrl(homeUrl, r.href)),
      name: textOf(r.props.displayname) || 'Calendar',
      color: normColor(textOf(r.props['calendar-color'])),
      ctag: textOf(r.props.getctag) || undefined,
    });
  }
  return out;
}

/** All events (recurring series included) with an instance in [from, to). */
export async function fetchEvents(creds: Creds, calendarUrl: string, from: Date, to: Date): Promise<RemoteEvent[]> {
  const body = `<?xml version="1.0" encoding="utf-8"?>
<c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
  <d:prop><d:getetag/><c:calendar-data/></d:prop>
  <c:filter>
    <c:comp-filter name="VCALENDAR">
      <c:comp-filter name="VEVENT">
        <c:time-range start="${fmtUtc(from)}" end="${fmtUtc(to)}"/>
      </c:comp-filter>
    </c:comp-filter>
  </c:filter>
</c:calendar-query>`;
  const res = await dav(creds, 'REPORT', calendarUrl, body, { Depth: '1' });
  return parseMultistatus(await res.text())
    .filter((r) => r.props['calendar-data'])
    .map((r) => ({
      href: resolveUrl(calendarUrl, r.href),
      etag: textOf(r.props.getetag) || undefined,
      ics: r.props['calendar-data'].text,
    }));
}

/**
 * Create (create=true: fails if it exists) or update an event; with an etag the update
 * fails if someone else changed it meanwhile. Returns the new ETag if the server sent one.
 */
export async function putEvent(
  creds: Creds,
  href: string,
  ics: string,
  opts: { create: boolean; etag?: string },
): Promise<string | undefined> {
  const cond: Record<string, string> = opts.create ? { 'If-None-Match': '*' } : opts.etag ? { 'If-Match': opts.etag } : {};
  const res = await dav(creds, 'PUT', href, ics, { 'Content-Type': 'text/calendar; charset=utf-8', ...cond });
  return res.headers.get('ETag') ?? undefined;
}

export async function deleteEvent(creds: Creds, href: string, etag?: string): Promise<void> {
  try {
    await dav(creds, 'DELETE', href, undefined, etag ? { 'If-Match': etag } : {});
  } catch (e) {
    if (e instanceof CalDavError && e.status === 404) return; // already gone
    throw e;
  }
}

export const eventHref = (calendarUrl: string, uid: string) =>
  ensureSlash(calendarUrl) + encodeURIComponent(uid) + '.ics';
