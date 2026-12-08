import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { REMINDER_DAYS, remindersSupported } from '../reminders';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import { accTitle, calName, useStore } from '../store';
import { fmtAgo } from '../lib/dates';
import { Group, Row, Sheet, SheetHeader } from '../ui/Sheet';
import { GlassButton } from '../ui/Glass';
import { tr } from '../i18n';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';

export function CalendarsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [mode, setMode] = useState<'list' | 'icloud' | 'link'>('list');
  const close = () => {
    setMode('list');
    onClose();
  };
  const back = () => setMode('list');
  return (
    <Sheet visible={visible} onClose={close}>
      {visible &&
        (mode === 'icloud' ? <AddICloud onBack={back} /> : mode === 'link' ? <Subscribe onBack={back} /> : (
          <List onClose={close} onAdd={() => setMode('icloud')} onLink={() => setMode('link')} />
        ))}
    </Sheet>
  );
}

function List({ onClose, onAdd, onLink }: { onClose: () => void; onAdd: () => void; onLink: () => void }) {
  const t = useTheme();
  const store = useStore();
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const hasICloud = store.accounts.some((a) => a.kind === 'icloud');
  const [note, setNote] = useState('');
  const [editingRaw, setEditing] = useState(false);
  const editing = editingRaw && store.calendars.some((c) => removable(c.id));
  return (
    <>
      <SheetHeader title={tr('Calendars')} onCancel={onClose} onDone={onClose} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        {[...store.accounts].sort((a, b) => (a.kind === 'icloud' ? -1 : 1) - (b.kind === 'icloud' ? -1 : 1)).map((acc) => {
          const cals = store.calendars.filter((c) => c.accountId === acc.id);
          return (
            <View key={acc.id}>
              <Group
                header={acc.kind === 'icloud' ? `iCloud · ${acc.username}` : accTitle(acc)}
                footer={acc.kind === 'icloud' ? acc.error ?? fmtAgo(acc.lastSync) : undefined}
              >
                {cals.length === 0 && <Row label={tr(store.syncing ? 'Loading calendars…' : 'No calendars')} color={t.secondary} />}
                {cals.map((c) => (
                  <Row
                    key={c.id}
                    label={calName(c)}
                    value={c.feed ? tr('Subscribed') : undefined}
                    onPress={() => (editing && removable(c.id) ? store.removeCalendar(c.id) : store.toggleCalendar(c.id))}
                    right={editing && removable(c.id) ? <Text style={{ color: t.accent, fontWeight: '700' }}>{tr('Remove')}</Text> : undefined}
                    icon={
                      <View style={[styles.check, { borderColor: c.color, backgroundColor: c.visible ? c.color : 'transparent' }]}>
                        {c.visible && <Ionicons name="checkmark" size={15} color="#fff" />}
                      </View>
                    }
                  />
                ))}
              </Group>
              {acc.kind === 'icloud' && (
                <Group>
                  <Row label={tr('Sync Now')} color={t.accent} onPress={store.syncAll} right={store.syncing ? <ActivityIndicator /> : undefined} />
                  {confirmRemove === acc.id ? (
                    <Row label={tr('Remove iCloud? Events stay in iCloud.')} color={t.accent} onPress={() => store.removeAccount(acc.id)} right={<Text style={{ color: t.accent, fontWeight: '700' }}>{tr('Remove')}</Text>} />
                  ) : (
                    <Row label={tr('Remove Account')} color={t.accent} onPress={() => setConfirmRemove(acc.id)} />
                  )}
                </Group>
              )}
            </View>
          );
        })}
        <Group footer={hasICloud ? undefined : tr('Sync with the same calendars you see on your iPhone, iPad and Mac.')}>
          <Row label={tr('Add iCloud Account')} color={t.accent} onPress={onAdd} icon={<Ionicons name="cloud-outline" size={22} color={t.accent} />} />
        </Group>
        <ImportExport onLink={onLink} note={note} setNote={setNote} editing={editing} setEditing={setEditing} />
        {remindersSupported && <RemindersGroup />}
      </ScrollView>
    </>
  );
}

const removable = (id: string) => id.startsWith('local:import:');

