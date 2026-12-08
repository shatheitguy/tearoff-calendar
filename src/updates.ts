// Checks GitHub for a newer release of the app and offers the APK.
// Android only: there the APK can be installed directly. Automatic checks run at most once a day
// and stay quiet unless there is something new; "Check for updates" in Settings always answers.

import { useEffect } from 'react';
import { Alert, Linking, Platform } from 'react-native';
import * as LegacyFS from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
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
      { text: tr('Download'), onPress: () => void downloadAndInstall(r) },
    ],
  );
}

// --- download progress, shown by <UpdateProgress /> ---------------------------------------------
export type DownloadState = { version: string; progress: number } | null;
let state: DownloadState = null;
const listeners = new Set<(s: DownloadState) => void>();
const setState = (s: DownloadState) => {
  state = s;
  listeners.forEach((l) => l(s));
};
export function onDownload(l: (s: DownloadState) => void) {
  listeners.add(l);
  l(state);
  return () => void listeners.delete(l);
}
let job: LegacyFS.DownloadResumable | null = null;
export function cancelDownload() {
  job?.cancelAsync().catch(() => {});
  job = null;
  setState(null);
}

/**
 * Like other apps: the APK downloads inside the app (with a progress bar), then Android's own
 * installer opens on it. If anything goes wrong, the browser download is the fallback.
 */
export async function downloadAndInstall(r: Release) {
  if (!/\.apk(\?|$)/i.test(r.url)) {
    Linking.openURL(r.url).catch(() => {});
    return;
  }
  if (state) return; // already downloading
  const file = `${LegacyFS.cacheDirectory}Calender-${r.version}.apk`;
  setState({ version: r.version, progress: 0 });
  try {
    await LegacyFS.deleteAsync(file, { idempotent: true });
    job = LegacyFS.createDownloadResumable(r.url, file, {}, (p) => {
      if (job && p.totalBytesExpectedToWrite > 0) setState({ version: r.version, progress: p.totalBytesWritten / p.totalBytesExpectedToWrite });
    });
    const done = await job.downloadAsync();
    if (!job || !done) return; // cancelled
    job = null;
    setState({ version: r.version, progress: 1 });
    const uri = await LegacyFS.getContentUriAsync(done.uri);
    setState(null);
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: uri,
      type: 'application/vnd.android.package-archive',
      flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
    });
  } catch {
    const cancelled = !job && !state;
    job = null;
    setState(null);
    if (cancelled) return;
    Alert.alert(tr('Update available'), tr('Could not download the update.'), [
      { text: tr('Cancel'), style: 'cancel' },
      { text: tr('Open in browser'), onPress: () => Linking.openURL(r.url).catch(() => {}) },
    ]);
  }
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
