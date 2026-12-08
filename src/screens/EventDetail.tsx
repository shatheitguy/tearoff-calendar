import React, { useState } from 'react';
import { shownTitle } from '../lib/kinds';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme';
import { calName, EventItem, useStore } from '../store';
import { addDays, fmtDateLong, fmtTime, sameDay } from '../lib/dates';
import { Group, Row, Sheet, SheetHeader } from '../ui/Sheet';
import { TextButton } from '../ui/Glass';
import { alarmLabel } from '../lib/alerts';
import { tr } from '../i18n';

const REPEAT_TEXT = { NONE: '', DAILY: 'Repeats every day', WEEKLY: 'Repeats every week', MONTHLY: 'Repeats every month', YEARLY: 'Repeats every year', CUSTOM: 'Repeats (custom)' };

export function EventDetail({ item, onClose, onEdit }: { item?: EventItem; onClose: () => void; onEdit: (e: EventItem) => void }) {
  return (
    <Sheet visible={!!item} onClose={onClose}>
      {item && <Body item={item} onClose={onClose} onEdit={onEdit} />}
    </Sheet>
  );
}

function whenText(e: EventItem): string[] {
  if (e.allDay) {
    const last = addDays(e.end, -1);
    return sameDay(e.start, last) ? [fmtDateLong(e.start), tr('all-day')] : [`${tr('from')} ${fmtDateLong(e.start)}`, `${tr('to')} ${fmtDateLong(last)}`];
  }
  if (sameDay(e.start, e.end)) return [fmtDateLong(e.start), `${tr('from')} ${fmtTime(e.start)} ${tr('to')} ${fmtTime(e.end)}`];
  return [`${tr('from')} ${fmtTime(e.start)} ${fmtDateLong(e.start)}`, `${tr('to')} ${fmtTime(e.end)} ${fmtDateLong(e.end)}`];
}

function Body({ item, onClose, onEdit }: { item: EventItem; onClose: () => void; onEdit: (e: EventItem) => void }) {
  const t = useTheme();
  const store = useStore();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const cal = store.calendars.find((c) => c.id === item.calendarId);
  const acc = store.accounts.find((a) => a.id === cal?.accountId);

  const del = async (mode: 'one' | 'all') => {
    setBusy(true);
    setError('');
    try {
      await store.deleteEvent(item, mode);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <>
      <SheetHeader title="" onCancel={onClose} right={cal?.feed ? undefined : <TextButton title={tr('Edit')} onPress={() => onEdit(item)} />} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={styles.head}>
          <Text style={[styles.title, { color: t.label }]}>{shownTitle(item)}</Text>
          {!!item.location && <Text style={[styles.loc, { color: t.secondary }]}>{item.location}</Text>}
          <View style={{ height: 14 }} />
          {whenText(item).map((l, i) => (
            <Text key={i} style={[styles.when, { color: i === 0 ? t.label : t.secondary }]}>{l}</Text>
          ))}
          {item.recurring && <Text style={[styles.when, { color: t.secondary }]}>{tr(REPEAT_TEXT[item.repeat])}</Text>}
        </View>

        <Group>
          <Row
            label={tr('Calendar')}
            right={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={[styles.dot, { backgroundColor: item.color }]} />
                <Text style={{ color: t.secondary, fontSize: 17 }}>{cal ? calName(cal) : ''}{acc?.kind === 'icloud' ? ' · iCloud' : ''}</Text>
              </View>
            }
          />
          {item.alarms.map((a, i) => (
            <Row key={i} label={tr(i === 0 ? 'Alert' : 'Second Alert')} value={alarmLabel(a, item.allDay)} />
          ))}
        </Group>

        {(!!item.notes || !!item.url) && (
          <Group>
            {!!item.url && <Row label={item.url} color="#007AFF" onPress={() => Linking.openURL(item.url).catch(() => {})} />}
            {!!item.notes && (
              <View style={{ padding: 18 }}>
                <Text style={{ color: t.secondary, fontSize: 13, marginBottom: 4 }}>{tr('Notes')}</Text>
                <Text style={{ color: t.label, fontSize: 17, lineHeight: 23 }}>{item.notes}</Text>
              </View>
            )}
          </Group>
        )}

        {!!error && <Text style={[styles.error, { color: t.accent }]}>{error}</Text>}

        {cal?.feed ? (
          <Text style={[styles.error, { color: t.secondary }]}>{tr('Events in a subscribed calendar can only be changed at their source.')}</Text>
        ) : busy ? (
          <ActivityIndicator color={t.accent} style={{ marginTop: 12 }} />
        ) : !confirm ? (
          <Group>
            <Row label={tr('Delete Event')} color={t.accent} onPress={() => setConfirm(true)} />
          </Group>
        ) : (
          <Group footer={tr(item.recurring ? 'This is a repeating event.' : 'Are you sure you want to delete this event?')}>
            {item.recurring && <Row label={tr('Delete This Event Only')} color={t.accent} onPress={() => del('one')} />}
            <Row label={tr(item.recurring ? 'Delete All Events' : 'Delete Event')} color={t.accent} onPress={() => del('all')} />
            <Row label={tr('Cancel')} onPress={() => setConfirm(false)} />
          </Group>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: 22, paddingBottom: 22 },
  title: { fontSize: 28, fontWeight: '800' },
  loc: { fontSize: 17, marginTop: 4 },
  when: { fontSize: 17, lineHeight: 24 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  error: { marginHorizontal: 22, marginBottom: 12, fontSize: 15 },
});
