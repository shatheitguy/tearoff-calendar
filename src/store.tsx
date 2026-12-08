import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import * as dav from './lib/caldav';
import { addExdate, Alarm, buildIcs, EventDraft, expandEvents, newUid, parseCalendar, patchIcs, Repeat, VEvent } from './lib/ics';
import { addMonths, startOfMonth } from './lib/dates';
import { CAL_COLORS } from './theme';

export interface Account {
  id: string;
  kind: 'local' | 'icloud';
  title: string;
  username?: string;
  homeUrl?: string;
  lastSync?: number;
  error?: string;
}
export interface Calendar {
  id: string;
  accountId: string;
  url?: string;
  name: string;
  color: string;
  ctag?: string;
  visible: boolean;
  fetched?: boolean;
}
export interface Resource {
  href: string;
  calendarId: string;
  etag?: string;
  ics: string;
}
export interface EventItem {
  key: string;
  href: string;
  calendarId: string;
  color: string;
  uid: string;
  title: string;
  location: string;
  notes: string;
  url: string;
  start: Date;
  end: Date;
  allDay: boolean;
  recurring: boolean;
  isOverride: boolean;
  instanceTime: number;
  seriesStart: Date; // DTSTART of the series master (equals start for single events)
  alarms: Alarm[];
  repeat: Repeat;
  rruleRaw?: string;
}

interface Data {
  accounts: Account[];
  calendars: Calendar[];
  resources: Record<string, Resource>;
  defaultCalendarId: string;
  remindersEnabled?: boolean; // Android: show notifications for event alerts (default on)
}

const LOCAL_ACCOUNT: Account = { id: 'local', kind: 'local', title: 'On My Phone' };
const LOCAL_CAL: Calendar = { id: 'local:calendar', accountId: 'local', name: 'Calendar', color: '#FF9500', visible: true };
const EMPTY: Data = { accounts: [LOCAL_ACCOUNT], calendars: [LOCAL_CAL], resources: {}, defaultCalendarId: LOCAL_CAL.id };
const STORAGE_KEY = 'glasscal:data:v1';
const SYNC_EVERY_MS = 5 * 60 * 1000;

// Events are fetched for this window around today; recurring series are included
// whenever any instance falls inside it.
const syncWindow = () => ({ from: addMonths(startOfMonth(new Date()), -12), to: addMonths(startOfMonth(new Date()), 25) });

// ---- secrets (Keychain / Android Keystore via expo-secure-store)
const secretKey = (accountId: string) => 'pw_' + accountId.replace(/[^A-Za-z0-9._-]/g, '_');
const setSecret = (k: string, v: string) =>
  Platform.OS === 'web' ? AsyncStorage.setItem('secret:' + k, v) : SecureStore.setItemAsync(k, v);
const getSecret = (k: string) => (Platform.OS === 'web' ? AsyncStorage.getItem('secret:' + k) : SecureStore.getItemAsync(k));
const delSecret = (k: string) => (Platform.OS === 'web' ? AsyncStorage.removeItem('secret:' + k) : SecureStore.deleteItemAsync(k));

interface Store {
  ready: boolean;
  accounts: Account[];
  calendars: Calendar[];
  defaultCalendarId: string;
  remindersEnabled: boolean;
  setRemindersEnabled(on: boolean): void;
  syncing: boolean;
  version: number;
  eventsInRange(from: Date, to: Date): EventItem[];
  toggleCalendar(id: string): void;
  addICloud(username: string, password: string): Promise<void>;
  removeAccount(id: string): Promise<void>;
  syncAll(): Promise<void>;
  saveEvent(draft: EventDraft, calendarId: string, existing?: EventItem): Promise<void>;
  deleteEvent(item: EventItem, mode: 'one' | 'all'): Promise<void>;
}

const Ctx = createContext<Store | null>(null);
export const useStore = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider missing');
  return s;
};

