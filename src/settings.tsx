// App preferences, saved on the device. Everything optional is off by default:
// the daily page shows just the date until the user turns extras on.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Lang, setLang, systemLang } from './i18n';
import { autoCity, cityById, City, systemZone } from './lib/cities';

export interface Settings {
  language: 'system' | Lang;
  /** Light or dark paper; 'system' follows the phone. */
  theme: 'system' | 'light' | 'dark';
  /** The view the app opens on: the last one used (month sheet or daily page). */
  /** Which view the app opens on; 'last' = the one open when the app was left. */
  view: 'last' | 'month' | 'day';
  lastView: 'month' | 'day';
  /** 'auto' follows the phone's time zone. */
  cityId: 'auto' | string;
  tamilDate: boolean;
  panchang: boolean;
  hijri: boolean;
  hijriAdjust: number;
  prayer: boolean;
  prayerNotify: boolean;
  /** 'auto' picks the official method for the city's country (Aladhan method ids). */
  prayerMethod: 'auto' | number;
  /** 0 = standard (Shafi'i, Maliki, Hanbali), 1 = Hanafi. */
  asrSchool: 0 | 1;
  /** Day view opens on the daily page (true) or the hour timeline. */
  dailyPage: boolean;
}

export const DEFAULTS: Settings = {
  language: 'system', theme: 'system', view: 'last', lastView: 'month', cityId: 'auto',
  tamilDate: false, panchang: false, hijri: false, hijriAdjust: 0,
  prayer: false, prayerNotify: false, prayerMethod: 'auto', asrSchool: 0,
  dailyPage: true,
};

export const SETTINGS_KEY = 'calender:settings:v1';
const KEY = SETTINGS_KEY;

/** Saved settings outside React (home-screen widget, background tasks). */
export async function loadSettings(): Promise<Settings> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

interface Ctx {
  settings: Settings;
  ready: boolean;
  update: (patch: Partial<Settings>) => void;
  lang: Lang;
  city: City;
}

const SettingsContext = createContext<Ctx>({
  settings: DEFAULTS, ready: false, update: () => {}, lang: 'en', city: autoCity(),
});

function applyTheme(theme: Settings['theme']) {
  // not available on web, where the page simply follows the browser
  if (typeof Appearance.setColorScheme === 'function') Appearance.setColorScheme(theme === 'system' ? 'unspecified' : theme);
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!raw) return;
        const stored = JSON.parse(raw);
        const saved: Settings = { ...DEFAULTS, ...stored };
        // 1.1.x saved the view in use as the start view: it becomes "last used".
        if (!stored.lastView && (stored.view === 'month' || stored.view === 'day')) {
          saved.lastView = stored.view;
          saved.view = 'last';
        }
        applyTheme(saved.theme); // before the first frame, so a light app never opens dark first
        setSettings(saved);
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => {
      const next = { ...s, ...patch };
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  // The whole app (and system dialogs) follow this; useColorScheme() reports the override.
  useEffect(() => applyTheme(settings.theme), [settings.theme]);

  const lang = settings.language === 'system' ? systemLang() : settings.language;
  setLang(lang); // before children render, so formatters see it
  // "Automatic" follows the phone's time zone, re-read whenever the app comes back to the front
  // (after travelling, or a manual change in the phone's settings).
  const [zone, setZone] = useState(systemZone);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => st === 'active' && setZone(systemZone()));
    return () => sub.remove();
  }, []);
  const city = useMemo(() => (settings.cityId === 'auto' ? autoCity(zone) : cityById(settings.cityId)), [settings.cityId, zone]);

  const value = useMemo(() => ({ settings, ready, update, lang, city }), [settings, ready, update, lang, city]);
  // Nothing is drawn until the saved settings are in (a few ms): the first frame already has the
  // right theme and language instead of flashing the defaults.
  return <SettingsContext.Provider value={value}>{ready ? children : null}</SettingsContext.Provider>;
}

export const useSettings = () => useContext(SettingsContext);
