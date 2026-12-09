// Home-screen widget (Android): today's five prayer times for the page's city, printed on
// a paper card that follows the phone's light/dark theme. The next prayer is in red ink.
// Times come from the same AlAdhan monthly cache the app uses, so it works offline once
// the month has been fetched.

import React from 'react';
import { cityName } from '../lib/cityNames';
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import type { WidgetInfo } from 'react-native-android-widget';
import { loadSettings } from '../settings';
import { cityById, defaultCityId, City } from '../lib/cities';
import { autoMethod, DayPrayers, PRAYERS, prayerTimes } from '../lib/prayer';
import { fmtClock } from '../lib/panchang';
import { hijri, HIJRI_MONTHS } from '../lib/hijri';
import { pname } from '../lib/pname';
import { setLang, systemLang, tr } from '../i18n';
import { DAY_MS } from '../lib/dates';

export const PRAYER_WIDGET = 'PrayerTimes';

type Hex = `#${string}`;
interface Ink { paper: Hex; ink: Hex; faint: Hex; red: Hex; blue: Hex; rule: Hex; band: Hex }
const LIGHT: Ink = { paper: '#FFFFFF', ink: '#1A1A1A', faint: '#6B6B6B', red: '#C8102E', blue: '#1F3A8A', rule: '#E4E4E4', band: '#2B2B2B' };
const DARK: Ink = { paper: '#000000', ink: '#F2F2F2', faint: '#9A9A9A', red: '#FF6B6B', blue: '#9DB4FF', rule: '#2A2A2A', band: '#1C1C1C' };

export interface PrayerWidgetData {
  city: City;
  today: DayPrayers | null;
  next: { name: string; at: Date } | null;
  hijriText: string;
}

/** Civil y-m-d in a time zone. */
const ymd = (t: number, tz: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(t)).split('-').map(Number) as [number, number, number];

export async function loadPrayerWidgetData(): Promise<PrayerWidgetData> {
  const s = await loadSettings();
  setLang(s.language === 'system' ? systemLang() : s.language);
  const city = cityById(s.cityId === 'auto' ? defaultCityId() : s.cityId);
  const method = s.prayerMethod === 'auto' ? autoMethod(city.country) : s.prayerMethod;
  const now = Date.now();
  const [y, m, d] = ymd(now, city.tz);
  const today = await prayerTimes(city, method, s.asrSchool, y, m, d);
  let next: PrayerWidgetData['next'] = null;
  if (today) {
    const p = PRAYERS.find((k) => today[k].getTime() > now);
    if (p) next = { name: p, at: today[p] };
    else {
      const [ty, tm, td] = ymd(now + DAY_MS, city.tz);
      const tomorrow = await prayerTimes(city, method, s.asrSchool, ty, tm, td);
      if (tomorrow) next = { name: 'Fajr', at: tomorrow.Fajr };
    }
  }
  const h = hijri(y, m, d, s.hijriAdjust);
  const hijriText = `${h.day} ${pname(HIJRI_MONTHS[h.month - 1])} ${h.year}`;
  return { city, today, next, hijriText };
}

export function PrayerWidget({ data, info, dark }: { data: PrayerWidgetData; info?: Pick<WidgetInfo, 'width' | 'height'>; dark: boolean }) {
  const c = dark ? DARK : LIGHT;
  const compact = (info?.width ?? 320) < 220;
  const { city, today, next } = data;
  const clock = (d: Date) => fmtClock(d, city.tz).replace(' AM', '').replace(' PM', '');

  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c.paper, borderRadius: 18, flexDirection: 'column' }}
    >
      {/* binding strip */}
      <FlexWidget style={{ height: 8, width: 'match_parent', backgroundColor: c.band, borderTopLeftRadius: 18, borderTopRightRadius: 18 }} />
      <FlexWidget style={{ flex: 1, width: 'match_parent', paddingHorizontal: 14, paddingTop: 8, paddingBottom: 10, flexDirection: 'column' }}>
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <TextWidget text={tr('Prayer times').toUpperCase()} style={{ fontSize: 11, fontWeight: '800', letterSpacing: 0.12, color: c.red, fontFamily: 'serif' }} />
          <TextWidget text={cityName(city)} style={{ fontSize: 11, fontWeight: '600', color: c.faint }} maxLines={1} truncate="END" />
        </FlexWidget>

        {!today ? (
          <FlexWidget style={{ flex: 1, width: 'match_parent', justifyContent: 'center', alignItems: 'center' }}>
            <TextWidget text={tr('Open the app once while online to load prayer times')} style={{ fontSize: 13, color: c.faint, textAlign: 'center' }} />
          </FlexWidget>
        ) : compact ? (
          <FlexWidget style={{ flex: 1, width: 'match_parent', justifyContent: 'center', alignItems: 'center', flexDirection: 'column' }}>
            <TextWidget text={next ? tr(next.name) : '—'} style={{ fontSize: 15, fontWeight: '700', color: c.ink }} />
            <TextWidget text={next ? fmtClock(next.at, city.tz) : ''} style={{ fontSize: 28, fontWeight: '900', color: c.red, fontFamily: 'serif' }} />
          </FlexWidget>
        ) : (
          <FlexWidget style={{ flex: 1, width: 'match_parent', flexDirection: 'column', justifyContent: 'space-between' }}>
            <TextWidget
              text={next ? `${tr('Next')}: ${tr(next.name)} · ${fmtClock(next.at, city.tz)}` : data.hijriText}
              style={{ fontSize: 14, fontWeight: '700', color: c.blue, marginTop: 4, fontFamily: 'serif' }}
            />
            <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', borderTopWidth: 1, borderTopColor: c.rule, paddingTop: 6 }}>
              {PRAYERS.map((p) => {
                const isNext = next?.name === p && next.at.getTime() === today[p].getTime();
                return (
                  <FlexWidget key={p} style={{ flex: 1, flexDirection: 'column', alignItems: 'center' }}>
                    <TextWidget text={tr(p)} style={{ fontSize: 11, fontWeight: '700', color: isNext ? c.red : c.faint }} maxLines={1} />
                    <TextWidget
                      text={clock(today[p])}
                      style={{ fontSize: 17, fontWeight: '900', color: isNext ? c.red : c.ink, fontFamily: 'serif' }}
                    />
                  </FlexWidget>
                );
              })}
            </FlexWidget>
            <TextWidget text={data.hijriText} style={{ fontSize: 10, color: c.faint, marginTop: 2 }} />
          </FlexWidget>
        )}
      </FlexWidget>
    </FlexWidget>
  );
}

/** Both theme variants; the launcher picks the one matching the system theme. */
export async function renderPrayerWidget(info?: Pick<WidgetInfo, 'width' | 'height'>) {
  const data = await loadPrayerWidgetData();
  return { light: <PrayerWidget data={data} info={info} dark={false} />, dark: <PrayerWidget data={data} info={info} dark /> };
}
