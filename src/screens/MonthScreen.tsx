import React, { useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
import { useStore, EventItem } from '../store';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, fmtDayHeader, fmtTime, monthWeeks, MONTHS, sameDay, sameMonth, startOfDay, WEEKDAY_LETTERS, WEEKDAYS } from '../lib/dates';
import { useLayout } from '../ui/layout';
import { GlassGroup } from '../ui/Glass';
import { BackCapsule, BottomBar, PageTransition, TopBar } from './Chrome';

export interface NavProps {
  selected: Date;
  onSelect: (d: Date) => void;
  onOpenEvent: (e: EventItem) => void;
  onAdd: (start?: Date) => void;
  onToday: () => void;
  onCalendars: () => void;
}

export function MonthScreen(p: NavProps & { anchor: Date; onChangeMonth: (delta: number) => void; onOpenDay: () => void; onOpenYear: () => void }) {
  const t = useTheme();
  const store = useStore();
  const L = useLayout();
  const insets = useSafeAreaInsets();
  const [dir, setDir] = useState(1);
  const [gridH, setGridH] = useState(0);
  const weeks = monthWeeks(p.anchor.getFullYear(), p.anchor.getMonth());
  const gridFrom = weeks[0][0];
  const gridTo = addDays(weeks[weeks.length - 1][6], 1);

  const events = useMemo(() => store.eventsInRange(gridFrom, gridTo), [store, gridFrom.getTime(), gridTo.getTime()]);
  const byDay = useMemo(() => {
    const m = new Map<string, EventItem[]>();
    for (const e of events) {
      for (const d of daysCovered(e, gridFrom, gridTo)) {
        const k = d.toDateString();
        m.set(k, [...(m.get(k) ?? []), e]);
      }
    }
    return m;
  }, [events]);
  const dayEvents = byDay.get(p.selected.toDateString()) ?? [];

  const change = useRef(p.onChangeMonth);
  change.current = (delta: number) => {
    setDir(delta);
    p.onChangeMonth(delta);
  };
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 14 || Math.abs(g.dy) > 14,
      onPanResponderRelease: (_, g) => {
        const d = Math.abs(g.dx) > Math.abs(g.dy) ? g.dx : g.dy;
        if (Math.abs(d) > 40) change.current(d < 0 ? 1 : -1);
      },
    }),
  ).current;

  const today = new Date();
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <TopBar>
        <BackCapsule title={String(p.anchor.getFullYear())} onPress={p.onOpenYear} />
        <GlassGroup
          items={[
            { icon: 'list', label: 'Day view', onPress: p.onOpenDay },
            { icon: 'add', label: 'New event', onPress: () => p.onAdd(), color: t.accent },
          ]}
        />
      </TopBar>

      <View style={{ flex: 1, flexDirection: L.split ? 'row' : 'column' }}>
        <View {...pan.panHandlers} style={L.wide ? { flex: L.split ? 1 : 2.4, paddingBottom: L.split ? Math.max(insets.bottom, 12) + 58 : 0 } : undefined}>
          <PageTransition k={p.anchor.toISOString()} dir={dir} style={L.wide ? { flex: 1 } : undefined}>
            <Text style={[styles.title, { color: sameMonth(p.anchor, today) ? t.accent : t.label }]}>{MONTHS[p.anchor.getMonth()]}</Text>
            <View style={styles.weekHeader}>
              {(L.wide ? WEEKDAYS.map((w) => w.slice(0, 3)) : WEEKDAY_LETTERS).map((l, i) => (
                <Text key={i} style={[styles.weekLetter, { color: i === 0 || i === 6 ? t.secondary : t.label }]}>{l}</Text>
              ))}
            </View>
            <View style={L.wide ? { flex: 1 } : undefined} onLayout={L.wide ? (e) => setGridH(e.nativeEvent.layout.height) : undefined}>
              {weeks.map((week, wi) => {
                const rowH = L.wide && gridH ? gridH / weeks.length : undefined;
                const lines = rowH ? Math.max(0, Math.floor((rowH - 40) / 18)) : 0;
                return (
                  <View key={wi} style={[styles.week, { borderTopColor: t.separator }, rowH ? { height: rowH } : null]}>
                    {week.map((d) => {
                      const inMonth = d.getMonth() === p.anchor.getMonth();
                      const isToday = sameDay(d, today);
                      const isSel = sameDay(d, p.selected);
                      const evs = byDay.get(d.toDateString()) ?? [];
                      const bg = isSel ? (isToday ? t.accent : t.selected) : 'transparent';
                      const fg = isSel ? (isToday ? '#fff' : t.selectedText) : isToday ? t.accent : inMonth ? t.label : t.tertiary;
                      const shown = evs.length > lines ? Math.max(lines - 1, 0) : lines;
                      return (
                        <Pressable
                          key={d.toISOString()}
                          style={L.wide ? [styles.wideCell, { borderLeftColor: t.separator }, isSel && { backgroundColor: t.fill }] : styles.cell}
                          onPress={() => (isSel ? p.onOpenDay() : p.onSelect(d))}
                          accessibilityLabel={`${fmtDayHeader(d)}, ${evs.length} events`}
                        >
                          <View style={[styles.dayCircle, L.wide && styles.dayCircleWide, { backgroundColor: bg }]}>
                            <Text style={[styles.dayNum, L.wide && { fontSize: 17 }, { color: fg, fontWeight: isToday || isSel ? '700' : '400' }]}>{d.getDate()}</Text>
                          </View>
                          {L.wide ? (
                            <View style={{ opacity: inMonth ? 1 : 0.5 }}>
                              {evs.slice(0, shown).map((e) => <CellEvent key={e.key} e={e} />)}
                              {evs.length > shown && lines > 0 && (
                                <Text style={[styles.more, { color: t.secondary }]} numberOfLines={1}>{evs.length - shown} more</Text>
                              )}
                            </View>
                          ) : (
                            <View style={styles.dots}>
                              {inMonth && evs.slice(0, 3).map((e) => <View key={e.key} style={[styles.dot, { backgroundColor: e.color }]} />)}
                            </View>
                          )}
                        </Pressable>
                      );
                    })}
                  </View>
                );
              })}
            </View>
          </PageTransition>
        </View>

        <View style={[L.split ? [styles.sidePanel, { borderLeftColor: t.separator }] : styles.listWrap, { borderTopColor: t.separator }]}>
          <ScrollView
            contentContainerStyle={{ paddingBottom: 120 }}
            refreshControl={<RefreshControl refreshing={store.syncing} onRefresh={store.syncAll} tintColor={t.secondary} />}
          >
            <Text style={[styles.listHeader, { color: t.secondary }]}>{fmtDayHeader(p.selected)}</Text>
            {dayEvents.length === 0 ? (
              <Text style={[styles.empty, { color: t.tertiary }]}>No Events</Text>
            ) : (
              dayEvents.map((e) => <EventRow key={e.key} e={e} day={p.selected} onPress={() => p.onOpenEvent(e)} />)
            )}
          </ScrollView>
        </View>
      </View>

      <BottomBar onToday={p.onToday} onCalendars={p.onCalendars} />
    </View>
  );
}

