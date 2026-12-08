/**
 * The 1 January sheet: printed like the special first page of a tear-off pad.
 * A gold double frame, two fine firework bursts in gold and the print ink, and a light
 * scatter of confetti. All plain Views (no SVG), drawn once behind the page's text.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';

export const gold = (dark: boolean) => (dark ? '#D9B660' : '#A87C1C');

export function isNewYear(d: Date) {
  return d.getMonth() === 0 && d.getDate() === 1;
}

/** One burst: rays fanning out from a centre, every other one longer, with a spark at each tip. */
function Burst({ x, y, r, rays, colors, opacity }: { x: number; y: number; r: number; rays: number; colors: string[]; opacity: number }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: x - r, top: y - r, width: 2 * r, height: 2 * r, opacity }}>
      {Array.from({ length: rays }, (_, i) => {
        const long = i % 2 === 0;
        const len = r * (long ? 0.62 : 0.42);
        const from = r * 0.3;
        const c = colors[i % colors.length];
        return (
          <View
            key={i}
            style={{
              position: 'absolute', left: r, top: r - 0.6, width: 0, height: 1.2,
              transform: [{ rotate: `${(360 / rays) * i}deg` }],
            }}
          >
            <View style={{ position: 'absolute', left: from, width: len, height: 1.2, borderRadius: 1, backgroundColor: c }} />
            <View style={{ position: 'absolute', left: from + len + 3, top: -1.2, width: 3.6, height: 3.6, borderRadius: 2, backgroundColor: c }} />
          </View>
        );
      })}
      <View style={{ position: 'absolute', left: r - 2.5, top: r - 2.5, width: 5, height: 5, borderRadius: 3, backgroundColor: colors[0] }} />
    </View>
  );
}

export const NewYearDecor = React.memo(function NewYearDecor({ width, height, dark, ink }: { width: number; height: number; dark: boolean; ink: string }) {
  const g = gold(dark);
  const r = Math.min(width * 0.2, 78);
  // confetti: fixed pseudo-random spots, kept to the margins so the text stays clean
  const bits = Array.from({ length: 26 }, (_, i) => {
    const fx = ((i * 73) % 100) / 100;
    const fy = ((i * 41 + 17) % 100) / 100;
    const side = i % 2 === 0;
    return {
      left: side ? 14 + fx * width * 0.16 : width * 0.82 + fx * (width * 0.16 - 14),
      top: 40 + fy * (height * 0.42),
      rot: (i * 47) % 180,
      c: i % 3 === 0 ? ink : g,
      w: i % 4 === 0 ? 7 : 5,
    };
  });
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {/* gold double frame */}
      <View style={[styles.frame, { borderColor: g, top: 14, left: 8, right: 8, bottom: 8, borderWidth: 1.6 }]} />
      <View style={[styles.frame, { borderColor: g, top: 18, left: 12, right: 12, bottom: 12, borderWidth: StyleSheet.hairlineWidth, opacity: 0.8 }]} />
      {/* corner diamonds */}
      {[
        { left: 4, top: 10 },
        { right: 4, top: 10 },
        { left: 4, bottom: 4 },
        { right: 4, bottom: 4 },
      ].map((p, i) => (
        <View key={i} style={[styles.diamond, p, { backgroundColor: g }]} />
      ))}
      {/* bursts sit in the side margins beside the big number, clear of the text */}
      <Burst x={r * 0.55 + 6} y={r + 70} r={r} rays={20} colors={[g, ink]} opacity={dark ? 0.7 : 0.55} />
      <Burst x={width - r * 0.45 - 8} y={r * 0.8 + 150} r={r * 0.75} rays={16} colors={[ink, g]} opacity={dark ? 0.65 : 0.5} />
      {bits.map((b, i) => (
        <View key={i} style={{ position: 'absolute', left: b.left, top: b.top, width: b.w, height: 2, borderRadius: 1, backgroundColor: b.c, opacity: 0.55, transform: [{ rotate: `${b.rot}deg` }] }} />
      ))}
    </View>
  );
});

/** A small printed flourish: ✦ ── ◆ ── ✦ */
export function Flourish({ color }: { color: string }) {
  return (
    <View style={styles.flourish}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <View style={[styles.line, { backgroundColor: color }]} />
      <View style={[styles.diamond, { position: 'relative', backgroundColor: color, width: 8, height: 8 }]} />
      <View style={[styles.line, { backgroundColor: color }]} />
      <View style={[styles.dot, { backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { position: 'absolute', borderRadius: 2 },
  diamond: { position: 'absolute', width: 7, height: 7, transform: [{ rotate: '45deg' }] },
  flourish: { flexDirection: 'row', alignItems: 'center', gap: 6, marginVertical: 6 },
  line: { width: 54, height: 1.2, borderRadius: 1 },
  dot: { width: 4, height: 4, borderRadius: 2 },
});
