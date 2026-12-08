// Year view, printed like a yearly wall calendar: one paper sheet with all twelve months,
// Sundays and holidays in red, and each month's special days listed underneath with their emoji.
// Tamil and Hijri lines follow the same settings as the daily page.

import React, { useMemo, useRef, useState } from 'react';
import { monthName, pname } from '../lib/pname';
import { PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
import { MONTHS, sameDay, WEEKDAYS } from '../lib/dates';
import { GlassGroup } from '../ui/Glass';
import { useLayout } from '../ui/layout';
import { BottomBar, PageTransition, TopBar, useOptions } from './Chrome';
import { loc, tr } from '../i18n';
import { useSettings } from '../settings';
import { Binding, inkBleed, PaperGrain, paperPalette, printInk, Wall } from '../ui/Paper';
import { holidaysOn, Holiday } from '../lib/holidays';
import { monthMarks, tamilYearOn } from '../lib/panchang';
import { arabicDigits, hijri, HIJRI_MONTHS } from '../lib/hijri';

export function YearScreen(p: { year: number; onChangeYear: (delta: number) => void; onOpenMonth: (m: Date) => void; onToday: () => void; onCalendars: () => void; onAdd: () => void }) {
  const t = useTheme();
  const options = useOptions([]);
  const L = useLayout();
  const { settings: s, city, lang } = useSettings();
  const pal = paperPalette(t.dark);
  const { frame, band, bandText } = printInk(t.dark);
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

  const y = p.year;
  // Every special day of the year, per month (index 0 = Jan), as [day, holidays].
  const hols = useMemo(
    () =>
      Array.from({ length: 12 }, (_, m) => {
        const days = new Date(y, m + 1, 0).getDate();
        const out: [number, Holiday[]][] = [];
        for (let d = 1; d <= days; d++) {
          const h = holidaysOn(y, m + 1, d, city, s.hijriAdjust);
          if (h.length) out.push([d, h]);
        }
        return out;
      }),
    [y, city.id, s.hijriAdjust],
  );
  const tamilYears = s.tamilDate ? [...new Set([pname(tamilYearOn(y, 1, 1, city)), pname(tamilYearOn(y, 12, 31, city))])].join(' / ') : '';
  const hijriYears = s.hijri ? [...new Set([hijri(y, 1, 1, s.hijriAdjust).year, hijri(y, 12, 31, s.hijriAdjust).year])].map((n) => (lang === 'ar' ? arabicDigits(n) : n)).join(' – ') + ' ' + tr('AH') : '';
  const heads = WEEKDAYS.map((w, i) => (lang === 'en' ? w[0] : lang === 'hi' || lang === 'ml' ? loc().letters[i] : w.slice(0, lang === 'ar' ? 2 : 1)));

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <Wall dark={t.dark} />
      <TopBar>
        <GlassGroup
          items={[
            { icon: 'chevron-back', label: tr('Previous year'), onPress: () => change.current(-1) },
            { icon: 'chevron-forward', label: tr('Next year'), onPress: () => change.current(1) },
          ]}
        />
        <GlassGroup
          items={[
            options.item,
            { icon: 'add', label: tr('New event'), onPress: p.onAdd, color: t.accent },
          ]}
        />
      </TopBar>
      {options.menu}
      <ScrollView contentContainerStyle={{ paddingBottom: 110, paddingHorizontal: 10, paddingTop: 14 }} {...pan.panHandlers}>
        <PageTransition k={String(y)} dir={dir}>
          <View style={styles.shadow}>
            <Binding dark={t.dark} rings={[0.2, 0.5, 0.8]} />
            <View style={[styles.frame, { borderColor: frame, backgroundColor: pal.paper }]}>
              <PaperGrain dark={t.dark} />
              <View style={[styles.frameInner, { borderColor: frame }]}>
                <View style={[styles.band, { backgroundColor: band }]}>
                  <Text style={[styles.bandYear, { color: bandText }, { color: bandText }]}>{y}</Text>
                  <View style={{ flex: 1, alignItems: 'flex-end' }}>
                    {!!tamilYears && <Text style={[styles.bandNote, { color: bandText }, { color: bandText }]} numberOfLines={1} adjustsFontSizeToFit>{tr('{y} year', { y: tamilYears })}</Text>}
                    {!!hijriYears && <Text style={[styles.bandNote, { color: bandText }, { color: bandText }]} numberOfLines={1}>{hijriYears}</Text>}
                  </View>
                </View>

                <View style={styles.grid}>
                  {Array.from({ length: 12 }, (_, m) => {
                    const first = new Date(y, m, 1);
                    const days = new Date(y, m + 1, 0).getDate();
                    const lead = first.getDay();
                    const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
                    while (cells.length < 42) cells.push(null);
                    const redDays = new Set(hols[m].filter(([, h]) => h.some((x) => x.major)).map(([d]) => d));
                    const marks = s.tamilDate ? monthMarks(y, m + 1, city) : null;
                    const tamilSpan = marks ? [...new Set(marks.map((k) => monthName(k.tamilMonth)))].join(' - ') : '';
                    const hijriSpan = s.hijri
                      ? [...new Set([hijri(y, m + 1, 1, s.hijriAdjust), hijri(y, m + 1, days, s.hijriAdjust)].map((h) => pname(HIJRI_MONTHS[h.month - 1])))].join(' - ')
                      : '';
                    return (
                      <Pressable
                        key={m}
                        style={[styles.month, { width: monthW }]}
                        onPress={() => p.onOpenMonth(first)}
                        accessibilityLabel={MONTHS[m]}
                      >
                        <View style={[styles.monthBand, { backgroundColor: band }]}>
                          <Text style={[styles.monthName, { color: bandText }, { color: bandText }]} numberOfLines={1}>{lang === 'en' ? MONTHS[m].toUpperCase() : MONTHS[m]}</Text>
                        </View>
                        {!!tamilSpan && <Text style={[styles.sub, { color: frame }]} numberOfLines={1} adjustsFontSizeToFit>{tamilSpan}</Text>}
                        {!!hijriSpan && <Text style={[styles.sub, { color: pal.faint }]} numberOfLines={1} adjustsFontSizeToFit>{hijriSpan}</Text>}
                        <View style={styles.row}>
                          {heads.map((h, i) => (
                            <Text key={i} style={[styles.head, { color: i === 0 ? pal.red : frame }]} numberOfLines={1}>{h}</Text>
                          ))}
                        </View>
                        {[0, 1, 2, 3, 4, 5].map((r) => (
                          <View key={r} style={styles.row}>
                            {[0, 1, 2, 3, 4, 5, 6].map((c) => {
                              const n = cells[r * 7 + c];
                              const tod = n != null && sameDay(new Date(y, m, n), today);
                              const red = c === 0 || (n != null && redDays.has(n));
                              const color = red ? pal.red : pal.ink;
                              return (
                                <View key={c} style={[styles.cell, tod && { borderColor: pal.red, borderWidth: 1.5 }]}>
                                  <Text style={[styles.num, L.wide && { fontSize: 12 }, inkBleed(color + '40'), { color }]}>{n ?? ''}</Text>
                                </View>
                              );
                            })}
                          </View>
                        ))}
                        {/* the month's special days, printed small */}
                        <Text style={[styles.legend, { color: pal.faint }]} numberOfLines={L.wide ? 3 : 2}>
                          {hols[m].map(([d, h]) => `${h[0].emoji}${d}`).join('  ')}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          </View>
        </PageTransition>
      </ScrollView>
      <BottomBar onToday={p.onToday} onCalendars={p.onCalendars} />
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: { shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, marginBottom: 12 },
  frame: { borderWidth: 4, padding: 2, borderBottomLeftRadius: 6, borderBottomRightRadius: 6, overflow: 'hidden' },
  frameInner: { borderWidth: 1, borderStyle: 'dashed' },
  band: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 4, gap: 10 },
  bandYear: { color: '#fff', fontSize: 34, fontWeight: '900', letterSpacing: 1 },
  bandNote: { color: '#fff', fontSize: 11, fontWeight: '700', textAlign: 'right' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', padding: 4 },
  month: { paddingHorizontal: 4, paddingVertical: 5 },
  monthBand: { paddingVertical: 1, borderRadius: 2 },
  monthName: { color: '#fff', fontSize: 11, fontWeight: '900', textAlign: 'center', letterSpacing: 0.5 },
  sub: { fontSize: 7, fontWeight: '700', textAlign: 'center' },
  row: { flexDirection: 'row' },
  head: { flex: 1, fontSize: 7, fontWeight: '900', textAlign: 'center', marginTop: 2 },
  cell: { flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 99, borderColor: 'transparent', borderWidth: 1.5 },
  num: { fontSize: 9, fontWeight: '800' },
  legend: { fontSize: 7, lineHeight: 10, marginTop: 2, minHeight: 20 },
});
