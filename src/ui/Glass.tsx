// Liquid Glass primitives. On iOS 26+ these render Apple's real glass material
// (expo-glass-effect / UIGlassEffect). Elsewhere they fall back to a blurred,
// translucent capsule with a specular edge so Android and older iOS match the look.

import React, { useRef } from 'react';
import { Animated, Platform, Pressable, StyleProp, StyleSheet, Text, View, ViewProps, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';

const NATIVE_GLASS = (() => {
  if (Platform.OS !== 'ios') return false;
  try {
    return isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
  } catch {
    return false;
  }
})();

type GlassProps = ViewProps & { tint?: string; style?: StyleProp<ViewStyle> };

export function Glass({ style, tint, children, ...rest }: GlassProps) {
  const t = useTheme();
  if (NATIVE_GLASS) {
    return (
      <GlassView isInteractive tintColor={tint} style={style} {...rest}>
        {children}
      </GlassView>
    );
  }
  const flat = StyleSheet.flatten(style) ?? {};
  const radius = flat.borderRadius ?? 0;
  const layer = { position: 'absolute' as const, top: 0, left: 0, right: 0, bottom: 0, borderRadius: radius };
  return (
    <View style={[styles.shadow, style]} {...rest}>
      {Platform.OS === 'android' ? (
        <View style={[layer, { backgroundColor: tint ?? t.glassFill }]} />
      ) : (
        <>
          <BlurView intensity={40} tint={t.dark ? 'systemChromeMaterialDark' : 'systemChromeMaterialLight'} style={[layer, { overflow: 'hidden' }]} />
          <View style={[layer, { backgroundColor: tint ?? t.glassFill }]} />
        </>
      )}
      <View pointerEvents="none" style={[layer, { borderWidth: 1, borderColor: tint ? 'rgba(255,255,255,0.35)' : t.glassEdge }]} />
      {children}
    </View>
  );
}

/** A pressable glass capsule/circle that squishes on touch, like iOS 26 controls. */
export function GlassButton({
  onPress, children, style, tint, disabled, accessibilityLabel,
}: {
  onPress?: () => void;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  tint?: string;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: Platform.OS !== 'web', speed: 40, bounciness: 10 }).start();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      onPressIn={() => to(1.08)}
      onPressOut={() => to(1)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={{ opacity: disabled ? 0.45 : 1 }}
    >
      <Animated.View style={{ transform: [{ scale }] }}>
        <Glass tint={tint} style={[styles.btn, style]}>
          {children}
        </Glass>
      </Animated.View>
    </Pressable>
  );
}

export function IconButton({
  name, onPress, tint, color, size = 44, label,
}: {
  name: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  tint?: string;
  color?: string;
  size?: number;
  label: string;
}) {
  const t = useTheme();
  return (
    <GlassButton onPress={onPress} tint={tint} accessibilityLabel={label} style={{ width: size, height: size, borderRadius: size / 2, paddingHorizontal: 0 }}>
      <Ionicons name={name} size={size * 0.48} color={color ?? (tint ? '#fff' : t.label)} />
    </GlassButton>
  );
}

export function TextButton({ title, onPress, color, icon, tint }: { title: string; onPress?: () => void; color?: string; icon?: keyof typeof Ionicons.glyphMap; tint?: string }) {
  const t = useTheme();
  const c = color ?? (tint ? '#fff' : t.label);
  return (
    <GlassButton onPress={onPress} tint={tint}>
      {icon && <Ionicons name={icon} size={20} color={c} style={{ marginRight: 2 }} />}
      <Text style={{ color: c, fontSize: 17, fontWeight: '600' }}>{title}</Text>
    </GlassButton>
  );
}

/** Several icon buttons sharing one glass capsule (iOS 26 toolbar group). */
export function GlassGroup({ items }: { items: { icon: keyof typeof Ionicons.glyphMap; onPress: () => void; label: string; color?: string }[] }) {
  const t = useTheme();
  return (
    <Glass style={[styles.btn, { paddingHorizontal: 6, gap: 0 }]}>
      {items.map((it) => (
        <Pressable key={it.label} onPress={it.onPress} accessibilityLabel={it.label} accessibilityRole="button" hitSlop={4} style={styles.groupItem}>
          <Ionicons name={it.icon} size={22} color={it.color ?? t.label} />
        </Pressable>
      ))}
    </Glass>
  );
}

const styles = StyleSheet.create({
  shadow: {
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  btn: {
    height: 44,
    borderRadius: 22,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  groupItem: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
});
