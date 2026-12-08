// Floating glass toolbars shared by the calendar views.

import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import { Glass, GlassButton, GlassGroup } from '../ui/Glass';
import { useOverlay } from '../overlay';
import { checkForUpdatesNow, updatesSupported } from '../updates';
import { useStore } from '../store';
import { tr } from '../i18n';

export function TopBar({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={[styles.top, { paddingTop: insets.top + 6 }]}>{children}</View>;
}

type Icon = keyof typeof Ionicons.glyphMap;
type Option = { icon: Icon; label: string; onPress: () => void };

/**
 * The options button of the top bar (the list icon): a small menu with this screen's views and
 * Settings. Returns the bar item and the menu, which the screen renders anywhere.
 */
export function useOptions(items: Option[]) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const openSettings = useOverlay();
  const [open, setOpen] = useState(false);
  const all: Option[] = [
    ...items,
    ...(updatesSupported ? [{ icon: 'cloud-download-outline' as Icon, label: tr('Check for updates'), onPress: () => void checkForUpdatesNow() }] : []),
    { icon: 'settings-outline', label: tr('Settings'), onPress: openSettings },
  ];
  const item = { icon: 'list' as Icon, label: tr('Options'), onPress: () => setOpen(true) };
  const menu = (
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} accessibilityLabel={tr('Close')} />
      <View pointerEvents="box-none" style={[styles.menuWrap, { top: insets.top + 58 }]}>
        <Glass style={[styles.menu, { backgroundColor: t.dark ? '#1C1C1E' : '#FFFFFF' }]}>
          {all.map((o, i) => (
            <Pressable
              key={o.label}
              accessibilityRole="button"
              onPress={() => {
                setOpen(false);
                o.onPress();
              }}
              style={({ pressed }) => [styles.menuRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.separator }, pressed && { backgroundColor: t.fill }]}
            >
              <Text style={[styles.menuText, { color: t.label }]}>{o.label}</Text>
              <Ionicons name={o.icon} size={20} color={t.label} />
            </Pressable>
          ))}
        </Glass>
      </View>
    </Modal>
  );
  return { item, menu };
}

export function BackCapsule({ title, onPress }: { title: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <GlassButton onPress={onPress} accessibilityLabel={title} style={{ paddingLeft: 10 }}>
      <Ionicons name="chevron-back" size={22} color={t.accent} />
      <Text style={{ color: t.accent, fontSize: 17, fontWeight: '600' }}>{title}</Text>
    </GlassButton>
  );
}

export function BottomBar({ onToday, onCalendars }: { onToday: () => void; onCalendars: () => void }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { syncing, syncAll, accounts } = useStore();
  const hasError = accounts.some((a) => a.error);
  const icloud = accounts.some((a) => a.kind !== 'local');
  return (
    <View pointerEvents="box-none" style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      <GlassButton onPress={onToday} accessibilityLabel={tr('Today')}>
        <Text style={{ color: t.label, fontSize: 17, fontWeight: '600' }}>{tr('Today')}</Text>
      </GlassButton>
      {/* calendars, and sync once an iCloud account is connected (settings live in the top bar) */}
      <GlassGroup
        items={[
          { icon: 'calendar-outline', label: tr('Calendars'), onPress: onCalendars, color: hasError ? t.accent : undefined },
          ...(icloud ? [{ icon: (syncing ? 'hourglass-outline' : 'refresh') as 'refresh', label: syncing ? tr('Syncing') : tr('Sync now'), onPress: () => { if (!syncing) syncAll(); } }] : []),
        ]}
      />
    </View>
  );
}

/** Slide+fade a view in whenever `k` changes (month/week/year paging). */
export function PageTransition({ k, dir, children, style }: { k: string; dir: number; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [k, v]);
  const translate = v.interpolate({ inputRange: [0, 1], outputRange: [dir * 48, 0] });
  return <Animated.View style={[style, { opacity: v, transform: [{ translateX: translate }] }]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 6, gap: 8, zIndex: 50, elevation: 50 },
  menuWrap: { position: 'absolute', right: 16, alignItems: 'flex-end' },
  menu: { minWidth: 220, borderRadius: 16, overflow: 'hidden' },
  menuRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 13, gap: 16 },
  menuText: { fontSize: 16 },
  // above everything on the screen (the paper pad is raised): taps on the buttons always land here
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, zIndex: 50, elevation: 50 },
  badge: { width: 8, height: 8, borderRadius: 4, marginLeft: 4 },
});
