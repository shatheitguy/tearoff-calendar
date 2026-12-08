import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, Theme } from '../theme';
import { calName, accTitle, EventItem, useStore } from '../store';
import { addDays, fmtDateMed, fmtTime, isoDate, isoTime, startOfDay } from '../lib/dates';
import { EventKind, Repeat } from '../lib/ics';
import { ALL_DAY_ALERTS, alarmLabel, TIMED_ALERTS } from '../lib/alerts';
import { Group, Row, Sheet, SheetHeader } from '../ui/Sheet';
import { tr } from '../i18n';

const REPEAT_LABEL: Record<Repeat, string> = {
  NONE: 'Never', DAILY: 'Every Day', WEEKLY: 'Every Week', MONTHLY: 'Every Month', YEARLY: 'Every Year', CUSTOM: 'Custom',
};

export const KINDS: { id: EventKind; icon: React.ComponentProps<typeof Ionicons>['name']; label: string; title: string; edit: string; placeholder: string }[] = [
  { id: 'event', icon: 'calendar-outline', label: 'Event', title: 'New Event', edit: 'Edit Event', placeholder: 'Title' },
  { id: 'reminder', icon: 'notifications-outline', label: 'Reminder', title: 'New Reminder', edit: 'Edit Reminder', placeholder: 'Remind me to…' },
  { id: 'birthday', icon: 'gift-outline', label: 'Birthday', title: 'New Birthday', edit: 'Edit Birthday', placeholder: 'Name' },
  { id: 'note', icon: 'document-text-outline', label: 'Note', title: 'New Note', edit: 'Edit Note', placeholder: 'Title' },
];

type Open = null | 'start-date' | 'start-time' | 'end-date' | 'end-time' | 'repeat' | 'alert' | 'calendar';

export function EventEditor({ visible, existing, defaultStart, defaultKind, onClose }: { visible: boolean; existing?: EventItem; defaultStart?: Date; defaultKind?: EventKind; onClose: () => void }) {
  return (
    <Sheet visible={visible} onClose={onClose}>
      {visible && <EditorBody existing={existing} defaultStart={defaultStart} defaultKind={defaultKind} onClose={onClose} />}
    </Sheet>
  );
}

function initialStart(d?: Date) {
  const s = new Date(d ?? new Date());
  if (!d || (s.getHours() === 0 && s.getMinutes() === 0)) {
    const now = new Date();
    s.setHours(now.getHours() + 1, 0, 0, 0);
  }
  return s;
}

