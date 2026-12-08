import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { REMINDER_DAYS, remindersSupported } from '../reminders';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import { useStore } from '../store';
import { fmtAgo } from '../lib/dates';
import { Group, Row, Sheet, SheetHeader } from '../ui/Sheet';
import { GlassButton } from '../ui/Glass';
import { tr } from '../i18n';

export function CalendarsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [adding, setAdding] = useState(false);
  const close = () => {
    setAdding(false);
    onClose();
  };
  return (
    <Sheet visible={visible} onClose={close}>
      {visible && (adding ? <AddICloud onBack={() => setAdding(false)} /> : <List onClose={close} onAdd={() => setAdding(true)} />)}
    </Sheet>
  );
}

function List({ onClose, onAdd }: { onClose: () => void; onAdd: () => void }) {
  const t = useTheme();
  const store = useStore();
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const hasICloud = store.accounts.some((a) => a.kind === 'icloud');
  return (
    <>
      <SheetHeader title={tr('Calendars')} onCancel={onClose} onDone={onClose} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        {[...store.accounts].sort((a, b) => (a.kind === 'icloud' ? -1 : 1) - (b.kind === 'icloud' ? -1 : 1)).map((acc) => {
          const cals = store.calendars.filter((c) => c.accountId === acc.id);
          return (
            <View key={acc.id}>
              <Group
                header={acc.kind === 'icloud' ? `iCloud · ${acc.username}` : acc.title}
                footer={acc.kind === 'icloud' ? acc.error ?? fmtAgo(acc.lastSync) : undefined}
              >
                {cals.length === 0 && <Row label={tr(store.syncing ? 'Loading calendars…' : 'No calendars')} color={t.secondary} />}
                {cals.map((c) => (
                  <Row
                    key={c.id}
                    label={c.name}
                    onPress={() => store.toggleCalendar(c.id)}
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
        {remindersSupported && <RemindersGroup />}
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