const repeatOf = (ev: VEvent): Repeat => {
  if (!ev.rruleRaw) return 'NONE';
  const r = ev.rrule;
  const simple = r && r.interval === 1 && !r.count && !r.until && !r.byDay && !r.byMonthDay && !r.byMonth;
  return simple ? r!.freq : 'CUSTOM';
};

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<Data>(EMPTY);
  const dataRef = useRef<Data>(EMPTY);
  const [ready, setReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [version, setVersion] = useState(0);
  const syncingRef = useRef(false);
  const parseCache = useRef(new Map<string, { ics: string; events: VEvent[] }>());

  const update = useCallback((fn: (d: Data) => Data) => {
    dataRef.current = fn(dataRef.current);
    setData(dataRef.current);
    setVersion((v) => v + 1);
  }, []);

  // ---- load & persist
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw) {
          const saved = JSON.parse(raw) as Data;
          dataRef.current = { ...EMPTY, ...saved };
          setData(dataRef.current);
          setVersion((v) => v + 1);
        }
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(() => {}), 400);
    return () => clearTimeout(t);
  }, [data, ready]);

  // ---- sync
  const credsFor = useCallback(async (acc: Account): Promise<dav.Creds> => {
    const password = await getSecret(secretKey(acc.id));
    if (!password || !acc.username) throw new dav.CalDavError('Sign in to iCloud again.');
    return { username: acc.username, password };
  }, []);

  const syncAccount = useCallback(
    async (acc: Account) => {
      if (acc.kind !== 'icloud' || !acc.homeUrl) return;
      try {
        const creds = await credsFor(acc);
        const remote = await dav.listCalendars(creds, acc.homeUrl);
        const old = dataRef.current.calendars.filter((c) => c.accountId === acc.id);
        const { from, to } = syncWindow();
        const changed = remote.filter((rc) => {
          const o = old.find((c) => c.id === rc.url);
          return !o || !o.fetched || !rc.ctag || o.ctag !== rc.ctag;
        });
        const fetched = await Promise.all(changed.map(async (rc) => [rc.url, await dav.fetchEvents(creds, rc.url, from, to)] as const));
        const refetched = new Set(fetched.map(([url]) => url));
        const remoteIds = new Set(remote.map((r) => r.url));
        update((d) => {
          const resources: Record<string, Resource> = {};
          for (const r of Object.values(d.resources)) {
            const cal = d.calendars.find((c) => c.id === r.calendarId);
            const mine = cal?.accountId === acc.id;
            if (mine && (!remoteIds.has(r.calendarId) || refetched.has(r.calendarId))) continue;
            resources[r.href] = r;
          }
          for (const [calId, evs] of fetched) for (const e of evs) resources[e.href] = { href: e.href, calendarId: calId, etag: e.etag, ics: e.ics };
          const calendars = d.calendars
            .filter((c) => c.accountId !== acc.id)
            .concat(
              remote.map((rc, i) => {
                const o = old.find((c) => c.id === rc.url);
                return {
                  id: rc.url, accountId: acc.id, url: rc.url, name: rc.name,
                  color: rc.color ?? o?.color ?? CAL_COLORS[i % CAL_COLORS.length],
                  ctag: rc.ctag, visible: o?.visible ?? true, fetched: true,
                };
              }),
            );
          const defaultCalendarId = calendars.some((c) => c.id === d.defaultCalendarId)
            ? d.defaultCalendarId
            : calendars.find((c) => c.accountId === acc.id)?.id ?? LOCAL_CAL.id;
          return {
            ...d, resources, calendars, defaultCalendarId,
            accounts: d.accounts.map((a) => (a.id === acc.id ? { ...a, lastSync: Date.now(), error: undefined } : a)),
          };
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        update((d) => ({ ...d, accounts: d.accounts.map((a) => (a.id === acc.id ? { ...a, error: msg } : a)) }));
        throw e;
      }
    },
    [credsFor, update],
  );

  const syncAll = useCallback(async () => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    setSyncing(true);
    try {
      await Promise.allSettled(dataRef.current.accounts.map(syncAccount));
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, [syncAccount]);

  useEffect(() => {
    if (!ready) return;
    syncAll();
    const timer = setInterval(() => AppState.currentState === 'active' && syncAll(), SYNC_EVERY_MS);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && syncAll());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [ready, syncAll]);

  // ---- accounts
  const addICloud = useCallback(
    async (username: string, password: string) => {
      const user = username.trim();
      const pw = password.trim();
      const creds = { username: user, password: pw };
      const { homeUrl } = await dav.discover(creds);
      const id = 'icloud:' + user.toLowerCase();
      await setSecret(secretKey(id), pw);
      const acc: Account = { id, kind: 'icloud', title: 'iCloud', username: user, homeUrl };
      update((d) => ({ ...d, accounts: [...d.accounts.filter((a) => a.id !== id), acc] }));
      setSyncing(true);
      try {
        await syncAccount(acc);
      } finally {
        setSyncing(false);
      }
    },
    [syncAccount, update],
  );

  const removeAccount = useCallback(
    async (id: string) => {
      await delSecret(secretKey(id)).catch(() => {});
      update((d) => {
        const calIds = new Set(d.calendars.filter((c) => c.accountId === id).map((c) => c.id));
        const resources = Object.fromEntries(Object.entries(d.resources).filter(([, r]) => !calIds.has(r.calendarId)));
        return {
          accounts: d.accounts.filter((a) => a.id !== id),
          calendars: d.calendars.filter((c) => !calIds.has(c.id)),
          resources,
          defaultCalendarId: calIds.has(d.defaultCalendarId) ? LOCAL_CAL.id : d.defaultCalendarId,
        };
      });
    },
    [update],
  );

  const setRemindersEnabled = useCallback((on: boolean) => update((d) => ({ ...d, remindersEnabled: on })), [update]);

  const toggleCalendar = useCallback(
    (id: string) => update((d) => ({ ...d, calendars: d.calendars.map((c) => (c.id === id ? { ...c, visible: !c.visible } : c)) })),
    [update],
  );

  // ---- reading
  const eventsInRange = useCallback(
    (from: Date, to: Date): EventItem[] => {
      const d = dataRef.current;
      const cals = new Map(d.calendars.filter((c) => c.visible).map((c) => [c.id, c]));
      const out: EventItem[] = [];
      for (const r of Object.values(d.resources)) {
        const cal = cals.get(r.calendarId);
        if (!cal) continue;
        let cached = parseCache.current.get(r.href);
        if (!cached || cached.ics !== r.ics) {
          cached = { ics: r.ics, events: parseCalendar(r.ics) };
          parseCache.current.set(r.href, cached);
        }
        const master = cached.events.find((e) => e.recurrenceId === undefined);
        for (const o of expandEvents(cached.events, from, to)) {
          const series = master ?? o.ev;
          out.push({
            key: `${r.href}#${o.instanceTime}`,
            href: r.href, calendarId: cal.id, color: cal.color, uid: o.ev.uid,
            title: o.ev.summary || 'New Event', location: o.ev.location, notes: o.ev.description, url: o.ev.url,
            start: o.start, end: o.end, allDay: o.ev.allDay,
            recurring: o.recurring, isOverride: o.ev.recurrenceId !== undefined, instanceTime: o.instanceTime,
            seriesStart: series.start, alarms: o.ev.alarms,
            repeat: repeatOf(series), rruleRaw: series.rruleRaw,
          });
        }
      }
      return out.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.getTime() - b.start.getTime());
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version],
  );

  // ---- writing
  const accountOf = (calendarId: string) => {
    const cal = dataRef.current.calendars.find((c) => c.id === calendarId);
    const acc = dataRef.current.accounts.find((a) => a.id === cal?.accountId);
    if (!cal || !acc) throw new Error('Calendar not found.');
    return { cal, acc };
  };

  const writeResource = useCallback(
    async (calendarId: string, href: string | undefined, uid: string, ics: string, etag?: string): Promise<Resource> => {
      const { cal, acc } = accountOf(calendarId);
      if (acc.kind === 'local') return { href: href ?? `local:${uid}`, calendarId, ics };
      const target = href ?? dav.eventHref(cal.url!, uid);
      const newEtag = await dav.putEvent(await credsFor(acc), target, ics, { create: !href, etag });
      return { href: target, calendarId, ics, etag: newEtag };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [credsFor],
  );

  const removeResource = useCallback(
    async (r: Resource) => {
      const { acc } = accountOf(r.calendarId);
      if (acc.kind === 'icloud') await dav.deleteEvent(await credsFor(acc), r.href, r.etag);
      update((d) => {
        const resources = { ...d.resources };
        delete resources[r.href];
        return { ...d, resources };
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [credsFor, update],
  );

  const forceRefetch = (calendarId: string) =>
    update((d) => ({ ...d, calendars: d.calendars.map((c) => (c.id === calendarId ? { ...c, fetched: false } : c)) }));

  const saveEvent = useCallback(
    async (draft: EventDraft, calendarId: string, existing?: EventItem) => {
      const old = existing ? dataRef.current.resources[existing.href] : undefined;
      try {
        let saved: Resource;
        if (existing && old && old.calendarId === calendarId) {
          saved = await writeResource(calendarId, old.href, existing.uid, patchIcs(old.ics, draft), old.etag);
        } else {
          const uid = newUid();
          const ics = old ? patchIcs(old.ics, draft, uid) : buildIcs(uid, draft);
          saved = await writeResource(calendarId, undefined, uid, ics);
        }
        update((d) => ({ ...d, defaultCalendarId: calendarId, resources: { ...d.resources, [saved.href]: saved } }));
        if (!saved.etag && accountOf(calendarId).acc.kind === 'icloud') forceRefetch(calendarId);
        if (old && old.calendarId !== calendarId) await removeResource(old); // moved to another calendar
      } catch (e) {
        if (e instanceof dav.CalDavError && e.status === 412) {
          forceRefetch(calendarId);
          syncAll();
        }
        throw e;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [writeResource, removeResource, update, syncAll],
  );

  const deleteEvent = useCallback(
    async (item: EventItem, mode: 'one' | 'all') => {
      const res = dataRef.current.resources[item.href];
      if (!res) return;
      if (mode === 'one' && item.recurring) {
        const saved = await writeResource(res.calendarId, res.href, item.uid, addExdate(res.ics, item.instanceTime, item.allDay), res.etag);
        update((d) => ({ ...d, resources: { ...d.resources, [saved.href]: saved } }));
        if (!saved.etag && accountOf(res.calendarId).acc.kind === 'icloud') forceRefetch(res.calendarId);
      } else {
        await removeResource(res);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [writeResource, removeResource, update],
  );

  const value = useMemo<Store>(
    () => ({
      ready, syncing, version,
      accounts: data.accounts, calendars: data.calendars, defaultCalendarId: data.defaultCalendarId,
      remindersEnabled: data.remindersEnabled !== false, setRemindersEnabled,
      eventsInRange, toggleCalendar, addICloud, removeAccount, syncAll, saveEvent, deleteEvent,
    }),
    [ready, syncing, version, data, eventsInRange, toggleCalendar, setRemindersEnabled, addICloud, removeAccount, syncAll, saveEvent, deleteEvent],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
