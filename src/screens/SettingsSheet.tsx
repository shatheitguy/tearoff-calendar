import React, { useState } from 'react';
import { cityName } from '../lib/cityNames';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import { useSettings } from '../settings';
import { tr } from '../i18n';
import { autoCity, CITIES } from '../lib/cities';
import { autoMethod, METHODS } from '../lib/prayer';
import { remindersSupported } from '../reminders';
import { checkForUpdatesNow, currentVersion, updatesSupported } from '../updates';
import { Group, Row, Sheet, SheetHeader } from '../ui/Sheet';

type Mode = 'main' | 'city' | 'method' | 'language' | 'theme' | 'view';

const VIEWS = [
  { id: 'last', label: 'Last used' },
  { id: 'month', label: 'Month' },
  { id: 'day', label: 'Daily page' },
] as const;

const THEMES = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
] as const;

export function SettingsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [mode, setMode] = useState<Mode>('main');
  const close = () => {
    setMode('main');
    onClose();
  };
  return (
    <Sheet visible={visible} onClose={close}>
      {visible &&
        (mode === 'main' ? <Main onClose={close} open={setMode} /> : <Picker mode={mode} onBack={() => setMode('main')} />)}
    </Sheet>
  );
}

const LANGS = [
  { id: 'system', label: 'System' },
  { id: 'en', label: 'English' },
  { id: 'ta', label: 'தமிழ்' },
  { id: 'ar', label: 'العربية' },
  { id: 'hi', label: 'हिन्दी' },
  { id: 'ml', label: 'മലയാളം' },
] as const;

function Main({ onClose, open }: { onClose: () => void; open: (m: Mode) => void }) {
  const t = useTheme();
  const { settings: s, update, city } = useSettings();
  const sw = (value: boolean, onChange: (v: boolean) => void) => (
    <Switch value={value} onValueChange={onChange} trackColor={{ true: t.accent, false: t.fill }} thumbColor="#FFFFFF" />
  );
  const method = s.prayerMethod === 'auto' ? autoMethod(city.country) : s.prayerMethod;
  const methodName = tr(METHODS.find((m) => m.id === method)?.name ?? String(method));
  const [checking, setChecking] = useState(false);

  return (
    <>
      <SheetHeader title={tr('Settings')} onCancel={onClose} onDone={onClose} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <Group header={tr('Appearance')}>
          <Row label={tr('Language')} value={tr(LANGS.find((l) => l.id === s.language)!.label)} onPress={() => open('language')} right={<Chevron />} />
          <Row label={tr('Theme')} value={tr(THEMES.find((m) => m.id === s.theme)!.label)} onPress={() => open('theme')} right={<Chevron />} />
          <Row label={tr('Start view')} value={tr(VIEWS.find((v) => v.id === s.view)!.label)} onPress={() => open('view')} right={<Chevron />} />
        </Group>

        <Group header={tr('Daily page')} footer={tr('Pull the page down to tear it off')}>
          <Row label={tr('Daily page')} right={sw(s.dailyPage, (v) => update({ dailyPage: v }))} />
          <Row
            label={tr('Location')}
            value={s.cityId === 'auto' ? `${tr('Automatic')} · ${cityName(city)}` : cityName(city)}
            onPress={() => open('city')}
            right={<Chevron />}
          />
        </Group>

        <Group header={tr('Tamil')}>
          <Row label={tr('Show Tamil date')} right={sw(s.tamilDate, (v) => update({ tamilDate: v }))} />
          <Row label={tr('Show panchangam details')} right={sw(s.panchang, (v) => update({ panchang: v }))} />
        </Group>

        <Group header={tr('Islamic')} footer={s.prayer ? 'Prayer times: AlAdhan.com (free, open source). Only the city is sent.' : undefined}>
          <Row label={tr('Show Hijri date')} right={sw(s.hijri, (v) => update({ hijri: v }))} />
          {s.hijri && (
            <Row
              label={tr('Hijri adjustment')}
              right={
                <View style={styles.stepper}>
                  <Pressable onPress={() => update({ hijriAdjust: Math.max(-2, s.hijriAdjust - 1) })} hitSlop={8} accessibilityLabel="−1 day">
                    <Ionicons name="remove-circle" size={28} color={t.accent} />
                  </Pressable>
                  <Text style={[styles.stepVal, { color: t.label }]}>{s.hijriAdjust > 0 ? `+${s.hijriAdjust}` : s.hijriAdjust}</Text>
                  <Pressable onPress={() => update({ hijriAdjust: Math.min(2, s.hijriAdjust + 1) })} hitSlop={8} accessibilityLabel="+1 day">
                    <Ionicons name="add-circle" size={28} color={t.accent} />
                  </Pressable>
                </View>
              }
            />
          )}
          <Row label={tr('Show prayer times')} right={sw(s.prayer, (v) => update({ prayer: v, prayerNotify: v ? s.prayerNotify : false }))} />
          {s.prayer && remindersSupported && <Row label={tr('Prayer notifications')} right={sw(s.prayerNotify, (v) => update({ prayerNotify: v }))} />}
          {s.prayer && (
            <Row
              label={tr('Calculation method')}
              value={s.prayerMethod === 'auto' ? `${tr('Automatic')} · ${methodName}` : methodName}
              onPress={() => open('method')}
              right={<Chevron />}
            />
          )}
          {s.prayer && (
            <Row
              label={tr('Asr time')}
              value={s.asrSchool === 1 ? tr('Hanafi') : tr("Standard (Shafi'i, Maliki, Hanbali)")}
              onPress={() => update({ asrSchool: s.asrSchool === 1 ? 0 : 1 })}
            />
          )}
        </Group>

        <Group header={tr('About')}>
          <Row label={tr('Version')} value={currentVersion()} />
          {updatesSupported && (
            <Row
              label={checking ? tr('Checking…') : tr('Check for updates')}
              onPress={() => {
                if (checking) return;
                setChecking(true);
                checkForUpdatesNow().finally(() => setChecking(false));
              }}
              right={<Chevron />}
            />
          )}
        </Group>
      </ScrollView>
    </>
  );
}