function EditorBody({ existing, defaultStart, defaultKind, onClose }: { existing?: EventItem; defaultStart?: Date; defaultKind?: EventKind; onClose: () => void }) {
  const t = useTheme();
  const store = useStore();
  const isEdit = !!existing;
  const s0 = existing ? existing.start : initialStart(defaultStart);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [location, setLocation] = useState(existing?.location ?? '');
  const [allDay, setAllDay] = useState(existing?.allDay ?? false);
  const [start, setStart] = useState<Date>(s0);
  // For all-day events the editor shows the inclusive last day; storage uses an exclusive end.
  const [end, setEnd] = useState<Date>(
    existing ? (existing.allDay ? addDays(existing.end, -1) : existing.end) : new Date(s0.getTime() + 3600000),
  );
  const [repeat, setRepeat] = useState<Repeat>(existing?.repeat ?? 'NONE');
  const [calendarId, setCalendarId] = useState(existing?.calendarId ?? store.defaultCalendarId);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [url, setUrl] = useState(existing?.url ?? '');
  // Alerts: untouched → the event's existing alarms are kept exactly as they are.
  const [alert, setAlertValue] = useState<number | null>(null);
  const [alertTouched, setAlertTouched] = useState(false);
  const setAlert = (v: number | null) => {
    setAlertValue(v);
    setAlertTouched(true);
  };
  const toggleAllDay = (v: boolean) => {
    setAllDay(v);
    if (alertTouched ? alert !== null : !!existing?.alarms.length) setAlert(null); // options differ for all-day
  };
  const alertText = alertTouched || !existing?.alarms.length
    ? tr((allDay ? ALL_DAY_ALERTS : TIMED_ALERTS).find((o) => o.value === alert)?.label ?? 'None')
    : alarmLabel(existing.alarms[0], allDay) + (existing.alarms.length > 1 ? ` +${existing.alarms.length - 1}` : '');
  const [kind, setKind] = useState<EventKind>(existing?.kind ?? 'event');
  const changeKind = (k: EventKind) => {
    if (k === kind) return;
    setKind(k);
    setOpen(null);
    if (k === 'birthday') {
      setAllDay(true);
      setRepeat('YEARLY');
      setAlert(-540);
    } else if (k === 'note') {
      setAllDay(true);
      setRepeat('NONE');
      setAlert(null);
    } else if (k === 'reminder') {
      setAllDay(false);
      setAlert(0);
    } else if (kind === 'birthday') {
      setRepeat('NONE');
    }
  };
  useEffect(() => {
    if (!existing && defaultKind) changeKind(defaultKind);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const isEvent = kind === 'event';
  const meta = KINDS.find((k) => k.id === kind)!;
  const [open, setOpen] = useState<Open>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const cal = store.calendars.find((c) => c.id === calendarId) ?? store.calendars[0];
  const invalid = kind === 'event' && (allDay ? startOfDay(end) < startOfDay(start) : end < start);

  const changeStart = (d: Date) => {
    const dur = end.getTime() - start.getTime();
    setStart(d);
    setEnd(new Date(d.getTime() + Math.max(dur, 0)));
  };

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      let s = allDay ? startOfDay(start) : start;
      let e = allDay ? addDays(startOfDay(isEvent ? end : start), 1) : isEvent ? end : start;
      if (existing?.recurring) {
        // We are looking at one instance, but edits apply to the series: move the
        // series' first event by however much this instance was moved.
        if (allDay) {
          const days = Math.round((s.getTime() - startOfDay(existing.start).getTime()) / 86400000);
          const len = Math.round((e.getTime() - s.getTime()) / 86400000);
          s = addDays(startOfDay(existing.seriesStart), days);
          e = addDays(s, len);
        } else {
          const len = e.getTime() - s.getTime();
          s = new Date(existing.seriesStart.getTime() + (s.getTime() - existing.start.getTime()));
          e = new Date(s.getTime() + len);
        }
      }
      await store.saveEvent(
        {
          title: title.trim(), notes: notes.trim(), url: url.trim(),
          start: s, end: e, allDay, repeat: kind === 'birthday' ? 'YEARLY' : repeat, rruleRaw: existing?.rruleRaw, kind,
          location: isEvent ? location.trim() : '',
          alert: alertTouched ? alert : undefined,
        },
        cal.id,
        existing,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const toggle = (o: Open) => setOpen((cur) => (cur === o ? null : o));
  const repeatOptions: Repeat[] = ['NONE', 'DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY', ...(existing?.repeat === 'CUSTOM' ? (['CUSTOM'] as Repeat[]) : [])];

  return (
    <>
      <SheetHeader
        title={tr(isEdit ? meta.edit : meta.title)}
        onCancel={onClose}
        onDone={save}
        doneDisabled={saving || invalid}
        right={saving ? <View style={{ width: 44, alignItems: 'center' }}><ActivityIndicator color={t.accent} /></View> : undefined}
      />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: 4, paddingBottom: 40 }}>
        {!!error && (
          <View style={[styles.error, { backgroundColor: t.accentSoft }]}>
            <Ionicons name="alert-circle" size={20} color={t.accent} />
            <Text style={{ color: t.accent, flex: 1, fontSize: 15 }}>{error}</Text>
          </View>
        )}
        <View style={[styles.kinds, { backgroundColor: t.fill }]}>
          {KINDS.map((k) => {
            const on = k.id === kind;
            return (
              <Pressable key={k.id} onPress={() => changeKind(k.id)} style={[styles.kind, on && { backgroundColor: t.card }]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                <Ionicons name={k.icon} size={17} color={on ? t.accent : t.secondary} />
                <Text style={{ color: on ? t.label : t.secondary, fontSize: 14, fontWeight: on ? '600' : '500' }} numberOfLines={1}>{tr(k.label)}</Text>
              </Pressable>
            );
          })}
        </View>

        <Group>
          <Input t={t} value={title} onChangeText={setTitle} placeholder={tr(meta.placeholder)} autoFocus={!isEdit} big />
          {isEvent && <Input t={t} value={location} onChangeText={setLocation} placeholder={tr('Location or Video Call')} />}
        </Group>

        <Group
          footer={
            kind === 'birthday'
              ? tr('Repeats every year. Pick the birth date; the year is used to show the age.')
              : existing?.recurring ? tr('This is a repeating event. Changes apply to every event in the series.') : undefined
          }
        >
          {(isEvent || kind === 'reminder') && (
            <Row label={tr('All-day')} right={<Switch value={allDay} onValueChange={toggleAllDay} trackColor={{ true: t.accent, false: t.fill }} thumbColor="#FFFFFF" />} />
          )}
          <DateRow t={t} label={tr(isEvent ? 'Starts' : kind === 'birthday' ? 'Date of Birth' : kind === 'reminder' ? 'Remind Me' : 'Date')} value={start} allDay={allDay} which="start" open={open} toggle={toggle} onChange={changeStart} />
          {isEvent && <DateRow t={t} label={tr('Ends')} value={end} allDay={allDay} which="end" open={open} toggle={toggle} onChange={setEnd} invalid={invalid} />}
        </Group>

        {kind !== 'birthday' && kind !== 'note' && <Group>
          <Row label={tr('Repeat')} value={tr(REPEAT_LABEL[repeat])} onPress={() => toggle('repeat')} right={<Chevron t={t} open={open === 'repeat'} />} />
          {open === 'repeat' &&
            repeatOptions.map((r) => (
              <Row key={r} label={tr(REPEAT_LABEL[r])} onPress={() => { setRepeat(r); setOpen(null); }} right={repeat === r ? <Ionicons name="checkmark" size={20} color={t.accent} /> : undefined} />
            ))}
        </Group>}

        {kind !== 'note' && <Group>
          <Row label={tr('Alert')} value={alertText} onPress={() => toggle('alert')} right={<Chevron t={t} open={open === 'alert'} />} />
          {open === 'alert' &&
            (allDay ? ALL_DAY_ALERTS : TIMED_ALERTS).map((o) => (
              <Row
                key={String(o.value)}
                label={tr(o.label)}
                onPress={() => { setAlert(o.value); setOpen(null); }}
                right={alertTouched && alert === o.value ? <Ionicons name="checkmark" size={20} color={t.accent} /> : undefined}
              />
            ))}
        </Group>}

        <Group>
          <Row
            label={tr('Calendar')}
            onPress={() => toggle('calendar')}
            right={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={[styles.calDot, { backgroundColor: cal.color }]} />
                <Text style={{ color: t.secondary, fontSize: 17 }} numberOfLines={1}>{calName(cal)}</Text>
                <Chevron t={t} open={open === 'calendar'} />
              </View>
            }
          />
          {open === 'calendar' &&
            store.calendars.filter((c) => !c.feed).map((c) => {
              const acc = store.accounts.find((a) => a.id === c.accountId);
              return (
                <Row
                  key={c.id}
                  onPress={() => { setCalendarId(c.id); setOpen(null); }}
                  icon={<View style={[styles.calDot, { backgroundColor: c.color }]} />}
                  right={calendarId === c.id ? <Ionicons name="checkmark" size={20} color={t.accent} /> : undefined}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: t.label, fontSize: 17 }}>{calName(c)}</Text>
                    <Text style={{ color: t.secondary, fontSize: 13 }}>{acc?.kind === 'icloud' ? 'iCloud' : acc ? accTitle(acc) : ''}</Text>
                  </View>
                </Row>
              );
            })}
        </Group>

        <Group>
          {isEvent && <Input t={t} value={url} onChangeText={setUrl} placeholder={tr('URL')} autoCapitalize="none" keyboardType="url" />}
          <Input t={t} value={notes} onChangeText={setNotes} placeholder={tr('Notes')} multiline />
        </Group>
      </ScrollView>
    </>
  );
}

