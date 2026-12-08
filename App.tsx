import React, { useState } from 'react';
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
import { CalendarsSheet } from './src/screens/CalendarsSheet';
import { useReminders } from './src/reminders';

type Screen = 'year' | 'month' | 'day';
type Overlay = null | { kind: 'detail'; item: EventItem } | { kind: 'edit'; item?: EventItem; start?: Date } | { kind: 'calendars' };

function Main() {
  const t = useTheme();
  const [screen, setScreen] = useState<Screen>('month');
  const [selected, setSelected] = useState(startOfDay(new Date()));
  const [anchor, setAnchor] = useState(startOfMonth(new Date()));
  const [overlay, setOverlay] = useState<Overlay>(null);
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
    onAdd: (start?: Date) => setOverlay({ kind: 'edit', start: start ?? selected }),
    onToday: () => select(new Date()),
    onCalendars: () => setOverlay({ kind: 'calendars' }),
  };

  return (
    <>
      <StatusBar style={t.dark ? 'light' : 'dark'} />
      {screen === 'year' && (
        <YearScreen
          year={anchor.getFullYear()}
          onChangeYear={(n) => setAnchor(new Date(anchor.getFullYear() + n, anchor.getMonth(), 1))}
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
            const m = addMonths(anchor, n);
            setAnchor(m);
            setSelected(m);
          }}
          onOpenDay={() => setScreen('day')}
          onOpenYear={() => setScreen('year')}
        />
      )}
      {screen === 'day' && <DayScreen {...nav} onBack={() => setScreen('month')} />}

      <EventDetail
        item={overlay?.kind === 'detail' ? overlay.item : undefined}
        onClose={() => setOverlay(null)}
        onEdit={(item) => setOverlay({ kind: 'edit', item })}
      />
      <EventEditor
        visible={overlay?.kind === 'edit'}
        existing={overlay?.kind === 'edit' ? overlay.item : undefined}
        defaultStart={overlay?.kind === 'edit' ? overlay.start : undefined}
        onClose={() => setOverlay(null)}
      />
      <CalendarsSheet visible={overlay?.kind === 'calendars'} onClose={() => setOverlay(null)} />
    </>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <Main />
      </StoreProvider>
    </SafeAreaProvider>
  );
}
