import React, { useMemo, useRef, useState } from 'react';
import { monthName as tamilMonthName, pname } from '../lib/pname';
import { shownTitle } from '../lib/kinds';
import { PanResponder, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
import { useStore, EventItem } from '../store';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, fmtDayHeader, fmtTime, MONTHS, sameDay, startOfDay, WEEKDAYS } from '../lib/dates';
import { useSettings } from '../settings';
import { monthMarks, tamilYearOn } from '../lib/panchang';
import { arabicDigits, hijri, HIJRI_MONTHS } from '../lib/hijri';
import { holidaysOn } from '../lib/holidays';
import { useLayout } from '../ui/layout';
import { GlassGroup } from '../ui/Glass';
import { BackCapsule, BottomBar, PageTransition, TopBar, useOptions } from './Chrome';
import { tr } from '../i18n';
import { PaperGrain, paperPalette, printInk, SERIF, Wall } from '../ui/Paper';
import { Sticker } from '../ui/Sticker';
import { TearPad } from '../ui/TearPad';
import type { EventKind } from '../lib/ics';
import { AddMenu } from './AddMenu';

export interface NavProps {
  selected: Date;
  onSelect: (d: Date) => void;
  onOpenEvent: (e: EventItem) => void;
  onAdd: (start?: Date, entry?: EventKind) => void;
  onToday: () => void;
  onCalendars: () => void;
}

