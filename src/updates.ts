// Checks GitHub for a newer release of the app and offers the APK.
// Android only: there the APK can be installed directly. Automatic checks run at most once a day
// and stay quiet unless there is something new; "Check for updates" in Settings always answers.

import { useEffect } from 'react';
import { Alert, Linking, Platform } from 'react-native';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { tr } from './i18n';

const REPO = 'shatheitguy/tearoff-calendar';
const LAST_CHECK = 'updates:lastCheck';
const SKIPPED = 'updates:skipped';
const DAY_MS = 24 * 60 * 60 * 1000;

export const updatesSupported = Platform.OS === 'android';

export function currentVersion(): string {
  return Constants.expoConfig?.version ?? '0.0.0';
}

/** -1, 0 or 1, comparing dotted version numbers (a leading "v" is ignored). */
export function compareVersions(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = b.replace(/^v/i, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

export interface Release {
  version: string;
  url: string; // the APK, or the release page if it has no APK
  notes: string;
}

export async function latestRelease(): Promise<Release> {
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw new Error(`GitHub ${res.status}`);
  const j = await res.json();
  const apk = (j.assets ?? []).find((x: { name: string }) => /\.apk$/i.test(x.name));
  return {
    version: String(j.tag_name ?? '').replace(/^v/i, ''),
    url: apk?.browser_download_url ?? j.html_url,
    notes: String(j.body ?? ''),
  };
}

function offer(r: Release, onLater?: () => void) {
  Alert.alert(
    tr('Update available'),
    tr('Version {v} is ready to download.', { v: r.version }) + `\n${tr('You have {v}.', { v: currentVersion() })}`,
    [
      { text: tr('Later'), style: 'cancel', onPress: onLater },
      { text: tr('Download'), onPress: () => Linking.openURL(r.url).catch(() => {}) },
    ],
  );
}

/** Settings → Check for updates: always says what it found. */
export async function checkForUpdatesNow(): Promise<void> {
  try {
    const r = await latestRelease();
    await AsyncStorage.setItem(LAST_CHECK, String(Date.now()));
    if (r.version && compareVersions(r.version, currentVersion()) > 0) offer(r);
    else Alert.alert(tr("You're up to date"), tr('Version {v} is the latest.', { v: currentVersion() }));
  } catch {
    Alert.alert(tr('Check for updates'), tr('Could not check for updates. Check your internet connection.'));
  }
}

/** On launch: at most once a day, and only speaks up when there is a version not yet put off. */
export function useAutoUpdateCheck() {
  useEffect(() => {
    if (!updatesSupported) return;
    let cancelled = false;
    (async () => {
      try {
        const last = Number(await AsyncStorage.getItem(LAST_CHECK)) || 0;
        if (Date.now() - last < DAY_MS) return;
        const r = await latestRelease();
        await AsyncStorage.setItem(LAST_CHECK, String(Date.now()));
        const skipped = await AsyncStorage.getItem(SKIPPED);
        if (cancelled || !r.version || compareVersions(r.version, currentVersion()) <= 0 || skipped === r.version) return;
        offer(r, () => AsyncStorage.setItem(SKIPPED, r.version).catch(() => {}));
      } catch {
        // offline or rate-limited: try again tomorrow
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
}
