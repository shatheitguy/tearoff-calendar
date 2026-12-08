import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import { IconButton } from './Glass';
import { useLayout } from './layout';
import { tr } from '../i18n';

const ORIENTATIONS = ['portrait', 'landscape-left', 'landscape-right'] as const;

/** iOS 26-style card sheet: large continuous corners, grabber, glass header buttons. */
export function Sheet({ visible, onClose, children }: { visible: boolean; onClose: () => void; children: React.ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const L = useLayout();
  if (L.wide) {
    // Tablet: iPadOS-style form sheet, a rounded card centered over the dimmed calendar.
    const h = Math.min(L.height - insets.top - insets.bottom - 48, 860);
    return (
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent supportedOrientations={ORIENTATIONS}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: t.scrim }]} onPress={onClose} accessibilityLabel={tr('Close')} />
        <View pointerEvents="box-none" style={styles.center}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={[
              styles.card,
              // In dark mode a pure-black card would vanish into the dimmed calendar: lift it slightly and edge it.
              { backgroundColor: t.dark ? '#0E0E10' : t.grouped, borderColor: t.dark ? 'rgba(255,255,255,0.14)' : 'transparent' },
              { width: Math.min(620, L.width - 48), height: h },
            ]}
          >
            <View style={{ height: 10 }} />
            {children}
          </KeyboardAvoidingView>
        </View>
      </Modal>
    );
  }
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent supportedOrientations={ORIENTATIONS}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: t.scrim }]} />
      <Pressable style={{ height: insets.top + 14 }} onPress={onClose} accessibilityLabel={tr('Close')} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.sheet, { backgroundColor: t.grouped }]}>
        <View style={[styles.grabber, { backgroundColor: t.tertiary }]} />
        {children}
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function SheetHeader({
  title, onCancel, onDone, doneDisabled, doneIcon = 'checkmark', right,
}: {
  title: string;
  onCancel: () => void;
  onDone?: () => void;
  doneDisabled?: boolean;
  doneIcon?: keyof typeof Ionicons.glyphMap;
  right?: React.ReactNode;
}) {
  const t = useTheme();
  return (
    <View style={styles.header}>
      <IconButton name="close" label={tr('Cancel')} onPress={onCancel} />
      <Text style={[styles.title, { color: t.label }]} numberOfLines={1}>{title}</Text>
      {right ??
        (onDone ? (
          <View style={{ opacity: doneDisabled ? 0.4 : 1 }}>
            <IconButton name={doneIcon} label={tr('Done')} tint={t.accent} onPress={doneDisabled ? undefined : onDone} />
          </View>
        ) : (
          <View style={{ width: 44 }} />
        ))}
    </View>
  );
}

/** Inset grouped card (iOS 26 uses noticeably rounder corners). */
export function Group({ children, header, footer }: { children: React.ReactNode; header?: string; footer?: string }) {
  const t = useTheme();
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={{ marginHorizontal: 16, marginBottom: 22 }}>
      {header && <Text style={[styles.groupHeader, { color: t.secondary }]}>{header}</Text>}
      <View style={[styles.group, { backgroundColor: t.card }]}>
        {items.map((c, i) => (
          <View key={i}>
            {i > 0 && <View style={[styles.sep, { backgroundColor: t.separator }]} />}
            {c}
          </View>
        ))}
      </View>
      {footer && <Text style={[styles.groupFooter, { color: t.secondary }]}>{footer}</Text>}
    </View>
  );
}

export function Row({
  label, value, onPress, right, color, icon, children,
}: {
  label?: string;
  value?: string;
  onPress?: () => void;
  right?: React.ReactNode;
  color?: string;
  icon?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: t.fill }]}>
      {icon}
      {children ?? <Text style={[styles.rowLabel, { color: color ?? t.label }]}>{label}</Text>}
      {value !== undefined && <Text style={[styles.rowValue, { color: t.secondary }]} numberOfLines={1}>{value}</Text>}
      {right}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, borderTopLeftRadius: 38, borderTopRightRadius: 38, overflow: 'hidden' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 38, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  grabber: { alignSelf: 'center', width: 36, height: 5, borderRadius: 3, marginTop: 6 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 },
  title: { fontSize: 17, fontWeight: '700', flex: 1, textAlign: 'center', marginHorizontal: 8 },
  group: { borderRadius: 26, overflow: 'hidden' },
  groupHeader: { fontSize: 13, textTransform: 'uppercase', marginLeft: 18, marginBottom: 7 },
  groupFooter: { fontSize: 13, marginHorizontal: 18, marginTop: 7, lineHeight: 18 },
  sep: { height: StyleSheet.hairlineWidth, marginLeft: 18 },
  row: { minHeight: 50, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowLabel: { fontSize: 17, flex: 1 },
  rowValue: { fontSize: 17, maxWidth: '60%' },
});