function Picker({ mode, onBack }: { mode: Exclude<Mode, 'main'>; onBack: () => void }) {
  const t = useTheme();
  const { settings: s, update, city } = useSettings();
  const check = (on: boolean) => (on ? <Ionicons name="checkmark" size={20} color={t.accent} /> : undefined);
  const pick = (patch: Parameters<typeof update>[0]) => {
    update(patch);
    onBack();
  };
  const title = mode === 'city' ? tr('Location') : mode === 'method' ? tr('Calculation method') : mode === 'theme' ? tr('Theme') : mode === 'view' ? tr('Start view') : tr('Language');
  return (
    <>
      <SheetHeader title={title} onCancel={onBack} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        {mode === 'view' && (
          <Group footer={tr('Last used opens the view you had open when you left the app.')}>
            {VIEWS.map((v) => (
              <Row key={v.id} label={tr(v.label)} onPress={() => pick({ view: v.id })} right={check(s.view === v.id)} />
            ))}
          </Group>
        )}
        {mode === 'theme' && (
          <Group>
            {THEMES.map((m) => (
              <Row key={m.id} label={tr(m.label)} onPress={() => pick({ theme: m.id })} right={check(s.theme === m.id)} />
            ))}
          </Group>
        )}
        {mode === 'language' && (
          <Group>
            {LANGS.map((l) => (
              <Row key={l.id} label={l.id === 'system' ? tr('System') : l.label} onPress={() => pick({ language: l.id })} right={check(s.language === l.id)} />
            ))}
          </Group>
        )}
        {mode === 'city' && (
          <>
            <Group>
              <Row label={`${tr('Automatic (time zone)')} · ${cityName(autoCity())}`} onPress={() => pick({ cityId: 'auto' })} right={check(s.cityId === 'auto')} />
            </Group>
            <Group>
              {CITIES.map((c) => (
                <Row key={c.id} label={cityName(c)} onPress={() => pick({ cityId: c.id })} right={check(s.cityId === c.id)} />
              ))}
            </Group>
          </>
        )}
        {mode === 'method' && (
          <>
            <Group>
              <Row
                label={`${tr('Automatic')} · ${tr(METHODS.find((m) => m.id === autoMethod(city.country))?.name ?? '')}`}
                onPress={() => pick({ prayerMethod: 'auto' })}
                right={check(s.prayerMethod === 'auto')}
              />
            </Group>
            <Group>
              {METHODS.map((m) => (
                <Row key={m.id} label={tr(m.name)} onPress={() => pick({ prayerMethod: m.id })} right={check(s.prayerMethod === m.id)} />
              ))}
            </Group>
          </>
        )}
      </ScrollView>
    </>
  );
}

function Chevron() {
  const t = useTheme();
  return <Ionicons name="chevron-forward" size={18} color={t.tertiary} />;
}


const styles = StyleSheet.create({
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepVal: { fontSize: 17, fontWeight: '700', minWidth: 24, textAlign: 'center' },
});
