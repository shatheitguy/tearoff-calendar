import React, { useRef, useState } from 'react';
import { PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
import { monthWeeks, MONTHS_SHORT, sameDay } from '../lib/dates';
import { GlassGroup } from '../ui/Glass';
import { useLayout } from '../ui/layout';
import { BottomBar, PageTransition, TopBar } from './Chrome';

export function YearScreen(p: { year: number; onChangeYear: (delta: number) => void; onOpenMonth: (m: Date) => void; onToday: () => void; onCalendars: () => void; onAdd: () => void }) {
  const t = useTheme();
  const L = useLayout();
  const monthW = L.split ? '16.66%' : L.wide ? '25%' : '33.33%';
  const [dir, setDir] = useState(1);
  const today = new Date();
  const change = useRef((n: number) => {});
  change.current = (n) => {
    setDir(n);
    p.onChangeYear(n);
  };
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 20 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      onPanResponderRelease: (_, g) => Math.abs(g.dx) > 50 && change.current(g.dx < 0 ? 1 : -1),
    }),
  ).current;

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <TopBar>
        <GlassGroup
          items={[
            { icon: 'chevron-back', label: 'Previous year', onPress: () => change.current(-1) },
            { icon: 'chevron-forward', label: 'Next year', onPress: () => change.current(1) },
          ]}
        />
        <GlassGroup items={[{ icon: 'add', label: 'New event', onPress: p.onAdd, color: t.accent }]} />
      </TopBar>
      <ScrollView contentContainerStyle={{ paddingBottom: 110 }} {...pan.panHandlers}>
        <PageTransition k={String(p.year)} dir={dir}>
          <Text style={[styles.year, { color: p.year === today.getFullYear() ? t.accent : t.label }]}>{p.year}</Text>
          <View style={styles.grid}>
            {Array.from({ length: 12 }, (_, m) => {
              const isCur = p.year === today.getFullYear() && m === today.getMonth();
              return (
                <Pressable key={m} style={[styles.month, { width: monthW }, L.wide && { paddingHorizontal: 12, paddingBottom: 26 }]} onPress={() => p.onOpenMonth(new Date(p.year, m, 1))} accessibilityLabel={MONTHS_SHORT[m]}>
                  <Text style={[styles.monthName, { color: isCur ? t.accent : t.label }]}>{MONTHS_SHORT[m]}</Text>
                  {monthWeeks(p.year, m).map((week, wi) => (
                    <View key={wi} style={{ flexDirection: 'row' }}>
                      {week.map((d, di) => {
                        const show = d.getMonth() === m;
                        const tod = show && sameDay(d, today);
                        return (
                          <View key={di} style={[styles.mini, tod && { backgroundColor: t.accent }]}>
                            <Text style={[styles.miniText, L.wide && { fontSize: 12 }, { color: tod ? '#fff' : t.label, fontWeight: tod ? '700' : '500' }]}>{show ? d.getDate() : ''}</Text>
                          </View>
                        );
                      })}
                    </View>
                  ))}
                </Pressable>
              );
            })}
          </View>
        </PageTransition>
      </ScrollView>
      <BottomBar onToday={p.onToday} onCalendars={p.onCalendars} />
    </View>
  );
}

const styles = StyleSheet.create({
  year: { fontSize: 34, fontWeight: '800', paddingHorizontal: 20, marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 8 },
  month: { width: '33.33%', paddingHorizontal: 6, paddingBottom: 18 },
  monthName: { fontSize: 20, fontWeight: '700', marginBottom: 4, marginLeft: 2 },
  mini: { flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 99 },
  miniText: { fontSize: 9 },
});
