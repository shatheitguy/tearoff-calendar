// Floating glass toolbars shared by the calendar views.

import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, Easing, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import { GlassButton, IconButton } from '../ui/Glass';
import { useStore } from '../store';
import { tr } from '../i18n';
import { useOverlay } from '../overlay';

export function TopBar({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={[styles.top, { paddingTop: insets.top + 6 }]}>{children}</View>;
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
  const openSettings = useOverlay();
  return (
    <View pointerEvents="box-none" style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      <GlassButton onPress={onToday} accessibilityLabel={tr('Today')}>
        <Text style={{ color: t.label, fontSize: 17, fontWeight: '600' }}>{tr('Today')}</Text>
      </GlassButton>
      <GlassButton onPress={onCalendars} accessibilityLabel={tr('Calendars')}>
        <Text style={{ color: t.label, fontSize: 17, fontWeight: '600' }}>{tr('Calendars')}</Text>
        {hasError && <View style={[styles.badge, { backgroundColor: t.accent }]} />}
      </GlassButton>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <IconButton name="settings-outline" label={tr('Settings')} onPress={openSettings} />
        {/* sync with iCloud: only when an account is connected */}
        {accounts.some((a) => a.kind !== 'local') &&
          (syncing ? (
            <GlassButton style={{ width: 44, paddingHorizontal: 0 }} accessibilityLabel={tr('Syncing')}>
              <ActivityIndicator color={t.label} />
            </GlassButton>
          ) : (
            <IconButton name="refresh" label={tr('Sync now')} onPress={syncAll} />
          ))}
      </View>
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
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 6, gap: 8 },
  // above everything on the screen (the paper pad is raised): taps on the buttons always land here
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, zIndex: 50, elevation: 50 },
  badge: { width: 8, height: 8, borderRadius: 4, marginLeft: 4 },
});