/** One line inside a tablet month cell: tinted pill for all-day, dot + title for timed. */
function CellEvent({ e }: { e: EventItem }) {
  const t = useTheme();
  if (e.allDay) {
    return (
      <View style={[styles.cellPill, { backgroundColor: e.color + (t.dark ? '55' : '33') }]}>
        <Text style={[styles.cellText, { color: t.label }]} numberOfLines={1}>{e.title}</Text>
      </View>
    );
  }
  return (
    <View style={styles.cellLine}>
      <View style={[styles.cellDot, { backgroundColor: e.color }]} />
      <Text style={[styles.cellText, { color: t.label, flex: 1 }]} numberOfLines={1}>{e.title}</Text>
    </View>
  );
}

/** Days (local midnights) an event touches within [from, to). End is exclusive. */
export function daysCovered(e: { start: Date; end: Date }, from: Date, to: Date): Date[] {
  const out: Date[] = [];
  for (let d = startOfDay(e.start < from ? from : e.start); d < to; d = addDays(d, 1)) {
    const touches = e.start < addDays(d, 1) && (e.end > d || (e.end.getTime() === e.start.getTime() && sameDay(e.start, d)));
    if (!touches) break;
    out.push(d);
  }
  return out;
}

export function EventRow({ e, day, onPress }: { e: EventItem; day: Date; onPress: () => void }) {
  const t = useTheme();
  const startsToday = sameDay(e.start, day);
  const endsToday = e.end <= addDays(startOfDay(day), 1);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: t.fill }]}>
      <View style={[styles.bar, { backgroundColor: e.color }]} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, { color: t.label }]} numberOfLines={1}>{e.title}</Text>
        {!!e.location && <Text style={[styles.rowSub, { color: t.secondary }]} numberOfLines={1}>{e.location}</Text>}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        {e.allDay ? (
          <Text style={[styles.rowTime, { color: t.secondary }]}>all-day</Text>
        ) : (
          <>
            <Text style={[styles.rowTime, { color: t.label }]}>{startsToday ? fmtTime(e.start) : 'cont.'}</Text>
            <Text style={[styles.rowTime, { color: t.secondary }]}>{endsToday ? fmtTime(e.end) : '…'}</Text>
          </>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 34, fontWeight: '800', letterSpacing: 0.3, paddingHorizontal: 20, marginTop: 4, marginBottom: 10 },
  weekHeader: { flexDirection: 'row', paddingHorizontal: 8, marginBottom: 4 },
  weekLetter: { flex: 1, textAlign: 'center', fontSize: 13, fontWeight: '600' },
  week: { flexDirection: 'row', paddingHorizontal: 8, borderTopWidth: StyleSheet.hairlineWidth },
  cell: { flex: 1, alignItems: 'center', paddingTop: 5, height: 54 },
  dayCircle: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  dayNum: { fontSize: 19 },
  dots: { flexDirection: 'row', gap: 3, marginTop: 4, height: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  wideCell: { flex: 1, paddingTop: 4, paddingHorizontal: 4, borderLeftWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  dayCircleWide: { width: 30, height: 30, borderRadius: 15, alignSelf: 'center', marginBottom: 4 },
  cellPill: { borderRadius: 5, paddingHorizontal: 5, height: 17, justifyContent: 'center', marginBottom: 1 },
  cellLine: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 17, paddingHorizontal: 2, marginBottom: 1 },
  cellDot: { width: 7, height: 7, borderRadius: 4 },
  cellText: { fontSize: 12, fontWeight: '600' },
  more: { fontSize: 11, fontWeight: '600', paddingHorizontal: 4, height: 17, lineHeight: 17 },
  sidePanel: { width: 380, borderLeftWidth: StyleSheet.hairlineWidth },
  listWrap: { flex: 1, borderTopWidth: StyleSheet.hairlineWidth, marginTop: 2 },
  listHeader: { fontSize: 15, fontWeight: '600', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 6 },
  empty: { fontSize: 20, fontWeight: '600', textAlign: 'center', marginTop: 28 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 10, gap: 12 },
  bar: { width: 5, alignSelf: 'stretch', borderRadius: 3, minHeight: 36 },
  rowTitle: { fontSize: 17, fontWeight: '600' },
  rowSub: { fontSize: 14, marginTop: 2 },
  rowTime: { fontSize: 14, fontVariant: ['tabular-nums'] },
});
