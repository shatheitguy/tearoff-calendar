// Event reminders as local notifications.
//
// Android has no system calendar that knows about iCloud, so the app schedules
// a notification for every alert (VALARM) on upcoming events itself. On iPhone,
// alerts on iCloud events are already delivered by Apple's Calendar, so only
// events in the app's own "On My Phone" calendar are scheduled there.
//
// Notifications are rescheduled whenever events change, sync, or the app opens,
// for the next REMINDER_DAYS days (Android and iOS both cap pending alarms).

import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { EventItem, useStore } from './store';
import { DAY_MS } from './lib/dates';
import { planReminders, PlannedReminder, REMINDER_DAYS } from './lib/reminderPlan';
import { useSettings } from './settings';
import { autoMethod, PRAYERS, prayerTimes } from './lib/prayer';
import { tr } from './i18n';

export { REMINDER_DAYS };

const CHANNEL = 'event-reminders';
const PRAYER_CHANNEL = 'prayer-times';
const PRAYER_PREFIX = 'prayer:';
const PRAYER_DAYS = 7;
const isPrayer = (id: string) => id.startsWith(PRAYER_PREFIX);
const LONGEST_LEAD_DAYS = 8; // longest alert offered is 1 week (+9 AM rule for all-day)

export const remindersSupported = Platform.OS !== 'web';

if (remindersSupported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

async function ensurePermission(ask: boolean): Promise<boolean> {
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  if (!ask || !cur.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

async function sync(planned: PlannedReminder[]) {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Event reminders',
      description: 'Alerts for upcoming calendar events',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 150, 250],
      enableVibrate: true,
    });
  }
  const pending = (await Notifications.getAllScheduledNotificationsAsync()).filter((n) => !isPrayer(n.identifier));
  const want = new Map(planned.map((p) => [p.id, p]));
  // Only touch what changed: cancel stale ones, add missing ones.
  await Promise.all(pending.filter((n) => !want.has(n.identifier)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  const have = new Set(pending.map((n) => n.identifier));
  for (const p of planned) {
    if (have.has(p.id)) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: p.id,
      content: { title: p.title, body: p.body, sound: true, data: { href: p.href, instanceTime: p.instanceTime } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.fireAt, channelId: CHANNEL },
    });
  }
}

/** Keeps scheduled notifications in step with the calendar, and opens events when one is tapped. */
export function useReminders(onOpen: (e: EventItem) => void) {
  const store = useStore();
  const asked = useRef(false);
  const [lastResponse, setLastResponse] = useState<Notifications.NotificationResponse | null>(null);
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!remindersSupported || !store.ready) return;
    const timer = setTimeout(async () => {
      try {
        if (!store.remindersEnabled) return sync([]);
        const accountKind = new Map(store.calendars.map((c) => [c.id, store.accounts.find((a) => a.id === c.accountId)?.kind]));
        const include = (e: EventItem) => Platform.OS === 'android' || accountKind.get(e.calendarId) === 'local';
        const now = Date.now();
        const events = store.eventsInRange(new Date(now - DAY_MS), new Date(now + (REMINDER_DAYS + LONGEST_LEAD_DAYS) * DAY_MS));
        const planned = planReminders(events, now, include, Platform.OS === 'ios' ? 60 : 200);
        if (!planned.length) return sync([]);
        const ask = !asked.current;
        asked.current = true;
        if (await ensurePermission(ask)) await sync(planned);
      } catch (e) {
        console.warn('Could not schedule reminders', e);
      }
    }, 1200);
    return () => clearTimeout(timer);
  }, [store.ready, store.version, store.remindersEnabled, store.calendars, store.accounts, store.eventsInRange]);

  // Tapping a reminder opens that event (also when the tap launched the app).
  useEffect(() => {
    if (!remindersSupported) return;
    Notifications.getLastNotificationResponseAsync().then((r) => r && setLastResponse(r)).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(setLastResponse);
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!lastResponse || !store.ready) return;
    const id = lastResponse.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;
    const data = lastResponse.notification.request.content.data as { href?: string; instanceTime?: number } | undefined;
    if (!data?.href || typeof data.instanceTime !== 'number') return;
    const t = data.instanceTime;
    const match = store
      .eventsInRange(new Date(t - 2 * DAY_MS), new Date(t + 2 * DAY_MS))
      .find((e) => e.href === data.href && e.instanceTime === t);
    if (match) onOpen(match);
  }, [lastResponse, store.ready, store.version]);
}

/**
 * Daily prayer-time notifications (Settings → Islamic). Times come from AlAdhan for the
 * page's city, in that city's time zone, for the next PRAYER_DAYS days. Kept apart from
 * event reminders by the "prayer:" id prefix and their own Android channel.
 */
/** Redraw the home-screen widget after settings change (no-op when none is placed). */
function refreshWidget() {
  if (Platform.OS !== 'android') return;
  const { requestWidgetUpdate } = require('react-native-android-widget');
  const { PRAYER_WIDGET, renderPrayerWidget } = require('./widget/PrayerWidget');
  requestWidgetUpdate({ widgetName: PRAYER_WIDGET, renderWidget: (info: any) => renderPrayerWidget(info), widgetNotFound: () => {} }).catch(() => {});
}

export function usePrayerNotifications() {
  const { settings, city, ready } = useSettings();
  const on = ready && settings.prayer && settings.prayerNotify;
  const method = settings.prayerMethod === 'auto' ? autoMethod(city.country) : settings.prayerMethod;
  const lang = settings.language;

  useEffect(() => {
    if (!remindersSupported || !ready) return;
    refreshWidget();
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const pending = (await Notifications.getAllScheduledNotificationsAsync()).filter((n) => isPrayer(n.identifier));
        if (!on) {
          await Promise.all(pending.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
          return;
        }
        if (!(await ensurePermission(true))) return;
        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync(PRAYER_CHANNEL, {
            name: tr('Prayer times'),
            description: tr('A notification at each prayer time'),
            importance: Notifications.AndroidImportance.HIGH,
            enableVibrate: true,
          });
        }
        const now = Date.now();
        const planned: { id: string; at: Date; title: string; body: string }[] = [];
        for (let i = 0; i < PRAYER_DAYS; i++) {
          // Civil date in the city's own zone, so Dubai times follow Dubai's calendar day.
          const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: city.tz }).format(new Date(now + i * DAY_MS)).split('-').map(Number);
          const day = await prayerTimes(city, method, settings.asrSchool, y, m, d);
          if (!day) continue;
          for (const p of PRAYERS) {
            const at = day[p];
            if (at.getTime() <= now) continue;
            planned.push({
              id: `${PRAYER_PREFIX}${city.id}:${method}:${settings.asrSchool}:${lang}:${p}:${at.getTime()}`,
              at,
              title: tr(p),
              body: tr('It is time for {p}', { p: tr(p) }) + ' · ' + tr(city.name),
            });
          }
        }
        if (cancelled) return;
        const want = new Set(planned.map((p) => p.id));
        await Promise.all(pending.filter((n) => !want.has(n.identifier)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
        const have = new Set(pending.map((n) => n.identifier));
        for (const p of planned) {
          if (have.has(p.id)) continue;
          await Notifications.scheduleNotificationAsync({
            identifier: p.id,
            content: { title: p.title, body: p.body, sound: true },
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.at, channelId: PRAYER_CHANNEL },
          });
        }
      } catch (e) {
        console.warn('Could not schedule prayer times', e);
      }
    }, 1500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ready, on, city.id, method, settings.asrSchool, lang]);
}