function ImportExport(p: { onLink: () => void; note: string; setNote: (s: string) => void; editing: boolean; setEditing: (b: boolean) => void }) {
  const t = useTheme();
  const store = useStore();
  const imported = store.calendars.some((c) => removable(c.id));

  const importFile = async () => {
    p.setNote('');
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.length) return;
      const a = res.assets[0];
      const text = Platform.OS === 'web' && a.file ? await a.file.text() : await new File(a.uri).text();
      const n = store.importIcs(text, (a.name || 'Imported').replace(/\.(ics|ical|ifb|icalendar|txt)$/i, ''));
      p.setNote(tr('Added {n} events.', { n }));
    } catch (e) {
      p.setNote(e instanceof Error ? tr(e.message) : String(e));
    }
  };

  const exportAll = async () => {
    p.setNote('');
    try {
      const { ics, count } = store.exportIcs();
      if (!count) {
        p.setNote(tr('There are no events to export.'));
        return;
      }
      if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'calendar.ics';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      } else {
        const f = new File(Paths.cache, 'calendar.ics');
        if (f.exists) f.delete();
        f.create();
        f.write(ics);
        await Sharing.shareAsync(f.uri, { mimeType: 'text/calendar', UTI: 'com.apple.ical.ics', dialogTitle: tr('Export Calendar') });
      }
      p.setNote(tr('Exported {n} events.', { n: count }));
    } catch (e) {
      p.setNote(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Group
      header={tr('Import & Export')}
      footer={p.note || tr('Import a calendar file (.ics) from Google, Outlook, Apple or any app, or subscribe to a calendar link. Export saves your own events as one .ics file.')}
    >
      <Row label={tr('Import Calendar File')} color={t.accent} onPress={importFile} icon={<Ionicons name="download-outline" size={22} color={t.accent} />} />
      <Row label={tr('Subscribe to Calendar Link')} color={t.accent} onPress={p.onLink} icon={<Ionicons name="link-outline" size={22} color={t.accent} />} />
      <Row label={tr('Export Calendar')} color={t.accent} onPress={exportAll} icon={<Ionicons name="share-outline" size={22} color={t.accent} />} />
      {imported && (
        <Row
          label={tr(p.editing ? 'Done' : 'Remove Imported Calendars')}
          color={t.accent}
          onPress={() => p.setEditing(!p.editing)}
          icon={<Ionicons name={p.editing ? 'checkmark' : 'trash-outline'} size={22} color={t.accent} />}
        />
      )}
    </Group>
  );
}

function Subscribe({ onBack }: { onBack: () => void }) {
  const t = useTheme();
  const store = useStore();
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await store.subscribe(link);
      onBack();
    } catch (e) {
      setError(e instanceof Error ? tr(e.message) : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <SheetHeader title={tr('Calendar Link')} onCancel={onBack} onDone={submit} doneDisabled={!link.trim() || busy} right={busy ? <View style={{ width: 44 }}><ActivityIndicator color={t.accent} /></View> : undefined} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 40 }}>
        <Group footer={error || tr('Paste a public calendar link (https:// or webcal://), for example a holiday calendar or the iCal address from Google Calendar. It refreshes when the app syncs.')}>
          <TextInput
            value={link}
            onChangeText={setLink}
            placeholder="webcal://"
            placeholderTextColor={t.tertiary}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            autoFocus
            onSubmitEditing={submit}
            style={{ color: error ? t.accent : t.label, fontSize: 17, paddingHorizontal: 16, paddingVertical: 12 }}
          />
        </Group>
      </ScrollView>
    </>
  );
}

function RemindersGroup() {
  const t = useTheme();
  const store = useStore();
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    Notifications.getPermissionsAsync().then((p) => setBlocked(!p.granted && !p.canAskAgain)).catch(() => {});
  }, [store.remindersEnabled]);

  const toggle = async (on: boolean) => {
    if (on) {
      const p = await Notifications.requestPermissionsAsync().catch(() => null);
      setBlocked(!!p && !p.granted && !p.canAskAgain);
    }
    store.setRemindersEnabled(on);
  };

  const footer = blocked
    ? tr('Notifications are turned off for this app. Turn them on in Settings to get event alerts.')
    : Platform.OS === 'android'
      ? tr('Shows a notification for each event alert, including alerts set on your iPhone. Open the app at least every {n} days to keep them scheduled.', { n: REMINDER_DAYS })
      : tr('Alerts on iCloud events are delivered by Apple Calendar. This covers events in "On My Phone".');
  return (
    <Group header={tr('Reminders')} footer={footer}>
      <Row
        label={tr('Event Alerts')}
        icon={<Ionicons name="notifications" size={22} color={t.accent} />}
        right={<Switch value={store.remindersEnabled && !blocked} onValueChange={toggle} trackColor={{ true: t.accent, false: t.fill }} thumbColor="#FFFFFF" />}
      />
      {blocked && <Row label={tr('Open Settings')} color={t.accent} onPress={() => Linking.openSettings()} />}
    </Group>
  );
}

