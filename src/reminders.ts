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

export { REMINDER_DAYS };

const CHANNEL = 'event-reminders';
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
  const pending = await Notifications.getAllScheduledNotificationsAsync();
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
        if (!store.remindersEnabled) {
          await Notifications.cancelAllScheduledNotificationsAsync();
          return;
        }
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
