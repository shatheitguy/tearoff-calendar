// Home-screen widget (Android): this month at a glance, like the iOS Calendar widget. The left
// side shows the weekday, today's date and the Hijri date; the right side the month, weeks
// starting on Monday, with today in a red circle. Follows the phone's light/dark theme.

import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import type { WidgetInfo } from 'react-native-android-widget';
import { loadSettings } from '../settings';
import { hijri, HIJRI_MONTHS } from '../lib/hijri';
import { pname } from '../lib/pname';
import { setLang, systemLang, tr } from '../i18n';

export const MONTH_WIDGET = 'MonthCalendar';

type Hex = `#${string}`;
interface Ink { card: Hex; ink: Hex; faint: Hex; red: Hex; onRed: Hex }
const LIGHT: Ink = { card: '#FFFFFF', ink: '#1A1A1A', faint: '#8E8E93', red: '#FF3B30', onRed: '#FFFFFF' };
const DARK: Ink = { card: '#1C1C1E', ink: '#F2F2F2', faint: '#8E8E93', red: '#FF453A', onRed: '#FFFFFF' };

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const HEAD = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export interface MonthWidgetData { y: number; m: number; d: number; weekday: number; hijriText: string }

export async function loadMonthWidgetData(): Promise<MonthWidgetData> {
  const s = await loadSettings();
  setLang(s.language === 'system' ? systemLang() : s.language);
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const d = now.getDate();
  const h = hijri(y, m, d, s.hijriAdjust);
  return { y, m, d, weekday: now.getDay(), hijriText: `${h.day} ${pname(HIJRI_MONTHS[h.month - 1])} ${h.year}` };
}

/** Weeks of the month, Monday first; 0 is an empty cell. */
function weeks(y: number, m: number): number[][] {
  const first = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const days = new Date(y, m, 0).getDate();
  const cells = [...Array(first).fill(0), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(0);
  const out: number[][] = [];
  for (let i = 0; i < cells.length; i += 7) out.push(cells.slice(i, i + 7));
  return out;
}

export function MonthWidget({ data, info, dark }: { data: MonthWidgetData; info?: Pick<WidgetInfo, 'width' | 'height'>; dark: boolean }) {
  const c = dark ? DARK : LIGHT;
  // Sizes in dp, worked out from the widget's real size: this widget library ignores
  // fractional flex, so every width is given outright.
  const W = info?.width ?? 330;
  const H = info?.height ?? 155;
  const pad = 14;
  const compact = W < 220;
  const rows = weeks(data.y, data.m);
  const leftW = compact ? W - pad * 2 : Math.round((W - pad * 2) * 0.38);
  const gridW = compact ? 0 : W - pad * 2 - leftW;
  const colW = Math.floor(gridW / 7);
  const rowH = Math.max(12, Math.floor((H - pad * 2 - 30) / rows.length));
  const dot = Math.min(colW, rowH) - 1;
  const font = 'sans-serif';
  const fs = Math.max(9, Math.min(12, Math.floor(rowH * 0.6)));

  const left = (
    <FlexWidget style={{ width: leftW, height: 'match_parent', flexDirection: 'column', justifyContent: 'space-between' }}>
      <FlexWidget style={{ flexDirection: 'column' }}>
        <TextWidget text={tr(WEEKDAYS[data.weekday]).toUpperCase()} style={{ fontSize: 12, fontWeight: '700', color: c.red, fontFamily: font }} maxLines={1} />
        <TextWidget text={String(data.d)} style={{ fontSize: 42, fontWeight: '300', color: c.ink, fontFamily: font }} />
      </FlexWidget>
      <TextWidget text={data.hijriText} style={{ fontSize: 12, color: c.faint, fontFamily: font }} maxLines={2} />
    </FlexWidget>
  );

  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: c.card, borderRadius: 22, flexDirection: 'row', padding: pad }}
    >
      {left}
      {compact ? null : (
        <FlexWidget style={{ width: gridW, height: 'match_parent', flexDirection: 'column' }}>
          <TextWidget text={tr(MONTHS[data.m - 1]).toUpperCase()} style={{ fontSize: 12, fontWeight: '700', color: c.red, fontFamily: font, marginBottom: 2 }} maxLines={1} />
          <FlexWidget style={{ flexDirection: 'row', height: 16 }}>
            {HEAD.map((h, i) => (
              <FlexWidget key={i} style={{ width: colW, height: 16, alignItems: 'center', justifyContent: 'center' }}>
                <TextWidget text={h} style={{ fontSize: 10, fontWeight: '600', color: i >= 5 ? c.faint : c.ink, fontFamily: font }} />
              </FlexWidget>
            ))}
          </FlexWidget>
          {rows.map((week, r) => (
            <FlexWidget key={r} style={{ flexDirection: 'row', height: rowH }}>
              {week.map((day, i) => {
                const today = day === data.d;
                return (
                  <FlexWidget key={i} style={{ width: colW, height: rowH, alignItems: 'center', justifyContent: 'center' }}>
                    <FlexWidget
                      style={{
                        width: dot, height: dot, borderRadius: dot / 2, alignItems: 'center', justifyContent: 'center',
                        backgroundColor: today ? c.red : '#00000000',
                      }}
                    >
                      <TextWidget
                        text={day ? String(day) : ''}
                        style={{ fontSize: fs, fontWeight: today ? '700' : '500', color: today ? c.onRed : i >= 5 ? c.faint : c.ink, fontFamily: font }}
                      />
                    </FlexWidget>
                  </FlexWidget>
                );
              })}
            </FlexWidget>
          ))}
        </FlexWidget>
      )}
    </FlexWidget>
  );
}

/** Both theme variants; the launcher picks the one matching the system theme. */
export async function renderMonthWidget(info?: Pick<WidgetInfo, 'width' | 'height'>) {
  const data = await loadMonthWidgetData();
  return { light: <MonthWidget data={data} info={info} dark={false} />, dark: <MonthWidget data={data} info={info} dark /> };
}