function Chevron({ t, open }: { t: Theme; open: boolean }) {
  return <Ionicons name={open ? 'chevron-down' : 'chevron-forward'} size={17} color={t.tertiary} />;
}

function Input({ t, big, multiline, ...rest }: React.ComponentProps<typeof TextInput> & { t: Theme; big?: boolean }) {
  return (
    <TextInput
      {...rest}
      multiline={multiline}
      placeholderTextColor={t.tertiary}
      style={[styles.input, { color: t.label, fontSize: big ? 19 : 17, fontWeight: big ? '600' : '400', minHeight: multiline ? 110 : 50, textAlignVertical: multiline ? 'top' : 'center', paddingTop: multiline ? 14 : 0 }]}
    />
  );
}

function DateRow({
  t, label, value, allDay, which, open, toggle, onChange, invalid,
}: {
  t: Theme; label: string; value: Date; allDay: boolean; which: 'start' | 'end'; open: Open;
  toggle: (o: Open) => void; onChange: (d: Date) => void; invalid?: boolean;
}) {
  const dateKey = `${which}-date` as Open;
  const timeKey = `${which}-time` as Open;
  const strike = invalid ? { textDecorationLine: 'line-through' as const, color: t.accent } : null;

  const merge = (picked: Date, mode: 'date' | 'time') => {
    const d = new Date(value);
    if (mode === 'date') d.setFullYear(picked.getFullYear(), picked.getMonth(), picked.getDate());
    else d.setHours(picked.getHours(), picked.getMinutes(), 0, 0);
    onChange(d);
  };

  const pill = (mode: 'date' | 'time') => {
    const key = mode === 'date' ? dateKey : timeKey;
    const text = mode === 'date' ? fmtDateMed(value) : fmtTime(value);
    const active = open === key;
    if (Platform.OS === 'web') {
      // Browser preview: native <input> elements styled as iOS pills.
      return React.createElement('input', {
        type: mode,
        value: mode === 'date' ? isoDate(value) : isoTime(value),
        onChange: (e: { target: { value: string } }) => {
          const v = e.target.value;
          if (!v) return;
          const d = new Date(value);
          if (mode === 'date') {
            const [y, m, dd] = v.split('-').map(Number);
            d.setFullYear(y, m - 1, dd);
          } else {
            const [h, mi] = v.split(':').map(Number);
            d.setHours(h, mi, 0, 0);
          }
          onChange(d);
        },
        style: {
          background: t.fill, color: invalid ? t.accent : t.label, border: 'none', borderRadius: 10,
          padding: '6px 10px', fontSize: 16, fontFamily: 'inherit', colorScheme: t.dark ? 'dark' : 'light',
          textDecoration: invalid ? 'line-through' : 'none',
        },
      });
    }
    return (
      <Pressable
        onPress={() =>
          Platform.OS === 'android'
            ? DateTimePickerAndroid.open({ value, mode, onValueChange: (_e: unknown, d?: Date) => d && merge(d, mode) })
            : toggle(key)
        }
        style={[styles.pill, { backgroundColor: t.fill }]}
      >
        <Text style={[{ fontSize: 17, color: active ? t.accent : t.label }, strike]}>{text}</Text>
      </Pressable>
    );
  };

  const iosOpen = Platform.OS === 'ios' && (open === dateKey || open === timeKey);
  return (
    <View>
      <Row label={label} right={<View style={{ flexDirection: 'row', gap: 6 }}>{pill('date')}{!allDay && pill('time')}</View>} />
      {iosOpen && (
        <DateTimePicker
          value={value}
          mode={open === dateKey ? 'date' : 'time'}
          display={open === dateKey ? 'inline' : 'spinner'}
          accentColor={t.accent}
          themeVariant={t.dark ? 'dark' : 'light'}
          minuteInterval={5}
          onValueChange={(_e, d) => d && merge(d, open === dateKey ? 'date' : 'time')}
          style={{ alignSelf: 'stretch' }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  input: { paddingHorizontal: 18, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  pill: { borderRadius: 10, paddingHorizontal: 11, paddingVertical: 6 },
  kinds: { flexDirection: 'row', marginHorizontal: 16, marginBottom: 18, borderRadius: 12, padding: 3, gap: 3 },
  kind: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 8, borderRadius: 9 },
  calDot: { width: 12, height: 12, borderRadius: 6 },
  error: { marginHorizontal: 16, marginBottom: 14, borderRadius: 18, padding: 12, flexDirection: 'row', gap: 8, alignItems: 'center' },
});
