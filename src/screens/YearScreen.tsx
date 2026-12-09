// Year view, printed like a yearly wall calendar: one paper sheet with all twelve months,
// Sundays and holidays in red, and each month's special days listed underneath with their emoji.
// Tamil and Hijri lines follow the same settings as the daily page.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { monthName, pname } from '../lib/pname';
import { Animated, Easing, PanResponder, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { tick } from '../ui/haptic';
import { useTheme } from '../theme';
import { MONTHS, sameDay, WEEKDAYS } from '../lib/dates';
import { GlassGroup } from '../ui/Glass';
import { useLayout } from '../ui/layout';
import { BottomBar, TopBar, useOptions } from './Chrome';
import { loc, tr } from '../i18n';
import { useSettings } from '../settings';
import { Binding, PaperGrain, paperPalette, printInk, Wall } from '../ui/Paper';
import { holidaysOn, Holiday } from '../lib/holidays';
import { monthMarks, tamilYearOn } from '../lib/panchang';
import { arabicDigits, hijri, HIJRI_MONTHS } from '../lib/hijri';

export function YearScreen(p: { year: number; onChangeYear: (delta: number) => void; onOpenMonth: (m: Date) => void; onToday: () => void; onCalendars: () => void; onAdd: () => void }) {
  const t = useTheme();
  const options = useOptions([]);
  const { width } = useWindowDimensions();
  const W = width * 1.2; // how far a thrown card travels
  const wRef = useRef(W);
  wRef.current = W;

  // A deck of year cards. `pos` is where the deck stands, counted in cards from the year it opened
  // on (it only ever moves, it never jumps back), so swapping which years are mounted never needs a
  // reset frame. Each card works out its own place from pos:
  //   rel in (0, 1]:  thrown off to the left (an earlier year, coming back in on top)
  //   rel = 0:        the card on top
  //   rel in [-1, 0): waiting underneath, a little smaller and faded (the next year)
  const anchor = useRef(p.year).current;
  const pos = useRef(new Animated.Value(p.year - anchor)).current;
  const posNow = useRef(p.year - anchor);
  const grip = useRef(new Animated.Value(1)).current; // 1: held in the top half, -1: in the bottom half
  const busy = useRef(false);
  const start = useRef(0);

  // The year the deck shows is its own: the app's year can trail behind during quick swipes, and
  // drawing from it put the wrong card on top (a blank for a moment) or turned a year twice.
  const [cur, setCur] = useState(p.year);
  const reported = useRef(p.year);
  // the year moved from outside (Today): jump there
  useEffect(() => {
    if (p.year !== reported.current && !busy.current) {
      reported.current = p.year;
      setCur(p.year);
      posNow.current = p.year - anchor;
      pos.setValue(posNow.current);
    }
  }, [p.year]);

  const onChangeRef = useRef(p.onChangeYear);
  onChangeRef.current = p.onChangeYear;
  const openRef = useRef(p.onOpenMonth);
  openRef.current = p.onOpenMonth;
  const openMonth = useCallback((m: Date) => openRef.current(m), []);

  const go = (d: -1 | 0 | 1, speed = 0) => {
    const to = start.current + d;
    busy.current = true;
    if (d) tick();
    const anim = d
      ? Animated.timing(pos, { toValue: to, duration: Math.max(160, 300 - speed * 80), easing: Easing.out(Easing.cubic), useNativeDriver: true })
      : Animated.spring(pos, { toValue: to, useNativeDriver: true, tension: 170, friction: 20 });
    const mine = { to, d };
    pending.current = mine;
    // a late callback from an older throw must not land the newer one
    anim.start(() => {
      if (pending.current === mine) complete();
    });
  };
  /** The throw (or settle) still running, completed by its animation or by the next touch. */
  const pending = useRef<{ to: number; d: number } | null>(null);
  const complete = () => {
    const was = pending.current;
    if (!was) return;
    pending.current = null;
    posNow.current = was.to;
    busy.current = false;
    const yr = anchor + was.to;
    if (yr !== reported.current) {
      const d = yr - reported.current;
      reported.current = yr;
      setCur(yr);
      onChangeRef.current(d);
    }
  };
  /** Swiping again before the card has landed: it lands now, so every quick swipe turns a year. */
  const hurry = () => {
    const was = pending.current;
    if (!was) return;
    // stopping the animation can run complete() at once, so the target is read first
    pos.stopAnimation();
    pos.setValue(was.to);
    if (pending.current === was) complete();
  };
  const step = (d: -1 | 1) => {
    hurry();
    start.current = posNow.current;
    go(d);
  };

  const [box, setBox] = useState({ h: 0, card: 0 });
  const boxRef = useRef(box);
  const topY = useRef(0);
  const deckRef = useRef<React.ComponentRef<typeof View>>(null);
  boxRef.current = box;
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponderCapture: () => {
        // Touched while a card is still flying: it lands now, and this touch is the next swipe, so the
        // deck takes it at once (landing redraws the cards, and a swipe that waited for that was lost).
        const flying = pending.current !== null;
        hurry();
        return flying;
      },
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (_, g) => {
        start.current = posNow.current;
        setOpened(true); // swiping straight away: draw the neighbours now
        // held below the card's middle, it tilts the other way
        grip.setValue(g.y0 > topY.current + (boxRef.current.card * scaleRef.current) / 2 ? -1 : 1);
      },
      // the card under the finger moves exactly with it
      onPanResponderMove: (_, g) => pos.setValue(Math.max(start.current - 1, Math.min(start.current + 1, start.current - g.dx / wRef.current))),
      onPanResponderRelease: (_, g) => {
        const far = Math.abs(g.dx) > wRef.current * 0.22;
        const flick = Math.abs(g.vx) > 0.35 && Math.sign(g.vx) === Math.sign(g.dx);
        go(g.dx !== 0 && (far || flick) ? (g.dx < 0 ? 1 : -1) : 0, Math.abs(g.vx));
      },
      onPanResponderTerminate: () => go(0),
    }),
  ).current;

  // fit the whole card on screen: no scrolling
  const scale = box.h && box.card ? Math.min(1, box.h / box.card) : 1;
  const scaleRef = useRef(scale);
  scaleRef.current = scale;

  // the years either side are drawn just after this one is on screen, so the view opens at once
  // (the years either side are cheap to draw, so after that they are always there to swipe to)
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setOpened(true), 200);
    return () => clearTimeout(id);
  }, []);
  // drawn bottom to top: earlier years lie on top
  const years = opened ? [cur + 1, cur, cur - 1] : [cur];
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <Wall dark={t.dark} />
      <TopBar>
        <GlassGroup
          items={[
            { icon: 'chevron-back', label: tr('Previous year'), onPress: () => step(-1) },
            { icon: 'chevron-forward', label: tr('Next year'), onPress: () => step(1) },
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
      <View
        style={{ flex: 1, marginTop: 10, marginBottom: 96, marginHorizontal: 10 }}
        ref={deckRef}
        onLayout={(e) => {
          deckRef.current?.measureInWindow((_x: number, y: number) => (topY.current = y));
          const h = e.nativeEvent.layout.height;
          if (h !== box.h) setBox((b) => ({ ...b, h }));
        }}
        {...pan.panHandlers}
      >
        {/* hidden until measured, so it never shows unscaled for a frame */}
        <View style={{ opacity: box.h && box.card ? 1 : 0, transform: [{ scale }], transformOrigin: 'top' }}>
          {years.map((y) => {
            const rel = Animated.add(pos, anchor - y);
            const out = rel.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });
            const top = y === cur;
            return (
              <Animated.View
                key={y}
                pointerEvents={top ? 'auto' : 'none'}
                onLayout={top ? (e) => {
                  const card = e.nativeEvent.layout.height;
                  if (card !== boxRef.current.card) setBox((b) => ({ ...b, card }));
                } : undefined}
                style={[
                  top ? null : styles.stacked,
                  {
                    opacity: rel.interpolate({ inputRange: [-1, 0, 1, 1.02], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' }),
                    transform: [
                      { translateX: out.interpolate({ inputRange: [0, 1], outputRange: [0, -W] }) },
                      { translateY: out.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -14, -20] }) },
                      { rotate: Animated.multiply(out, grip).interpolate({ inputRange: [-1, 0, 1], outputRange: ['7deg', '0deg', '-7deg'] }) },
                      { scale: rel.interpolate({ inputRange: [-1, 0], outputRange: [0.92, 1], extrapolate: 'clamp' }) },
                    ],
                  },
                ]}
              >
                <YearSheet y={y} onOpenMonth={openMonth} />
              </Animated.View>
            );
          })}
        </View>
      </View>
      <BottomBar onToday={p.onToday} onCalendars={p.onCalendars} />
    </View>
  );
}

