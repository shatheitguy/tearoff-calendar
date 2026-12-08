/**
 * A festival sticker stuck on the date: the emoji on a die-cut white disc with a thin
 * shadow, tilted a little as if pressed on by hand. The tilt is fixed per emoji and day,
 * so the same sticker always sits the same way.
 */
import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

export const Sticker = React.memo(function Sticker({ emoji, size, dark, seed = 0 }: { emoji: string; size: number; dark: boolean; seed?: number }) {
  let h = seed;
  for (const ch of emoji) h = (h * 31 + (ch.codePointAt(0) ?? 0)) % 997;
  const tilt = (h % 25) - 12; // −12° … +12°
  const pad = Math.max(2, size * 0.12);
  return (
    <View
      pointerEvents="none"
      style={[
        styles.disc,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          padding: pad,
          backgroundColor: dark ? '#F1EBDD' : '#FFFFFF',
          shadowRadius: Math.max(1, size * 0.06),
          elevation: size > 30 ? 4 : 2,
          transform: [{ rotate: `${tilt}deg` }],
        },
      ]}
    >
      <Text
        style={{ fontSize: (size - 2 * pad) * (Platform.OS === 'android' ? 0.78 : 0.82), lineHeight: size - 2 * pad, textAlign: 'center', includeFontPadding: false }}
        allowFontScaling={false}
      >
        {emoji}
      </Text>
      {/* a faint sheen across the top of the sticker */}
      <View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.12)' }]} />
    </View>
  );
});

const styles = StyleSheet.create({
  disc: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowOffset: { width: 0, height: 1 },
  },
});