function AddICloud({ onBack }: { onBack: () => void }) {
  const t = useTheme();
  const store = useStore();
  const [user, setUser] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const valid = /\S+@\S+/.test(user) && pw.replace(/[-\s]/g, '').length >= 16;

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await store.addICloud(user, pw);
      onBack();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SheetHeader title="iCloud" onCancel={onBack} onDone={submit} doneDisabled={!valid || busy} right={busy ? <View style={{ width: 44 }}><ActivityIndicator color={t.accent} /></View> : undefined} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={styles.hero}>
          <View style={[styles.heroIcon, { backgroundColor: '#007AFF' }]}>
            <Ionicons name="cloud" size={38} color="#fff" />
          </View>
          <Text style={[styles.heroTitle, { color: t.label }]}>{tr('Sign in to iCloud Calendar')}</Text>
          <Text style={[styles.heroText, { color: t.secondary }]}>
            {tr("Use your Apple Account email and an app-specific password. Your regular Apple password won't work here.")}
          </Text>
        </View>

        <Group>
          <TextInput
            value={user} onChangeText={setUser} placeholder={tr('Apple Account email')} placeholderTextColor={t.tertiary}
            autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="username" autoComplete="email"
            style={[styles.input, { color: t.label }]}
          />
          <TextInput
            value={pw} onChangeText={setPw} placeholder="xxxx-xxxx-xxxx-xxxx" placeholderTextColor={t.tertiary}
            autoCapitalize="none" autoCorrect={false} secureTextEntry textContentType="password"
            style={[styles.input, { color: t.label }]} onSubmitEditing={valid ? submit : undefined}
          />
        </Group>

        {!!error && <Text style={[styles.error, { color: t.accent }]}>{error}</Text>}

        <Group header={tr('How to get an app-specific password')}>
          <View style={{ padding: 18, gap: 6 }}>
            {[
              'Open account.apple.com and sign in.',
              'Go to Sign-In and Security → App-Specific Passwords.',
              'Create one named "Calender" and paste it above.',
            ].map((s, i) => (
              <Text key={i} style={{ color: t.label, fontSize: 15, lineHeight: 21 }}>{i + 1}. {tr(s)}</Text>
            ))}
          </View>
          <Row label={tr('Open account.apple.com')} color={t.accent} onPress={() => Linking.openURL('https://account.apple.com/account/manage')} right={<Ionicons name="open-outline" size={18} color={t.accent} />} />
        </Group>

        {Platform.OS === 'web' && (
          <Text style={[styles.note, { color: t.secondary }]}>{tr('Browsers block direct connections to iCloud. Sign in from the iOS or Android app.')}</Text>
        )}

        <View style={{ alignItems: 'center', marginTop: 4 }}>
          <GlassButton onPress={submit} disabled={!valid || busy} tint={t.accent} style={{ paddingHorizontal: 40, height: 50, borderRadius: 25 }}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontSize: 17, fontWeight: '700' }}>{tr('Sign In')}</Text>}
          </GlassButton>
        </View>
        <Text style={[styles.note, { color: t.secondary }]}>
          {tr('Your password is stored only on this device, in its secure storage, and sent only to Apple.')}
        </Text>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  hero: { alignItems: 'center', paddingHorizontal: 30, paddingBottom: 24 },
  heroIcon: { width: 72, height: 72, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  heroTitle: { fontSize: 22, fontWeight: '800', textAlign: 'center' },
  heroText: { fontSize: 15, textAlign: 'center', marginTop: 8, lineHeight: 21 },
  input: { height: 50, paddingHorizontal: 18, fontSize: 17 },
  error: { marginHorizontal: 22, marginBottom: 14, fontSize: 15, lineHeight: 20 },
  note: { fontSize: 13, textAlign: 'center', marginHorizontal: 30, marginTop: 14, lineHeight: 18 },
});
