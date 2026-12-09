// Daily tear-off page: one paper sheet per day. Pull the page down (or left) to rip it
// off the pad and reveal tomorrow; pull up (or right) to bring yesterday back.
// The page is minimal by default; Tamil, panchangam, Hijri and prayer sections are
// switched on in Settings.

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { cityName } from '../lib/cityNames';
import { shownTitle } from '../lib/kinds';
import { monthName, pname } from '../lib/pname';
import { Animated, Easing, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { inkBleed, PaperGrain, paperPalette, printInk, SERIF, Wall } from '../ui/Paper';
import { TearPad, useNoTear } from '../ui/TearPad';
import { Flourish, gold, isNewYear, NewYearDecor } from '../ui/NewYear';
import { Sticker } from '../ui/Sticker';
import { holidaysOn } from '../lib/holidays';
import { EventItem, useStore } from '../store';
import { useSettings, Settings } from '../settings';
import { tr, getLang } from '../i18n';
import { addDays, fmtTime, MONTHS, sameDay, startOfDay, WEEKDAYS } from '../lib/dates';
import { panchang, fmtClock, moonPhase, Panchang, Span } from '../lib/panchang';
import { sunEvent } from '../lib/astro';
import { zonedToDate } from '../lib/ics';
import { hijri, HIJRI_MONTHS, arabicDigits } from '../lib/hijri';
import { autoMethod, DayPrayers, prayerTimes, PRAYERS } from '../lib/prayer';
import { City } from '../lib/cities';
import { GlassGroup } from '../ui/Glass';
import { useLayout } from '../ui/layout';
import { BackCapsule, BottomBar, TopBar, useOptions } from './Chrome';
import type { NavProps } from './MonthScreen';

// Printed-pad inks. The sheet is always paper (dimmed a little in dark mode), so the inks don't change.
// Printed inks per theme: dark mode is a dark sheet with light ink.


// --- data for one page ------------------------------------------------------

interface PageData {
  date: Date;
  pan: Panchang | null;
  sunrise: Date | null;
  sunset: Date | null;
  hijri: ReturnType<typeof hijri> | null;
}

const pageCache = new Map<string, PageData>();

function pageData(date: Date, city: City, s: Settings): PageData {
  const y = date.getFullYear(), m = date.getMonth() + 1, d = date.getDate();
  const key = `${y}-${m}-${d}|${city.id}|${s.tamilDate || s.panchang}|${s.hijri ? s.hijriAdjust : 'x'}`;
  const hit = pageCache.get(key);
  if (hit) return hit;
  const pan = s.tamilDate || s.panchang ? panchang(y, m, d, city) : null;
  const noon = zonedToDate(y, m, d, 12, 0, 0, city.tz);
  const out: PageData = {
    date,
    pan,
    sunrise: pan?.sunrise ?? sunEvent(noon, city.lat, city.lon, 'rise'),
    sunset: pan?.sunset ?? sunEvent(noon, city.lat, city.lon, 'set'),
    hijri: s.hijri ? hijri(y, m, d, s.hijriAdjust) : null,
  };
  if (pageCache.size > 60) pageCache.clear();
  pageCache.set(key, out);
  return out;
}

// Prayer times already worked out, so a page that mounts again (swiping, tearing,
// sticking back) shows them in its first frame instead of flashing "…".
const PRAYER_MEM = new Map<string, DayPrayers>();

function usePrayers(date: Date, city: City, s: Settings): DayPrayers | null | 'loading' {
  const method = s.prayerMethod === 'auto' ? autoMethod(city.country) : s.prayerMethod;
  const key = `${date.toDateString()}|${city.id}|${method}|${s.asrSchool}`;
  const [state, setState] = useState<{ key: string; v: DayPrayers | null | 'loading' }>(() => ({ key, v: PRAYER_MEM.get(key) ?? 'loading' }));
  const known = PRAYER_MEM.get(key);
  useEffect(() => {
    if (!s.prayer || PRAYER_MEM.has(key)) return;
    let alive = true;
    prayerTimes(city, method, s.asrSchool, date.getFullYear(), date.getMonth() + 1, date.getDate()).then((v) => {
      if (v) {
        if (PRAYER_MEM.size > 400) PRAYER_MEM.clear();
        PRAYER_MEM.set(key, v);
      }
      if (alive) setState({ key, v });
    });
    return () => {
      alive = false;
    };
  }, [key, s.prayer]);
  if (known) return known;
  return state.key === key ? state.v : 'loading';
}

// --- screen -----------------------------------------------------------------

/** Share of the year's daily sheets still under this one: 1 on 1 January, 0 on 31 December. */
function daysLeftInYear(day: Date) {
  const y = day.getFullYear();
  const end = new Date(y, 11, 31).getTime();
  const total = Math.round((end - new Date(y, 0, 1).getTime()) / 86400000);
  return Math.round((end - startOfDay(day).getTime()) / 86400000) / total;
}

export function DailyPageScreen(p: NavProps & { onBack: () => void; onTimeline: () => void }) {
  const t = useTheme();
  const options = useOptions([]);
  const L = useLayout();
  const insets = useSafeAreaInsets();
  const day = startOfDay(p.selected);
  // the day a quick second swipe turns from: two turns can land before the screen redraws
  const dayRef = useRef(day);
  dayRef.current = day;
  const pal = paperPalette(t.dark);

  const pageW = Math.min(L.width - 24, L.wide ? 620 : 9999);

  return (
    <View style={{ flex: 1, backgroundColor: pal.desk }}>
      <Wall dark={t.dark} />
      <TopBar>
        <BackCapsule title={MONTHS[day.getMonth()]} onPress={p.onBack} />
        <GlassGroup
          items={[
            { icon: 'time-outline', label: tr('Timeline'), onPress: p.onTimeline },
            options.item,
            { icon: 'add', label: tr('New event'), onPress: () => p.onAdd(), color: t.accent },
          ]}
        />
      </TopBar>
      {options.menu}

      <View style={{ flex: 1, alignItems: 'center', paddingBottom: Math.max(insets.bottom, 12) + 62 }}>
        <TearPad
          fill
          dark={t.dark}
          pageKey={day.getTime()}
          onTurn={(dir) => {
            dayRef.current = addDays(dayRef.current, dir);
            p.onSelect(dayRef.current);
          }}
          used={(o) => addDays(day, o) < startOfDay(new Date())}
          style={{ width: pageW }}
          left={daysLeftInYear(day)}
          render={(o, h) => (h > 0 ? <Page date={addDays(day, o)} height={h} width={pageW} onOpenEvent={p.onOpenEvent} /> : null)}
        />
      </View>

      <BottomBar onToday={p.onToday} onCalendars={p.onCalendars} />
    </View>
  );
}

// --- one paper page ---------------------------------------------------------

/**
 * A sheet only redraws when its date or size changes (or the settings/store it reads do):
 * the pad re-renders around it during a tear and must not re-lay-out three full pages.
 */
/** Measured content height per sheet (date, width, what is shown). */
const FIT = new Map<string, number>();

const Page = React.memo(PageBody, (a, b) => a.date.getTime() === b.date.getTime() && a.height === b.height && a.width === b.width);

function PageBody({ date, height, width, onOpenEvent }: { date: Date; height: number; width: number; onOpenEvent: (e: EventItem) => void }) {
  const noTear = useNoTear(); // swipes on the events list never tear the page
  const t = useTheme();
  const { settings: s, city } = useSettings();
  const store = useStore();
  const data = useMemo(() => pageData(date, city, s), [date.getTime(), city.id, s.tamilDate, s.panchang, s.hijri, s.hijriAdjust]);
  const prayers = usePrayers(date, city, s);
  const events = useMemo(() => store.eventsInRange(date, addDays(date, 1)).slice(0, 3), [store, date.getTime()]);
  // A sheet moves between layers while it is torn or stuck back, and React rebuilds it there.
  // Remember its measured height so the rebuilt sheet is drawn at the right size from its first frame
  // (otherwise it shows full size for a frame and then visibly shrinks).
  const fitKey = `${date.getTime()}|${width}|${s.tamilDate}|${s.hijri}|${s.panchang}|${s.prayer}|${getLang()}|${events.length}`;
  const [contentH, setContentH] = useState(() => FIT.get(fitKey) ?? 0);
  const measured = FIT.get(fitKey);
  const fitH = measured ?? contentH;

  const dark = t.dark;
  const { paper, ink, faint, rule, red, banner, border, desk } = paperPalette(dark);
  const { frame: blue, band, bandText } = printInk(dark);
  // the same faint ink tint the month sheet's tiles use, so both pages look printed together
  const wash = <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: ink, opacity: dark ? 0.05 : 0.035 }]} />;
  const sunday = date.getDay() === 0;
  const hol = holidaysOn(date.getFullYear(), date.getMonth() + 1, date.getDate(), city, s.hijriAdjust);
  const ny = isNewYear(date);
  // printed like a real pad: black numbers, red on Sundays and holidays (gold on 1 January)
  const numColor = ny ? gold(dark) : sunday || hol.some((h) => h.major) ? red : ink;
  const headColor = ny ? numColor : blue; // month name and rule keep the accent
  // With nothing optional switched on, let the date fill the sheet like a real tear-off pad.
  const extras = [s.tamilDate || s.hijri, s.panchang, s.prayer].filter(Boolean).length;
  const bigSize = Math.min(extras === 0 ? Math.min(height * 0.42, 260) : extras === 1 ? 170 : 150, width * 0.6);
  const tz = city.tz;
  const doy = Math.round((startOfDay(date).getTime() - new Date(date.getFullYear(), 0, 1).getTime()) / 86400000) + 1;
  const daysInYear = new Date(date.getFullYear(), 1, 29).getMonth() === 1 ? 366 : 365;
  const isToday = sameDay(date, new Date());

  // Shrink the whole sheet (never grow) when the optional sections don't fit.
  // room inside the sheet: minus the top padding and a bottom margin (the gold frame on 1 January)
  const room = height - (ny ? 26 + 20 : 16 + 8);
  const scale = fitH > room ? Math.max(room / fitH, 0.6) : 1;

  const cell = [styles.cell, { borderColor: rule }];
  const lab = [styles.lab, { color: faint }];
  const val = [styles.val, { color: ink }];

  return (
    <View style={[styles.page, ny && styles.pageNY, { height, backgroundColor: paper, borderColor: border }]}>
      <PaperGrain dark={dark} />
      {ny && <NewYearDecor width={width} height={height} dark={dark} ink={blue} />}
      <View pointerEvents="none" style={styles.perforation}>
        {Array.from({ length: Math.floor(width / 11) }, (_, i) => (
          <View key={i} style={[styles.hole, { backgroundColor: desk }]} />
        ))}
      </View>
      <View
        style={{ transform: [{ scale }], transformOrigin: 'top' }}
        onLayout={(e) => {
          const hgt = e.nativeEvent.layout.height;
          FIT.set(fitKey, hgt);
          if (hgt !== contentH) setContentH(hgt);
        }}
      >
        {/* month + year */}
        <View style={styles.headRow}>
          <Text style={[styles.month, { color: headColor }]}>{MONTHS[date.getMonth()].toUpperCase()}</Text>
          <Text style={[styles.year, { color: ny ? numColor : ink }]}>{date.getFullYear()}</Text>
        </View>
        <View style={[styles.hr, { backgroundColor: headColor }]} />

        {/* big number, weekday, moon */}
        <View style={styles.bigRow}>
          <View style={{ flex: 1, alignItems: 'center' }}>
            {/* festival sticker pressed onto the corner of the date */}
            {!ny && hol[0] && (
              <View style={{ position: 'absolute', left: '4%', top: ny ? 30 : bigSize * 0.08, zIndex: 2 }}>
                <Sticker emoji={hol[0].emoji} size={Math.round(Math.min(64, bigSize * 0.36))} dark={dark} seed={date.getDate()} />
              </View>
            )}
            {ny && <Text style={[styles.greet, { color: blue }]} numberOfLines={1} adjustsFontSizeToFit>{tr('Happy New Year')}</Text>}
            <Text style={[styles.big, inkBleed(numColor + '66'), { color: numColor, fontSize: bigSize, lineHeight: bigSize * 1.07 }]} adjustsFontSizeToFit numberOfLines={1}>{date.getDate()}</Text>
            <Text style={[styles.weekday, { color: numColor }]}>{WEEKDAYS[date.getDay()].toUpperCase()}</Text>
            {ny && <Flourish color={numColor} />}
            {hol.filter((h) => !(ny && h.en === "New Year's Day")).map((h) => (
              <Text key={h.en} style={[styles.holiday, { color: h.major ? red : ink }]} numberOfLines={1} adjustsFontSizeToFit>
                {`${h.emoji}  ${pname(h)}`}
              </Text>
            ))}
            {isToday && <Text style={[styles.today, { color: blue }]}>{tr('Today')}</Text>}
          </View>
          <View style={{ alignItems: 'center', width: 96 }}>
            <Moon date={data.sunrise ?? date} size={62} dark={dark} />
            {data.pan && s.panchang && <Text style={[styles.tiny, { color: faint, marginTop: 6 }]} numberOfLines={2}>{pname(data.pan.tithi[data.pan.tithi.length - 1].name)}</Text>}
          </View>
        </View>

        {/* Tamil / Hijri boxes */}
        {(s.tamilDate || s.hijri) && (
          <View style={[styles.boxRow, { borderColor: rule }]}>
            {wash}
            {s.tamilDate && data.pan && (
              <View style={[cell, { flex: 1 }]}>
                <Text style={lab}>{tr('Tamil calendar')}</Text>
                <Text style={[styles.boxBig, { color: ink }]} numberOfLines={1} adjustsFontSizeToFit>{monthName(data.pan.tamilMonth)} {data.pan.tamilDay}</Text>
                <Text style={[styles.boxSub, { color: faint }]}>{tr('{y} year', { y: pname(data.pan.tamilYear) })}</Text>
              </View>
            )}
            {s.hijri && data.hijri && (
              <View style={[cell, { flex: 1 }]}>
                <Text style={lab}>{tr('Hijri calendar')}</Text>
                <Text style={[styles.boxBig, { color: ink }, getLang() === 'ar' && { writingDirection: 'rtl' }]} numberOfLines={1} adjustsFontSizeToFit>
                  {getLang() === 'ar'
                    ? `${arabicDigits(data.hijri.day)} ${HIJRI_MONTHS[data.hijri.month - 1].ar} ${arabicDigits(data.hijri.year)}`
                    : `${data.hijri.day} ${pname(HIJRI_MONTHS[data.hijri.month - 1])} ${data.hijri.year}`}
                </Text>
                <Text style={[styles.boxSub, { color: faint }]}>{tr('AH')}</Text>
              </View>
            )}
          </View>
        )}

        {/* Panchangam */}
        {s.panchang && data.pan && (
          <View style={[styles.table, { borderColor: rule }]}>
            {wash}
            {data.pan.observances.length > 0 && (
              <View style={styles.banner}>
                {/* accent band, like the month sheet's weekday row */}
                <View style={[StyleSheet.absoluteFill, { backgroundColor: band, opacity: 1 }]} />
                <Text style={[styles.bannerText, { color: bandText }]} numberOfLines={1}>
                  {data.pan.observances.map(pname).join('  ·  ')}
                </Text>
              </View>
            )}
            <SpanRow label={tr('Tithi')} spans={data.pan.tithi} tz={tz} ink={ink} faint={faint} rule={rule} />
            <SpanRow label={tr('Nakshatra')} spans={data.pan.nakshatra} tz={tz} ink={ink} faint={faint} rule={rule} />
            <SpanRow label={tr('Yogam')} spans={data.pan.yoga} tz={tz} ink={ink} faint={faint} rule={rule} />
            <SpanRow label={tr('Karanam')} spans={data.pan.karana} tz={tz} ink={ink} faint={faint} rule={rule} />
            <View style={[styles.timesRow, { borderTopColor: rule }]}>
              {(
                [
                  ['Rahu kalam', data.pan.rahu],
                  ['Yamagandam', data.pan.yamagandam],
                  ['Kuligai', data.pan.kuligai],
                ] as const
              ).map(([k, per]) => (
                <View key={k} style={[styles.timeCell, { borderColor: rule }]}>
                  <Text style={lab}>{tr(k)}</Text>
                  <Text style={[styles.timeVal, { color: ink }]}>{per ? `${fmtClock(per.start, tz)}` : '—'}</Text>
                  <Text style={[styles.tiny, { color: faint }]}>{per ? `– ${fmtClock(per.end, tz)}` : ''}</Text>
                </View>
              ))}
            </View>
            <View style={[styles.spanRow, { borderTopColor: rule }]}>
              <Text style={[lab, { width: 92, fontSize: 9.5 }]} numberOfLines={1} adjustsFontSizeToFit>{tr('Chandrashtamam')}</Text>
              <Text style={[styles.spanText, { color: ink }]} numberOfLines={1}>
                {data.pan.chandrashtamam.map(pname).join(' → ')}
              </Text>
            </View>
            <Text style={[styles.tiny, { color: faint, textAlign: 'center', paddingVertical: 3 }]}>
              {pname(data.pan.paksha)} · {tr('Thirukanitham')}
            </Text>
          </View>
        )}

        {/* Prayer times */}
        {s.prayer && (
          <View style={[styles.boxRow, { borderColor: rule }]}>
            {wash}
            {prayers === 'loading' || !prayers ? (
              <View style={[cell, { flex: 1 }]}>
                <Text style={lab}>{tr('Prayer times')}</Text>
                <Text style={[styles.tiny, { color: faint }]}>
                  {prayers === 'loading' ? '…' : tr('Prayer times need an internet connection the first time each month.')}
                </Text>
              </View>
            ) : (
              PRAYERS.map((k) => (
                <View key={k} style={[cell, { flex: 1, alignItems: 'center', paddingHorizontal: 2 }]}>
                  <Text style={lab} numberOfLines={1}>{tr(k)}</Text>
                  <Text style={[styles.prayerVal, { color: ink }]} numberOfLines={1} adjustsFontSizeToFit>
                    {fmtClock(prayers[k], tz, true)}
                  </Text>
                </View>
              ))
            )}
          </View>
        )}

        {/* Sun + day of year (always) */}
        <View style={[styles.sunRow, { borderColor: rule }]}>
          {wash}
          <Text style={[styles.sunText, { color: ink }]}>☀︎ {tr('Sunrise')} {fmtClock(data.sunrise, tz)}</Text>
          <Text style={[styles.sunText, { color: ink }]}>☾ {tr('Sunset')} {fmtClock(data.sunset, tz)}</Text>
        </View>
        <Text style={[styles.tiny, { color: faint, textAlign: 'center', marginTop: 4 }]}>
          {tr('Day {n} of the year', { n: doy })} · {tr('{n} days left', { n: daysInYear - doy })} · {cityName(city)}
        </Text>

        {/* your events */}
        {events.length > 0 && (
          <View {...noTear} style={[styles.events, { borderColor: rule }]}>
            {events.map((e) => (
              <Pressable key={e.key} onPress={() => onOpenEvent(e)} style={styles.eventRow}>
                <View style={[styles.eventDot, { backgroundColor: e.color }]} />
                <Text style={[styles.eventText, { color: ink }]} numberOfLines={1}>{shownTitle(e)}</Text>
                <Text style={[styles.tiny, { color: faint }]}>{e.allDay ? tr('all-day') : fmtTime(e.start)}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

function SpanRow({ label, spans, tz, ink, faint, rule }: { label: string; spans: Span[]; tz: string; ink: string; faint: string; rule: string }) {
  return (
    <View style={[styles.spanRow, { borderTopColor: rule }]}>
      <Text style={[styles.lab, { color: faint, width: 84 }]} numberOfLines={1} adjustsFontSizeToFit>{label}</Text>
      <View style={{ flex: 1 }}>
        <Text style={[styles.spanText, { color: ink }]} numberOfLines={2}>
          {spans.map((sp) => (sp.end ? tr('{x} till {t}', { x: pname(sp.name), t: fmtClock(sp.end, tz) }) : pname(sp.name))).join(' → ')}
        </Text>
      </View>
    </View>
  );
}

/** Moon phase drawn from two half-discs and an ellipse; lit side on the right while waxing. */
function Moon({ date, size, dark }: { date: Date; size: number; dark: boolean }) {
  const { lit, waxing } = moonPhase(date);
  const shadow = dark ? '#3A3A3C' : '#2E2E30';
  const light = '#F3EFD9';
  const w = Math.abs(1 - 2 * lit) * size;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: shadow, flexDirection: 'row' }}>
      <View style={{ width: size / 2, height: size, backgroundColor: waxing ? shadow : light }} />
      <View style={{ width: size / 2, height: size, backgroundColor: waxing ? light : shadow }} />
      <View
        style={{
          position: 'absolute', top: 0, left: (size - w) / 2, width: w, height: size, borderRadius: size,
          backgroundColor: lit < 0.5 ? shadow : light,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stubs: { position: 'absolute', top: 0, left: 0, right: 0, height: 6, flexDirection: 'row', overflow: 'hidden' },
  stub: { width: 9, height: 9, transform: [{ rotate: '45deg' }], opacity: 0.9 },
  edge: { position: 'absolute', top: 0, borderBottomLeftRadius: 12, borderBottomRightRadius: 12 },
  pageNY: { paddingHorizontal: 22, paddingTop: 26 },
  greet: { fontFamily: SERIF, fontSize: 19, fontWeight: '700', letterSpacing: 4, textTransform: 'uppercase', marginBottom: -4, textAlign: 'center' },
  page: {
    borderBottomLeftRadius: 1.5, borderBottomRightRadius: 1.5, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden',
    paddingHorizontal: 14, paddingTop: 16,
    shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 3,
  },
  perforation: { position: 'absolute', top: 3, left: 4, right: 4, flexDirection: 'row', justifyContent: 'space-between' },
  hole: { width: 5, height: 5, borderRadius: 3, opacity: 0.85 },
  curl: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000', borderRadius: 10 },
  headRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  month: { fontFamily: SERIF, fontSize: 24, fontWeight: '800', letterSpacing: 2 },
  year: { fontFamily: SERIF, fontSize: 22, fontWeight: '700', letterSpacing: 1 },
  hr: { height: 3, marginTop: 4, marginBottom: 2, borderRadius: 2 },
  bigRow: { flexDirection: 'row', alignItems: 'center' },
  big: { fontFamily: SERIF, fontSize: 150, lineHeight: 160, fontWeight: '900', includeFontPadding: false },
  weekday: { fontFamily: SERIF, fontSize: 22, fontWeight: '800', letterSpacing: 3, marginTop: 2 },
  sub: { fontSize: 15, fontWeight: '700' },
  today: { fontSize: 13, fontWeight: '800', marginTop: 2, textTransform: 'uppercase', letterSpacing: 1 },
  boxRow: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderLeftWidth: StyleSheet.hairlineWidth, marginTop: 10 },
  cell: { borderRightWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 6, paddingHorizontal: 8 },
  lab: { fontSize: 11.5, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  val: { fontSize: 15, fontWeight: '700' },
  boxBig: { fontSize: 16, fontWeight: '800', marginTop: 2 },
  boxSub: { fontSize: 12.5, marginTop: 1 },
  table: { borderWidth: StyleSheet.hairlineWidth, marginTop: 10 },
  banner: { paddingVertical: 4, paddingHorizontal: 8 },
  holiday: { fontSize: 17, fontWeight: '800', marginTop: 4, textAlign: 'center' },
  bannerText: { color: '#fff', fontWeight: '800', fontSize: 13, textAlign: 'center' },
  spanRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderTopWidth: StyleSheet.hairlineWidth },
  spanText: { fontSize: 13, fontWeight: '700' },
  timesRow: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth },
  timeCell: { flex: 1, alignItems: 'center', paddingVertical: 4, borderRightWidth: StyleSheet.hairlineWidth },
  timeVal: { fontSize: 14, fontWeight: '800' },
  prayerVal: { fontSize: 16, fontWeight: '800', marginTop: 1 },
  tiny: { fontSize: 12 },
  sunRow: { flexDirection: 'row', justifyContent: 'space-around', borderWidth: StyleSheet.hairlineWidth, paddingVertical: 6, marginTop: 10 },
  sunText: { fontSize: 13.5, fontWeight: '700' },
  events: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 8, paddingTop: 4 },
  eventRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  eventDot: { width: 8, height: 8, borderRadius: 4 },
  eventText: { flex: 1, fontSize: 14, fontWeight: '600' },
});
