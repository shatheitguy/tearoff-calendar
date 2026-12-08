// Shared "printed calendar" look: paper colours, inks, grain and the ring binding.
// Light mode is cream paper with dark ink; dark mode is a dark sheet with light ink.

import React from 'react';
import { Image, Platform, PlatformColor, StyleSheet, useWindowDimensions, View } from 'react-native';
import { hasSystemAccent } from '../theme';
import { LinearGradient } from 'expo-linear-gradient';

export const SERIF = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, "Times New Roman", serif' });
const GRAIN = require('../../assets/paper-grain.png');
const LOOP = require('../../assets/binding-loop.png');
const LOOP_DARK = require('../../assets/binding-loop-dark.png');
const LOOP_W = 12; // tile width (pt) at scale 1; the loop itself is about 6.5 wide
const LOOP_H = 22;
const PITCH = 15; // loop to loop, so there is a clear gap of paper between them

export function paperPalette(dark: boolean) {
  return dark
    ? {
        paper: '#1F1D1A', ink: '#ECE5D6', faint: 'rgba(236,229,214,0.74)', rule: 'rgba(236,229,214,0.18)',
        blue: '#9DB4FF', red: '#FF6B6B', banner: '#A3202F', border: 'rgba(255,240,210,0.12)',
        desk: '#0B0B0C', edge1: '#1A1815', edge2: '#24211D', grain: 0.9,
        board: '#2E2922', boardEdge: '#1A1713',
      }
    : {
        // pure white paper on a white app, neutral black ink
        paper: '#FFFFFF', ink: '#1A1A1A', faint: 'rgba(0,0,0,0.62)', rule: 'rgba(0,0,0,0.16)',
        blue: '#1F3A8A', red: '#C8102E', banner: '#C8102E', border: 'rgba(0,0,0,0.14)',
        desk: '#FFFFFF', edge1: '#E4E4E4', edge2: '#F5F5F5', grain: 0.12,
        board: '#D6D6D6', boardEdge: '#BDBDBD',
      };
}

/**
 * The printing colour (frame, header band, day numbers). Follows the system accent
 * (Material You on Android 12+); otherwise the system red the rest of the app uses.
 */
export function printInk(dark: boolean): { frame: string; band: string; bandText: string } {
  if (hasSystemAccent) {
    const pc = (n: string) => PlatformColor(`@android:color/${n}`) as unknown as string;
    // Bands use the same shade as everything else (some phones' deep accent tones are a different hue);
    // in dark mode that shade is light, so the band's text is dark.
    return dark ? { frame: pc('system_accent1_200'), band: pc('system_accent1_200'), bandText: '#1C1A17' } : { frame: pc('system_accent1_600'), band: pc('system_accent1_600'), bandText: '#FFFFFF' };
  }
  // no user colour to read (iOS, web, Android before 12): the same system red the app's buttons use
  return dark ? { frame: '#FF453A', band: '#FF453A', bandText: '#1C1A17' } : { frame: '#FF3B30', band: '#FF3B30', bandText: '#FFFFFF' };
}

/** Paper fibres and a faint aged edge; put first inside a sheet with overflow hidden. */
export function PaperGrain({ dark }: { dark: boolean }) {
  return (
    <>
      <Image source={GRAIN} resizeMode="repeat" style={[styles.grain, { opacity: paperPalette(dark).grain }]} />
      {/* room light falls from above: the top of the sheet is a touch brighter */}
      <LinearGradient
        pointerEvents="none"
        colors={dark ? ['rgba(255,245,225,0.06)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.18)'] : ['rgba(255,255,255,0)', 'rgba(255,255,255,0)', 'rgba(0,0,0,0.035)']}
        locations={[0, 0.45, 1]}
        style={styles.grain}
      />
      {/* dark paper only (white paper stays clean): aged edges, and a slight curl at the bottom */}
      {dark && (
        <LinearGradient
          pointerEvents="none"
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          colors={['rgba(0,0,0,0.25)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.25)']}
          locations={[0, 0.07, 0.93, 1]}
          style={styles.grain}
        />
      )}
      {dark && (
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.28)', 'rgba(255,240,210,0.06)']}
          locations={[0, 0.85, 1]}
          style={styles.curl}
        />
      )}
    </>
  );
}

/** Soft wall light behind the pad; use as a screen background. */
export function Wall({ dark }: { dark: boolean }) {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={dark ? ['#1A1917', '#0B0B0A'] : ['#FFFFFF', '#FFFFFF']}
      style={StyleSheet.absoluteFill}
    />
  );
}

/** Printed-ink softness for big type. */
export const inkBleed = (color: string) =>
  /^#[0-9a-f]{8}$/i.test(color) ? { textShadowColor: color, textShadowRadius: 1.2, textShadowOffset: { width: 0, height: 0 } } : {};

/**
 * Twin-wire binding across the top of the sheet, like a wall calendar: each loop is two wire
 * rings that come over the top edge and go down into one square punched hole, with paper
 * showing between the loops. It overlaps the sheet's top edge; put it just before the sheet.
 */
/** How much bigger the wire is drawn: larger on a tablet, as on a big wall calendar. */
export const bindingScale = (screenWidth: number) => (screenWidth >= 700 ? 1.45 : 1);
/** Distance (pt) from the sheet's top edge to just below the punched holes: where a sheet tears off. */
export const tearLine = (screenWidth: number) => Math.round(9 * bindingScale(screenWidth)) + 3;

export function Binding({ dark }: { dark: boolean; rings?: number[] }) {
  const [w, setW] = React.useState(0);
  // the paper edge stays at 10 pt from the top of the binding
  const k = bindingScale(useWindowDimensions().width);
  const lw = LOOP_W * k;
  const pitch = PITCH * k;
  const n = w > 0 ? Math.max(1, Math.floor((w - 10 - lw) / pitch) + 1) : 0;
  const x0 = (w - ((n - 1) * pitch + lw)) / 2; // centred, the same margin at both ends
  const top = 10 - 10 * k;
  return (
    <View style={styles.binding} pointerEvents="none" onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {Array.from({ length: n }, (_, i) => (
        <Image key={i} source={dark ? LOOP_DARK : LOOP} style={[styles.loop, { left: x0 + i * pitch, top, width: lw, height: LOOP_H * k }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  binding: { height: 22, marginTop: 8, marginBottom: -12, zIndex: 10, elevation: 10 },
  loop: { position: 'absolute', top: 0, width: LOOP_W, height: 22 },
  grain: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%' },
  curl: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 34 },
});
