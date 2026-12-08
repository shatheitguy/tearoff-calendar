// The in-app update download: a small card above the bottom bar with a progress bar and a cancel
// button, like other apps show while they fetch their update.

import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import { tr } from '../i18n';
import { cancelDownload, DownloadState, onDownload } from '../updates';

export function UpdateProgress() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [s, setS] = useState<DownloadState>(null);
  useEffect(() => onDownload(setS), []);
  if (!s) return null;
  const pct = Math.round(s.progress * 100);
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + 84 }]}>
      <View style={[styles.card, { backgroundColor: t.card, borderColor: t.separator }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.text, { color: t.label }]} numberOfLines={1}>
            {tr('Downloading update {v}… {p}%', { v: s.version, p: pct })}
          </Text>
          <View style={[styles.track, { backgroundColor: t.fill }]}>
            <View style={[styles.bar, { backgroundColor: t.accent, width: `${Math.max(2, pct)}%` }]} />
          </View>
        </View>
        <Pressable onPress={cancelDownload} hitSlop={10} accessibilityLabel={tr('Cancel')} style={styles.x}>
          <Ionicons name="close" size={20} color={t.secondary} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, alignItems: 'center' },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 10, width: '100%', maxWidth: 460, paddingVertical: 12, paddingHorizontal: 14,
    borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, elevation: 6,
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: 4 },
  },
  text: { fontSize: 14, fontWeight: '600', marginBottom: 8 },
  track: { height: 5, borderRadius: 3, overflow: 'hidden' },
  bar: { height: 5, borderRadius: 3 },
  x: { padding: 4 },
});
