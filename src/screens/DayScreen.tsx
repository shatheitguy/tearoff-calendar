import React, { useEffect, useMemo, useRef, useState } from 'react';
import { shownTitle } from '../lib/kinds';
import { GestureResponderEvent, PanResponder, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
import { EventItem, useStore } from '../store';
import { addDays, fmtDateLong, fmtHour, fmtTime, MONTHS, sameDay, startOfDay, startOfWeek, WEEKDAY_LETTERS } from '../lib/dates';
import { GlassGroup } from '../ui/Glass';
import { BackCapsule, BottomBar, PageTransition, TopBar, useOptions } from './Chrome';
import type { NavProps } from './MonthScreen';
import { tr } from '../i18n';

const HOUR_H = 58;
const GUTTER = 58;

interface Placed { e: EventItem; top: number; height: number; col: number; cols: number }

/** Lay out overlapping timed events side by side, like iOS. */
function layout(events: EventItem[], day: Date): Placed[] {
  const dayStart = startOfDay(day).getTime();
  const items = events
    .map((e) => {
      const s = Math.max(e.start.getTime(), dayStart);
      const en = Math.min(e.end.getTime(), dayStart + 86400000);
      return { e, s, en: Math.max(en, s + 20 * 60000) };
    })
    .sort((a, b) => a.s - b.s || b.en - a.en);
  const placed: Placed[] = [];
  let cluster: { item: (typeof items)[0]; col: number }[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const cols = Math.max(0, ...cluster.map((c) => c.col)) + 1;
    for (const c of cluster) {
      placed.push({
        e: c.item.e, col: c.col, cols,
        top: ((c.item.s - dayStart) / 3600000) * HOUR_H,
        height: Math.max(((c.item.en - c.item.s) / 3600000) * HOUR_H - 2, 22),
      });
    }
    cluster = [];
  };
  for (const it of items) {
    if (it.s >= clusterEnd && cluster.length) flush();
    const used = new Set(cluster.filter((c) => c.item.en > it.s).map((c) => c.col));
    let col = 0;
    while (used.has(col)) col++;
    cluster.push({ item: it, col });
    clusterEnd = Math.max(clusterEnd, it.en);
  }
  if (cluster.length) flush();
  return placed;
}

export function DayScreen(p: NavProps & { onBack: () => void; onDailyPage: () => void }) {
  const t = useTheme();
  const options = useOptions([]);
  const store = useStore();
  const [dir, setDir] = useState(1);
  const [width, setWidth] = useState(0);
  const [now, setNow] = useState(new Date());
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const day = startOfDay(p.selected);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const h = sameDay(day, now) ? Math.max(now.getHours() - 2, 0) : 7.5;
    const id = setTimeout(() => scroll.current?.scrollTo({ y: h * HOUR_H, animated: false }), 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const events = useMemo(() => store.eventsInRange(day, addDays(day, 1)), [store, day.getTime()]);
  const allDay = events.filter((e) => e.allDay);
  const placed = useMemo(() => layout(events.filter((e) => !e.allDay), day), [events]);

  const week = Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(day), i));
  const go = useRef((n: number) => {});
  go.current = (n: number) => {
    setDir(Math.sign(n));
    p.onSelect(addDays(day, n));
  };
  const weekPan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderRelease: (_, g) => Math.abs(g.dx) > 40 && go.current(g.dx < 0 ? 7 : -7),
    }),
  ).current;
  const dayPan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 20 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      onPanResponderRelease: (_, g) => Math.abs(g.dx) > 50 && go.current(g.dx < 0 ? 1 : -1),
    }),
  ).current;

  const onTimelinePress = (ev: GestureResponderEvent) => {
    const hour = Math.floor(ev.nativeEvent.locationY / HOUR_H);
    const start = new Date(day);
    start.setHours(Math.min(Math.max(hour, 0), 23), 0, 0, 0);
    p.onAdd(start);
  };

  const colW = Math.max(width - GUTTER - 12, 0);
  const isToday = sameDay(day, now);
  const nowTop = ((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR_H;

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <TopBar>
        <BackCapsule title={MONTHS[day.getMonth()]} onPress={p.onBack} />
        <GlassGroup
          items={[
            { icon: 'document-text-outline', label: tr('Daily page'), onPress: p.onDailyPage },
            options.item,
            { icon: 'add', label: tr('New event'), onPress: () => p.onAdd(), color: t.accent },
          ]}
        />
      </TopBar>
      {options.menu}

      <View {...weekPan.panHandlers} style={[styles.weekStrip, { borderBottomColor: t.separator }]}>
        <PageTransition k={week[0].toDateString()} dir={dir}>
          <View style={{ flexDirection: 'row' }}>
            {week.map((d, i) => {
              const sel = sameDay(d, day);
              const tod = sameDay(d, now);
              return (
                <Pressable key={i} style={styles.weekCell} onPress={() => { setDir(d > day ? 1 : -1); p.onSelect(d); }}>
                  <Text style={[styles.weekLetter, { color: t.secondary }]}>{WEEKDAY_LETTERS[i]}</Text>
                  <View style={[styles.weekCircle, sel && { backgroundColor: tod ? t.accent : t.selected }]}>
                    <Text style={[styles.weekNum, { color: sel ? (tod ? '#fff' : t.selectedText) : tod ? t.accent : t.label, fontWeight: sel || tod ? '700' : '400' }]}>
                      {d.getDate()}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </PageTransition>
        <Text style={[styles.dateLine, { color: t.label }]}>{fmtDateLong(day)}</Text>
      </View>

      {allDay.length > 0 && (
        <View style={[styles.allDay, { borderBottomColor: t.separator }]}>
          <Text style={[styles.allDayLabel, { color: t.secondary }]}>{tr('all-day')}</Text>
          <View style={{ flex: 1, gap: 3 }}>
            {allDay.map((e) => (
              <Pressable key={e.key} onPress={() => p.onOpenEvent(e)} style={[styles.chip, { backgroundColor: e.color + '33' }]}>
                <Text style={[styles.chipText, { color: t.label }]} numberOfLines={1}>{shownTitle(e)}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      <ScrollView
        ref={scroll}
        contentContainerStyle={{ paddingBottom: 110 }}
        refreshControl={<RefreshControl refreshing={store.syncing} onRefresh={store.syncAll} tintColor={t.secondary} />}
      >
        <View {...dayPan.panHandlers} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: HOUR_H * 24 + 16, marginTop: 8 }}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onTimelinePress} accessibilityLabel={tr('Add event at time')} />
          {Array.from({ length: 25 }, (_, h) => (
            <View key={h} pointerEvents="none" style={[styles.hourRow, { top: h * HOUR_H }]}>
              <Text style={[styles.hourLabel, { color: t.secondary, opacity: isToday && Math.abs(nowTop - h * HOUR_H) < 14 ? 0 : 1 }]}>{fmtHour(h)}</Text>
              <View style={[styles.hourLine, { backgroundColor: t.separator }]} />
            </View>
          ))}
          {placed.map(({ e, top, height, col, cols }) => (
            <Pressable
              key={e.key}
              onPress={() => p.onOpenEvent(e)}
              style={[
                styles.block,
                {
                  top, height, left: GUTTER + (colW / cols) * col, width: colW / cols - 2,
                  backgroundColor: e.color + (t.dark ? '40' : '2E'), borderLeftColor: e.color,
                },
              ]}
            >
              <Text style={[styles.blockTitle, { color: t.label }]} numberOfLines={height > 40 ? 2 : 1}>{shownTitle(e)}</Text>
              {height > 44 && (
                <Text style={[styles.blockSub, { color: t.secondary }]} numberOfLines={1}>
                  {fmtTime(e.start)}{e.location ? ` · ${e.location}` : ''}
                </Text>
              )}
            </Pressable>
          ))}
          {isToday && (
            <View pointerEvents="none" style={[styles.nowRow, { top: nowTop }]}>
              <Text style={[styles.nowLabel, { color: t.accent }]}>{fmtTime(now).replace(/\s\S+$/, '')}</Text>
              <View style={[styles.nowDot, { backgroundColor: t.accent }]} />
              <View style={[styles.nowLine, { backgroundColor: t.accent }]} />
            </View>
          )}
        </View>
      </ScrollView>

      <BottomBar onToday={p.onToday} onCalendars={p.onCalendars} />
    </View>
  );
}

const styles = StyleSheet.create({
  weekStrip: { paddingHorizontal: 8, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  weekCell: { flex: 1, alignItems: 'center', gap: 4 },
  weekLetter: { fontSize: 12, fontWeight: '600' },
  weekCircle: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  weekNum: { fontSize: 19 },
  dateLine: { textAlign: 'center', fontSize: 15, fontWeight: '600', marginTop: 8 },
  allDay: { flexDirection: 'row', paddingVertical: 6, paddingRight: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  allDayLabel: { width: GUTTER, textAlign: 'right', paddingRight: 8, fontSize: 12, paddingTop: 4 },
  chip: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  chipText: { fontSize: 14, fontWeight: '600' },
  hourRow: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'center', height: 16, marginTop: -8 },
  hourLabel: { width: GUTTER - 8, textAlign: 'right', fontSize: 12, fontWeight: '500', paddingRight: 6 },
  hourLine: { flex: 1, height: StyleSheet.hairlineWidth },
  block: { position: 'absolute', borderRadius: 8, borderLeftWidth: 4, paddingHorizontal: 6, paddingVertical: 3, overflow: 'hidden' },
  blockTitle: { fontSize: 14, fontWeight: '700' },
  blockSub: { fontSize: 12, marginTop: 1 },
  nowRow: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'center', height: 16, marginTop: -8 },
  nowLabel: { width: GUTTER - 14, textAlign: 'right', fontSize: 12, fontWeight: '700', paddingRight: 4 },
  nowDot: { width: 9, height: 9, borderRadius: 5, marginLeft: 1 },
  nowLine: { flex: 1, height: 2 },
});