/** The panchangam month changes per month, kept: worked out once per year and city. */
const MARKS = new Map<string, ReturnType<typeof monthMarks>>();
function marksOf(y: number, m: number, city: Parameters<typeof monthMarks>[2]) {
  const key = `${y}|${m}|${city.id}`;
  let v = MARKS.get(key);
  if (!v) MARKS.set(key, (v = monthMarks(y, m, city)));
  return v;
}

/** Special days per year (and city), kept: they're the slow part of drawing a year. */
const HOLS = new Map<string, [number, Holiday[]][][]>();

/** One year printed on a card. */
const YearSheet = React.memo(function YearSheet({ y, onOpenMonth }: { y: number; onOpenMonth: (m: Date) => void }) {
  const t = useTheme();
  const L = useLayout();
  const { settings: s, city, lang } = useSettings();
  const pal = paperPalette(t.dark);
  const { frame, band, bandText } = printInk(t.dark);
  const monthW = L.split ? '16.66%' : L.wide ? '25%' : '33.33%';
  const fs = L.wide ? 12 : 9; // day numbers
  const lh = L.wide ? 22 : 16; // one week row
  const ring = lh - 1;
  const today = new Date();
  // Every special day of the year, per month (index 0 = Jan), as [day, holidays].
  const hols = useMemo(() => {
    const key = `${y}|${city.id}|${s.hijriAdjust}`;
    const hit = HOLS.get(key);
    if (hit) return hit;
    const all =
      Array.from({ length: 12 }, (_, m) => {
        const days = new Date(y, m + 1, 0).getDate();
        const out: [number, Holiday[]][] = [];
        for (let d = 1; d <= days; d++) {
          const h = holidaysOn(y, m + 1, d, city, s.hijriAdjust);
          if (h.length) out.push([d, h]);
        }
        return out;
      });
    HOLS.set(key, all);
    return all;
  }, [y, city.id, s.hijriAdjust]);
  const tamilYears = s.tamilDate ? [...new Set([pname(tamilYearOn(y, 1, 1, city)), pname(tamilYearOn(y, 12, 31, city))])].join(' / ') : '';
  const hijriYears = s.hijri ? [...new Set([hijri(y, 1, 1, s.hijriAdjust).year, hijri(y, 12, 31, s.hijriAdjust).year])].map((n) => (lang === 'ar' ? arabicDigits(n) : n)).join(' – ') + ' ' + tr('AH') : '';
  const heads = WEEKDAYS.map((w, i) => (lang === 'en' ? w[0] : lang === 'hi' || lang === 'ml' ? loc().letters[i] : w.slice(0, lang === 'ar' ? 2 : 1)));

  return (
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
                const marks = s.tamilDate ? marksOf(y, m + 1, city) : null;
                const tamilSpan = marks ? [...new Set(marks.map((k) => monthName(k.tamilMonth)))].join(' - ') : '';
                const hijriSpan = s.hijri
                  ? [...new Set([hijri(y, m + 1, 1, s.hijriAdjust), hijri(y, m + 1, days, s.hijriAdjust)].map((h) => pname(HIJRI_MONTHS[h.month - 1])))].join(' - ')
                  : '';
                return (
                  <Pressable
                    key={m}
                    style={[styles.month, { width: monthW }]}
                    onPress={() => onOpenMonth(first)}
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
                    {/* One text per weekday column, six lines tall: a month is 7 views instead of 42,
                        which is what makes a year quick to draw. Today gets a ring laid over it. */}
                    <View style={styles.row}>
                      {[0, 1, 2, 3, 4, 5, 6].map((c) => {
                        const col = [0, 1, 2, 3, 4, 5].map((r) => cells[r * 7 + c]);
                        const todayRow = col.findIndex((n) => n != null && sameDay(new Date(y, m, n), today));
                        return (
                          <View key={c} style={{ flex: 1 }}>
                            {todayRow >= 0 && <View style={[styles.ring, { top: todayRow * lh + (lh - ring) / 2, width: ring, height: ring, marginLeft: -ring / 2, borderColor: frame }]} />}
                            <Text style={[styles.col, { fontSize: fs, lineHeight: lh, color: c === 0 ? pal.red : pal.ink }]}>
                              {col.map((n, r) => (
                                <Text key={r} style={n != null && c !== 0 && redDays.has(n) ? { color: pal.red } : null}>
                                  {(n ?? ' ') + (r < 5 ? '\n' : '')}
                                </Text>
                              ))}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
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
  );
});

const styles = StyleSheet.create({
  stacked: { position: 'absolute', top: 0, left: 0, right: 0 },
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
  col: { fontWeight: '800', textAlign: 'center', includeFontPadding: false },
  ring: { position: 'absolute', left: '50%', borderRadius: 99, borderWidth: 1.5 },
  legend: { fontSize: 7, lineHeight: 10, marginTop: 2, minHeight: 20 },
});
