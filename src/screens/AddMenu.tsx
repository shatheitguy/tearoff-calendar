// Long-press menu on a day: add an event, reminder, birthday or note on that date.
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import { fmtDayHeader } from '../lib/dates';
import type { EventKind } from '../lib/ics';
import { Glass } from '../ui/Glass';
import { tr } from '../i18n';
import { KINDS } from './EventEditor';

export function AddMenu({ date, onClose, onPick }: { date: Date | null; onClose: () => void; onPick: (k: EventKind) => void }) {
  const t = useTheme();
  return (
    <Modal visible={!!date} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: t.scrim }]} onPress={onClose} accessibilityLabel={tr('Close')} />
      <View pointerEvents="box-none" style={styles.wrap}>
        <Glass style={[styles.card, { backgroundColor: t.dark ? '#1C1C1E' : '#FFFFFF' }]}>
          {date && <Text style={[styles.head, { color: t.secondary }]} numberOfLines={1}>{fmtDayHeader(date)}</Text>}
          {KINDS.map((k) => (
            <Pressable
              key={k.id}
              accessibilityRole="button"
              onPress={() => {
                onClose();
                onPick(k.id);
              }}
              style={({ pressed }) => [styles.row, { borderTopColor: t.separator }, pressed && { backgroundColor: t.fill }]}
            >
              <Ionicons name={k.icon} size={22} color={t.accent} />
              <Text style={[styles.text, { color: t.label }]}>{tr(k.title)}</Text>
            </Pressable>
          ))}
        </Glass>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 340, borderRadius: 18, overflow: 'hidden' },
  head: { fontSize: 13, fontWeight: '600', paddingHorizontal: 18, paddingTop: 14, paddingBottom: 10, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18, paddingVertical: 15, borderTopWidth: StyleSheet.hairlineWidth },
  text: { fontSize: 17 },
});