export function MonthScreen(p: NavProps & { anchor: Date; onChangeMonth: (delta: number) => void; onOpenDay: () => void; onOpenYear: () => void }) {
  const t = useTheme();
  const options = useOptions([{ icon: 'today-outline', label: tr('Day view'), onPress: p.onOpenDay }]);
  const lastTap = useRef<{ d: Date; at: number } | null>(null);
  const [addFor, setAddFor] = useState<Date | null>(null);
  const store = useStore();
  const L = useLayout();
  const insets = useSafeAreaInsets();
  const selDay = startOfDay(p.selected);
  const dayEvents = useMemo(
    () => store.eventsInRange(selDay, addDays(selDay, 1)).filter((e) => daysCovered(e, selDay, addDays(selDay, 1)).length > 0),
    [store, selDay.getTime()],
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <Wall dark={t.dark} />
      <TopBar>
        <BackCapsule title={String(p.anchor.getFullYear())} onPress={p.onOpenYear} />
        <GlassGroup
          items={[
            options.item,
            { icon: 'add', label: tr('New event'), onPress: () => p.onAdd(), color: t.accent },
          ]}
        />
      </TopBar>
      {options.menu}
      <AddMenu date={addFor} onClose={() => setAddFor(null)} onPick={(k) => addFor && p.onAdd(addFor, k)} />

      <View style={{ flex: 1, flexDirection: L.split ? 'row' : 'column' }}>
        <View style={L.wide ? { flex: L.split ? 1 : 2.4, paddingBottom: L.split ? Math.max(insets.bottom, 12) + 58 : 0 } : undefined}>
          <TearPad
            fill={L.wide}
            dark={t.dark}
            rings={[0.2, 0.5, 0.8]}
            pageKey={p.anchor.getTime()}
            onTurn={(dir) => p.onChangeMonth(dir)}
            used={(o) => new Date(p.anchor.getFullYear(), p.anchor.getMonth() + o + 1, 1) <= startOfDay(new Date())}
            style={styles.pad}
            left={(11 - p.anchor.getMonth()) / 11}
            render={(o) => (
              <MonthSheet
                anchor={new Date(p.anchor.getFullYear(), p.anchor.getMonth() + o, 1)}
                selected={p.selected}
                wide={L.wide}
                onPressDay={(d, isSel) => {
                  // a second tap on the chosen day, or a quick double tap, opens it
                  const now = Date.now();
                  const twice = lastTap.current && sameDay(lastTap.current.d, d) && now - lastTap.current.at < 450;
                  lastTap.current = { d, at: now };
                  if (isSel || twice) p.onOpenDay();
                  else p.onSelect(d);
                }}
                onLongPressDay={(d) => {
                  p.onSelect(d);
                  setAddFor(d);
                }}
              />
            )}
          />
        </View>

        <View style={[L.split ? [styles.sidePanel, { borderLeftColor: t.separator }] : styles.listWrap, { borderTopColor: t.separator }]}>
          <ScrollView
            contentContainerStyle={{ paddingBottom: 120 }}
            refreshControl={<RefreshControl refreshing={store.syncing} onRefresh={store.syncAll} tintColor={t.secondary} />}
          >
            <Text style={[styles.listHeader, { color: t.secondary }]}>{fmtDayHeader(p.selected)}</Text>
            {dayEvents.length === 0 ? (
              <Text style={[styles.empty, { color: t.tertiary }]}>{tr('No Events')}</Text>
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

/** One printed month sheet on the pad, laid out like a Tamil wall "sheet" calendar. */
/** Redraws only when its month, the selected day or the width class changes. */
const MonthSheet = React.memo(MonthSheetBody, (a, b) => a.anchor.getTime() === b.anchor.getTime() && a.selected.getTime() === b.selected.getTime() && a.wide === b.wide);

function MonthSheetBody({ anchor, selected, wide, onPressDay, onLongPressDay }: { anchor: Date; selected: Date; wide: boolean; onPressDay: (d: Date, isSel: boolean) => void; onLongPressDay: (d: Date) => void }) {
  const t = useTheme();
  const store = useStore();
  const { settings: s, city, lang } = useSettings();
  const pal = paperPalette(t.dark);
  const { frame, band, bandText } = printInk(t.dark);
  const y = anchor.getFullYear();
  const m = anchor.getMonth();
  const today = new Date();
  const days = new Date(y, m + 1, 0).getDate();
  const lead = new Date(y, m, 1).getDay();

  // Five rows; when the month spills into a sixth week, that day shares the box above it (24/31).
  const slots: (Date | null)[] = Array(35).fill(null);
  const extra: (Date | null)[] = Array(35).fill(null);
  for (let d = 1; d <= days; d++) {
    const i = lead + d - 1;
    if (i < 35) slots[i] = new Date(y, m, d);
    else extra[i - 7] = new Date(y, m, d);
  }

  const marks = useMemo(() => (s.tamilDate || s.panchang ? monthMarks(y, m + 1, city) : null), [y, m, city.id, s.tamilDate, s.panchang]);
  const hols = useMemo(() => Array.from({ length: days }, (_, i) => holidaysOn(y, m + 1, i + 1, city, s.hijriAdjust)), [y, m, city.id, s.hijriAdjust]);
  const byDay = useMemo(() => {
    const from = new Date(y, m, 1);
    const to = new Date(y, m + 1, 1);
    const out = new Map<number, EventItem[]>();
    for (const e of store.eventsInRange(from, to)) {
      for (const d of daysCovered(e, from, to)) out.set(d.getDate(), [...(out.get(d.getDate()) ?? []), e]);
    }
    return out;
  }, [store, y, m]);

  // Header extras follow the same settings as the daily page.
  const tamilSpan = marks && s.tamilDate ? uniq(marks.map((k) => tamilMonthName(k.tamilMonth))).join(' - ') : '';
  const hijriSpan = s.hijri
    ? uniq([hijri(y, m + 1, 1, s.hijriAdjust), hijri(y, m + 1, days, s.hijriAdjust)].map((h) => pname(HIJRI_MONTHS[h.month - 1]))).join(' - ')
    : '';
  const tamilYear = s.tamilDate ? tamilYearOn(y, m + 1, 15, city) : null;
  const monthName = MONTHS[m];
  const notes = [tamilSpan, hijriSpan, tamilYear ? tr('{y} year', { y: pname(tamilYear) }) : ''].filter(Boolean).join('  ·  ');

  // Plain printed tiles: the paper shows through as thin gutters between them, each tile just a
  // whisper of ink darker. Days from other months are greyed a little more, as printers do.
  // On black paper the empty tiles are the faintest, so they don't show up as grey boxes.
  const tileOn = t.dark ? 0.06 : 0.035;
  const tileOff = t.dark ? 0.025 : 0.07;

  const dayFace = (d: Date, second: boolean) => {
    const n = d.getDate();
    const c = d.getDay();
    const hol = hols[n - 1];
    const red = c === 0 || hol.some((h) => h.major);
    const color = red ? pal.red : pal.ink; // black numbers (white in dark), red Sundays and holidays
    const isToday = sameDay(d, today);
    return (
      <View style={[styles.numRing, second ? styles.numRingSmall : wide && styles.numRingWide, isToday && { borderColor: frame, transform: [{ rotate: '-8deg' }] }]}>
        <Text style={[styles.num, second && styles.numSmall, wide && !second && styles.numWide, { color }]}>{n}</Text>
      </View>
    );
  };

  return (
    <View style={[styles.sheet, { backgroundColor: pal.paper }, wide ? { flex: 1 } : null]}>
      <PaperGrain dark={t.dark} />
      {/* title, centred and light, like a printed wall calendar */}
      <Text style={[styles.title, { color: pal.ink }]} numberOfLines={1} adjustsFontSizeToFit>
        {(lang === 'en' ? monthName.toUpperCase() : monthName) + '  ' + y}
      </Text>
      {!!notes && <Text style={[styles.titleNote, { color: frame }]} numberOfLines={1} adjustsFontSizeToFit>{notes}</Text>}

      {/* weekday band */}
      <View style={styles.heads}>
        {WEEKDAYS.map((w, i) => (
          <View key={i} style={styles.head}>
            <View style={[StyleSheet.absoluteFill, { backgroundColor: i === 0 ? pal.red : band, opacity: 1 }]} />
            <Text style={[styles.headText, { color: bandText }]} numberOfLines={1} adjustsFontSizeToFit>
              {lang === 'en' ? w.toUpperCase() : w}
            </Text>
          </View>
        ))}
      </View>

      {/* five rows of tiles */}
      <View style={[styles.grid, wide ? { flex: 1 } : null]}>
        {[0, 1, 2, 3, 4].map((r) => (
          <View key={r} style={[styles.week, wide ? { flex: 1 } : { height: 70 }]}>
            {[0, 1, 2, 3, 4, 5, 6].map((c) => {
              const d = slots[r * 7 + c];
              const tint = <View style={[StyleSheet.absoluteFill, { backgroundColor: pal.ink, opacity: d ? tileOn : tileOff }]} />;
              // the same kind of element as a day tile: when a quick swipe turns the page, the tile under
              // the finger must not be swapped for another kind (Android would drop the rest of the swipe)
              if (!d) return <Pressable key={c} disabled accessible={false} style={styles.box}>{tint}</Pressable>;
              const d2 = extra[r * 7 + c];
              const n = d.getDate();
              const mk = marks?.[n - 1];
              const hol = hols[n - 1];
              const minor = s.panchang ? mk?.observances.filter((o) => !hol.some((h) => h.en === o.en)) ?? [] : [];
              const isSel = sameDay(d, selected) || (!!d2 && sameDay(d2, selected));
              const evs = byDay.get(n) ?? [];
              const hj = s.hijri ? hijri(y, m + 1, n, s.hijriAdjust) : null;
              const note = hol[0] ? pname(hol[0]) : minor[0] ? pname(minor[0]) : '';
              const hol2 = d2 ? hols[d2.getDate() - 1] : [];
              return (
                <Pressable
                  key={c}
                  onPress={() => onPressDay(d, sameDay(d, selected))}
                  onLongPress={() => onLongPressDay(d)}
                  delayLongPress={420}
                  style={[styles.box, isSel && { borderColor: frame, borderWidth: 1.5 }]}
                  accessibilityLabel={`${fmtDayHeader(d)}${note ? ', ' + note : ''}, ${evs.length} events`}
                >
                  {tint}
                  {isSel && <View style={[StyleSheet.absoluteFill, { backgroundColor: frame, opacity: t.dark ? 0.14 : 0.1 }]} />}
                  {hol[0] && (
                    <View style={styles.sticker}>
                      <Sticker emoji={hol[0].emoji} size={wide ? 26 : 17} dark={t.dark} seed={n} />
                    </View>
                  )}
                  {s.panchang && (mk?.tithi === 14 || mk?.tithi === 29) && (
                    <View style={[styles.moon, { borderColor: pal.ink, backgroundColor: mk.tithi === 29 ? pal.ink : 'transparent' }]} />
                  )}
                  {d2 ? (
                    // two days share the box, split corner to corner
                    <View style={{ flex: 1 }}>
                      <View style={[styles.split, { backgroundColor: pal.faint }]} />
                      <View style={{ flex: 1, alignItems: 'flex-start', justifyContent: 'flex-start' }}>{dayFace(d, true)}</View>
                      <Pressable onPress={() => onPressDay(d2, sameDay(d2, selected))} onLongPress={() => onLongPressDay(d2)} delayLongPress={420} style={{ flex: 1, alignItems: 'flex-end', justifyContent: 'flex-end' }}>
                        {dayFace(d2, true)}
                      </Pressable>
                      {hol2[0] && (
                        <View style={[styles.sticker, { top: undefined, right: undefined, left: 1, bottom: 1 }]}>
                          <Sticker emoji={hol2[0].emoji} size={14} dark={t.dark} seed={d2.getDate()} />
                        </View>
                      )}
                    </View>
                  ) : (
                    <>
                      <View style={styles.numWrap}>{dayFace(d, false)}</View>
                      {!!note && (
                        <Text style={[styles.note, { color: hol[0]?.major ? pal.red : pal.faint }]} numberOfLines={wide ? 1 : 2} adjustsFontSizeToFit minimumFontScale={0.85}>{note}</Text>
                      )}
                      {wide && evs.slice(0, 2).map((e) => <CellEvent key={e.key} e={e} />)}
                      <View style={styles.foot}>
                        <Text style={[styles.small, { color: pal.faint }]}>{hj ? (lang === 'ar' ? arabicDigits(hj.day) : String(hj.day)) : ''}</Text>
                        {!wide && evs.length > 0 && (
                          <View style={styles.dots}>
                            {evs.slice(0, 3).map((e) => <View key={e.key} style={[styles.dot, { backgroundColor: e.color }]} />)}
                          </View>
                        )}
                        <Text style={[styles.small, { color: pal.faint, textAlign: 'right' }]}>{s.tamilDate && mk ? String(mk.tamilDay) : ''}</Text>
                      </View>
                    </>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const uniq = (a: string[]) => [...new Set(a)];

/** One line inside a tablet month cell: tinted pill for all-day, dot + title for timed. */
function CellEvent({ e }: { e: EventItem }) {
  const t = useTheme();
  if (e.allDay) {
    return (
      <View style={[styles.cellPill, { backgroundColor: e.color + (t.dark ? '55' : '33') }]}>
        <Text style={[styles.cellText, { color: t.label }]} numberOfLines={1}>{shownTitle(e)}</Text>
      </View>
    );
  }
  return (
    <View style={styles.cellLine}>
      <View style={[styles.cellDot, { backgroundColor: e.color }]} />
      <Text style={[styles.cellText, { color: t.label, flex: 1 }]} numberOfLines={1}>{shownTitle(e)}</Text>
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
        <Text style={[styles.rowTitle, { color: t.label }]} numberOfLines={1}>{shownTitle(e)}</Text>
        {!!e.location && <Text style={[styles.rowSub, { color: t.secondary }]} numberOfLines={1}>{e.location}</Text>}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        {e.allDay ? (
          <Text style={[styles.rowTime, { color: t.secondary }]}>{tr('all-day')}</Text>
        ) : (
          <>
            <Text style={[styles.rowTime, { color: t.label }]}>{startsToday ? fmtTime(e.start) : tr('cont.')}</Text>
            <Text style={[styles.rowTime, { color: t.secondary }]}>{endsToday ? fmtTime(e.end) : '…'}</Text>
          </>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pad: { marginHorizontal: 10 },
  sheet: { padding: 8, paddingTop: 10, borderBottomLeftRadius: 1.5, borderBottomRightRadius: 1.5, overflow: 'hidden' },
  title: { fontFamily: SERIF, fontSize: 30, fontWeight: '300', letterSpacing: 3, textAlign: 'center' },
  titleNote: { fontSize: 12, fontWeight: '700', textAlign: 'center', marginTop: 1 },
  heads: { flexDirection: 'row', gap: 2, marginTop: 6 },
  head: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 3, paddingHorizontal: 1, overflow: 'hidden' },
  headText: { color: '#fff', fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  headSub: { color: '#fff', fontSize: 9, fontWeight: '700' },
  grid: { gap: 2, marginTop: 2 },
  week: { flexDirection: 'row', gap: 2 },
  box: { flex: 1, paddingHorizontal: 2, paddingTop: 1, overflow: 'hidden', borderColor: 'transparent', borderWidth: 1.5 },
  sticker: { position: 'absolute', top: 1, right: 1, zIndex: 2 },
  note: { fontSize: 8.5, fontWeight: '700', textAlign: 'center', lineHeight: 9.5 },
  moon: { position: 'absolute', top: 3, left: 3, width: 7, height: 7, borderRadius: 4, borderWidth: 1 },
  numWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  // rings tall enough for the serif digits' full line, so nothing is clipped at the bottom
  numRing: { minWidth: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderColor: 'transparent', borderWidth: 2 },
  numRingWide: { minWidth: 48, height: 48, borderRadius: 24 },
  numRingSmall: { minWidth: 26, height: 26, borderRadius: 13, borderWidth: 1.5 },
  num: { fontFamily: SERIF, fontSize: 25, lineHeight: 31, fontWeight: '700', includeFontPadding: false, textAlignVertical: 'center' },
  numWide: { fontSize: 30, lineHeight: 37 },
  numSmall: { fontSize: 15, lineHeight: 19 },
  split: { position: 'absolute', left: '50%', top: '-20%', width: StyleSheet.hairlineWidth * 2, height: '140%', transform: [{ rotate: '45deg' }], opacity: 0.6 },
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 12 },
  small: { fontSize: 9.5, fontWeight: '800', minWidth: 10 },
  dots: { flexDirection: 'row', gap: 2 },
  dot: { width: 4, height: 4, borderRadius: 2 },
  cellPill: { borderRadius: 4, paddingHorizontal: 4, height: 15, justifyContent: 'center', marginBottom: 1 },
  cellLine: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 15, paddingHorizontal: 1, marginBottom: 1 },
  cellDot: { width: 6, height: 6, borderRadius: 3 },
  cellText: { fontSize: 10, fontWeight: '600' },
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
