import React, { useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StoreProvider, EventItem } from './src/store';
import { useTheme } from './src/theme';
import { addMonths, startOfDay, startOfMonth } from './src/lib/dates';
import { MonthScreen } from './src/screens/MonthScreen';
import { DayScreen } from './src/screens/DayScreen';
import { YearScreen } from './src/screens/YearScreen';
import { EventDetail } from './src/screens/EventDetail';
import { EventEditor } from './src/screens/EventEditor';
import type { EventKind } from './src/lib/ics';
import { CalendarsSheet } from './src/screens/CalendarsSheet';
import { SettingsSheet } from './src/screens/SettingsSheet';
import { DailyPageScreen } from './src/screens/DailyPage';
import { SettingsProvider, useSettings } from './src/settings';
import { OverlayContext } from './src/overlay';
import { usePrayerNotifications, useReminders } from './src/reminders';
import { useAutoUpdateCheck } from './src/updates';
import { UpdateProgress } from './src/screens/UpdateProgress';

type Screen = 'year' | 'month' | 'day';
type Overlay = null | { kind: 'detail'; item: EventItem } | { kind: 'edit'; item?: EventItem; start?: Date; entry?: EventKind } | { kind: 'calendars' } | { kind: 'settings' };

function Main() {
  const t = useTheme();
  const { settings, update } = useSettings();
  // opens on the view used last (settings are loaded before anything is drawn)
  const [screen, setScreen] = useState<Screen>(settings.view === 'last' ? settings.lastView : settings.view);
  const [selected, setSelected] = useState(startOfDay(new Date()));
  const [anchor, setAnchor] = useState(startOfMonth(new Date()));
  // the month a quick second swipe turns from: two turns can land before the screen redraws
  const anchorRef = useRef(anchor);
  anchorRef.current = anchor;
  const [overlay, setOverlay] = useState<Overlay>(null);
  useEffect(() => {
    if ((screen === 'month' || screen === 'day') && screen !== settings.lastView) update({ lastView: screen });
  }, [screen]);
  useEffect(() => {
    // "Start view" picked in Settings takes effect right away
    if ((screen === 'month' || screen === 'day') && settings.view !== 'last' && settings.view !== screen) setScreen(settings.view);
  }, [settings.view]);
  usePrayerNotifications();
  useAutoUpdateCheck();
  useReminders((item) => {
    select(item.start);
    setOverlay({ kind: 'detail', item });
  });

  const select = (d: Date) => {
    setSelected(startOfDay(d));
    setAnchor(startOfMonth(d));
  };
  const nav = {
    selected,
    onSelect: select,
    onOpenEvent: (item: EventItem) => setOverlay({ kind: 'detail', item }),
    onAdd: (start?: Date, entry?: EventKind) => setOverlay({ kind: 'edit', start: start ?? selected, entry }),
    onToday: () => select(new Date()),
    onCalendars: () => setOverlay({ kind: 'calendars' }),
  };

  return (
    <OverlayContext.Provider value={() => setOverlay({ kind: 'settings' })}>
      <StatusBar style={t.dark ? 'light' : 'dark'} />
      {screen === 'year' && (
        <YearScreen
          year={anchor.getFullYear()}
          onChangeYear={(n) => setAnchor((a) => new Date(a.getFullYear() + n, a.getMonth(), 1))}
          onOpenMonth={(m) => {
            setAnchor(m);
            setSelected(m.getMonth() === new Date().getMonth() && m.getFullYear() === new Date().getFullYear() ? startOfDay(new Date()) : m);
            setScreen('month');
          }}
          onToday={() => {
            select(new Date());
            setScreen('month');
          }}
          onCalendars={nav.onCalendars}
          onAdd={() => nav.onAdd()}
        />
      )}
      {screen === 'month' && (
        <MonthScreen
          {...nav}
          anchor={anchor}
          onChangeMonth={(n) => {
            const m = addMonths(anchorRef.current, n);
            anchorRef.current = m;
            setAnchor(m);
            setSelected(m);
          }}
          onOpenDay={() => setScreen('day')}
          onOpenYear={() => setScreen('year')}
        />
      )}
      {screen === 'day' &&
        (settings.dailyPage ? (
          <DailyPageScreen {...nav} onBack={() => setScreen('month')} onTimeline={() => update({ dailyPage: false })} />
        ) : (
          <DayScreen {...nav} onBack={() => setScreen('month')} onDailyPage={() => update({ dailyPage: true })} />
        ))}

      <EventDetail
        item={overlay?.kind === 'detail' ? overlay.item : undefined}
        onClose={() => setOverlay(null)}
        onEdit={(item) => setOverlay({ kind: 'edit', item })}
      />
      <EventEditor
        visible={overlay?.kind === 'edit'}
        existing={overlay?.kind === 'edit' ? overlay.item : undefined}
        defaultStart={overlay?.kind === 'edit' ? overlay.start : undefined}
        defaultKind={overlay?.kind === 'edit' ? overlay.entry : undefined}
        onClose={() => setOverlay(null)}
      />
      <CalendarsSheet visible={overlay?.kind === 'calendars'} onClose={() => setOverlay(null)} />
      <SettingsSheet visible={overlay?.kind === 'settings'} onClose={() => setOverlay(null)} />
      <UpdateProgress />
    </OverlayContext.Provider>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <StoreProvider>
          <Main />
        </StoreProvider>
      </SettingsProvider>
    </SafeAreaProvider>
  );
}
