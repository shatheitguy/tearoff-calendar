// A tear-off pad: a stack of paper sheets under a twin-wire binding.
//
// Rip: touch the sheet and drag. The corner nearest your finger peels toward it along a fold
// line that follows the finger (bottom-right, bottom-left, top-left or top-right), showing the
// back of the paper. Let go slowly part-way and the sheet settles back; flick fast (or pull it almost
// all the way) and it rips off and falls, revealing the next sheet.
//
// Stick back: swipe up from the lower half (straight up, or up-left / up-right from a bottom
// corner). Yesterday's sheet comes in from the front and presses onto the pad.
//
// Sheets for dates already past are drawn crumpled: they've been torn off once.
// Every frame only updates transforms on views that are cached as textures; nothing re-renders.

import React, { ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, PanResponder, Platform, StyleSheet, useWindowDimensions, View, ViewStyle } from 'react-native';
import { tick } from './haptic';
import { LinearGradient } from 'expo-linear-gradient';
import { Binding, PaperGrain, paperPalette, tearLine } from './Paper';

const CRUMPLE = require('../../assets/crumple.png');
const TORN = require('../../assets/torn-edge.png');
const TORN_SHADOW = require('../../assets/torn-shadow.png');
const native = Platform.OS !== 'web';
const V = (v: number) => new Animated.Value(v, { useNativeDriver: native });
const deg = (a: Animated.Value) => a.interpolate({ inputRange: [-3600, 3600], outputRange: ['-3600deg', '3600deg'] });
const FLICK = 0.55; // px/ms: faster than this along the pull rips the sheet

type Mode = 'none' | 'wait' | 'peel' | 'stick';
const BLOCK = 16; // px of page block under the top sheet when the whole year is still to come
const DECIDE = 6; // px of travel before the direction is locked in

/**
 * Parts of a sheet that are not for tearing (the events list on the daily page) mark a touch
 * that starts on them; the pad then lets that swipe go instead of turning the page.
 */
export const TearGuard = React.createContext<{ current: boolean }>({ current: false });
/** Props for a view whose touches must never tear the sheet. */
export function useNoTear() {
  const g = React.useContext(TearGuard);
  return {
    onTouchStart: () => (g.current = true),
    onTouchEnd: () => (g.current = false),
    onTouchCancel: () => (g.current = false),
  };
}

export function TearPad({
  pageKey,
  render,
  onTurn,
  dark,
  fill = false,
  style,
  used,
  left = 0.5,
}: {
  /** Identity of the current sheet; when it changes the new top sheet is laid flat. */
  pageKey: string | number;
  /** offset -1 = previous sheet, 0 = current, 1 = next; h = pad height (0 until measured). */
  render: (offset: -1 | 0 | 1, h: number) => ReactNode;
  onTurn: (dir: 1 | -1) => void;
  dark: boolean;
  rings?: number[];
  /** Fill the parent's height (daily page) instead of sizing to the next sheet (month). */
  fill?: boolean;
  style?: ViewStyle;
  /** Whether that sheet's date is already past (drawn crumpled). */
  used?: (offset: -1 | 0 | 1) => boolean;
  /** Share of the year's sheets still under this one (0 … 1): the block thins out towards year end. */
  left?: number;
}) {
  const pal = paperPalette(dark);
  const tear = tearLine(useWindowDimensions().width);
  const darkRef = useRef(dark);
  darkRef.current = dark;
  const [size, setSize] = useState({ w: 0, h: 0 });
  // While sticking, the fold layer shows the previous sheet and the current one waits underneath.
  // Keyed by page, so it switches off in the same render the page turns.
  const [revKey, setRevKey] = useState<string | number | null>(null);
  const rev = revKey === pageKey;
  // The hidden sheets (yesterday on top, today underneath) follow a turn once things are quiet,
  // so a turn only rebuilds the two sheets you see and quick swipes stay light.
  const [warmKey, setWarmKey] = useState(pageKey);
  const warm = warmKey === pageKey;
  useEffect(() => {
    const id = setTimeout(() => setWarmKey(pageKey), 500);
    return () => clearTimeout(id);
  }, [pageKey]);
  const keyRef = useRef(pageKey);
  keyRef.current = pageKey;
  const sz = useRef(size);
  sz.current = size;
  const W = size.w;
  const H = size.h;
  const L = 3 * (W + H); // rotated clipping box, big enough to hold the whole sheet at any angle

  // Every animated quantity, updated directly (no React render per frame).
  // Native values: every value set in one frame reaches the screen together. JS-driven values are
  // applied one by one on Android, so the clip box could turn a frame before the page inside it
  // turned back, and the whole sheet wobbled while tearing or sticking.
  const a = useMemo(
    () => ({
      boxX: V(0), boxY: V(0), boxRot: V(0),
      pageX: V(0), pageRot: V(0),
      flapX: V(0), flapRot: V(0),
      foldRot: V(0), foldX: V(0),
      pullX: V(0), pullY: V(0), pullRot: V(0),
      fade: V(1), cast: V(0), torn: V(0),
    }),
    [],
  );
  const drag = useRef(new Animated.ValueXY()).current;
  const mode = useRef<Mode>('none');
  const corner = useRef({ x: 0, y: 0 });
  const busy = useRef(false);
  const padRef = useRef<React.ComponentRef<typeof View>>(null);
  const padPos = useRef({ x: 0, y: 0 });
  const start = useRef({ x: 0, y: 0 });
  const off = useRef({ x: 0, y: 0 }); // stick: where the previous sheet's corner starts (fully off the pad)
  const stickP = useRef(0); // stick progress 0 … 1
  // stick: unit vector from the returning corner out to where it starts, and the finger travel
  // (along the swipe) that brings it all the way back
  const stickDir = useRef({ x: 0, y: 1, len: 400 });
  const stickProgress = (dx: number, dy: number) => {
    const { x, y, len } = stickDir.current;
    return Math.min(1, Math.max(0, -(dx * x + dy * y) / len));
  };
  const revReady = useRef(false);
  // a finger is down on the pad (from touch down to lift, whether or not it became a swipe)
  const held = useRef(false);
  // the page turn was completed by a new touch and the next page isn't drawn yet: the top layer
  // still holds the sheet that just went, so it stays hidden until the new one is there
  const stale = useRef(false);
  // While a page is turning, a clear layer over the pad takes the next touch. The page under the
  // finger is replaced when the turn completes, and Android drops a gesture whose view goes away,
  // so a quick second swipe that landed on the page itself was lost.
  // Its own small component: switching it redraws only the layer, not the whole pad (a render of
  // every sheet right as the page starts to fly would make the throw stutter).
  const shieldCtl = useRef<((on: boolean) => void) | null>(null);
  const setShield = (on: boolean) => shieldCtl.current?.(on);
  const stickDrag = (p: number) => {
    stickP.current = p;
    if (revReady.current) drag.setValue({ x: off.current.x * (1 - p), y: off.current.y * (1 - p) });
  };
  /**
   * Lock the gesture once the finger has travelled far enough:
   *  - left → right sticks the previous sheet back;
   *  - everything else folds a corner: the one the finger pulls away from, so a swipe to the left
   *    lifts a right corner, up lifts a bottom one and down a top one.
   * Only a swipe going left (straight, or up or down to the left) tears the page off; straight up
   * or down just folds the sheet, and it settles back when let go.
   */
  const isBack = (dx: number, dy: number) => dx > 0 && dx >= Math.abs(dy) * 1.5;
  const canRip = (dx: number, dy: number) => dx < 0 && -dx >= Math.abs(dy) * 0.5;
  const decide = (dx: number, dy: number, force = false) => {
    const d = Math.hypot(dx, dy);
    if (d < DECIDE && !force) return false;
    if (d < 2) return false;
    const { w, h } = sz.current;
    const { x: x0, y: y0 } = start.current;
    if (isBack(dx, dy)) {
      // The rip played backwards: the previous sheet unfolds back onto the pad.
      // Its right corner comes back in from the left, the top one if you grabbed the upper half of
      // the page, the bottom one if you grabbed the lower half.
      const C = { x: w, y: y0 < h / 2 ? 0 : h };
      corner.current = C;
      // Start the returning sheet just off the pad: its fold (halfway between the corner's start and
      // the pad corner) sits on the far edge, so it moves from the very first pixel of the swipe
      // instead of waiting off-screen and then jumping in.
      const ux = -dx / d;
      const uy = -dy / d;
      const reach = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([px, py]) => (px - C.x) * ux + (py - C.y) * uy));
      const D = reach * 2 + 6;
      off.current = { x: ux * D, y: uy * D };
      // the fold crosses the pad a little faster than the finger moves, like the rip played back
      stickDir.current = { x: ux, y: uy, len: reach * 0.8 };
      stickP.current = 0;
      revReady.current = false;
      mode.current = 'stick';
      setRevKey(keyRef.current);
      return true;
    }
    const sideways = Math.abs(dx) > d * 0.3;
    const vertical = Math.abs(dy) > d * 0.3;
    corner.current = {
      x: sideways ? (dx < 0 ? w : 0) : x0 < w / 2 ? 0 : w,
      y: vertical ? (dy < 0 ? h : 0) : y0 < h / 2 ? 0 : h,
    };
    mode.current = 'peel';
    return true;
  };
  const measure = () => padRef.current?.measureInWindow((x: number, y: number) => (padPos.current = { x, y }));

  /** Place the fold for a drag of (dx, dy) from the grabbed corner. */
  const layout = (dx: number, dy: number) => {
    const { w, h } = sz.current;
    if (!w || !h) return;
    const BL = 3 * (w + h);
    const C = corner.current;
    const diag = Math.hypot(w, h);
    // Like real paper, the corner can only come in over the page: it never crosses the two edges
    // that meet at it. Clamping each axis keeps the fold continuous when the finger comes back past
    // where it started (the fold just shrinks to nothing) instead of swinging round or snapping.
    dx = C.x === 0 ? Math.max(0, dx) : Math.min(0, dx);
    dy = C.y === 0 ? Math.max(0, dy) : Math.min(0, dy);
    // peel: fold line = perpendicular bisector of the corner and the finger
    const Tx = C.x + dx;
    const Ty = C.y + dy;
    let nx = C.x - Tx;
    let ny = C.y - Ty;
    let len = Math.hypot(nx, ny);
    if (len < 0.01) {
      nx = C.x - w / 2;
      ny = C.y - h / 2;
      len = 0;
      const k = Math.hypot(nx, ny);
      nx /= k;
      ny /= k;
    } else {
      nx /= len;
      ny /= len;
    }
    const c = (nx * (C.x + Tx) + ny * (C.y + Ty)) / 2 + (len === 0 ? 1 : 0);
    const theta = (Math.atan2(ny, nx) * 180) / Math.PI;
    const e = c - (nx * w) / 2 - (ny * h) / 2; // page centre's distance to the fold
    const t = e - BL / 2;
    a.boxX.setValue(t * nx);
    a.boxY.setValue(t * ny);
    a.boxRot.setValue(theta);
    a.pageX.setValue(-t);
    a.pageRot.setValue(-theta);
    // the page mirrored across the fold, centred e beyond it, rotated θ+180 relative to the box
    a.flapX.setValue(BL / 2 + e); // centre sits e beyond the fold (box-local x = BL + e)
    a.flapRot.setValue(theta + 180);
    // shading strip along the fold, inside the flap, turned back to the fold's direction
    a.foldRot.setValue(-(theta + 180));
    a.foldX.setValue(-e);
    a.torn.setValue(len > 1 ? 1 : 0);
    // the lifted sheet's shadow on the next one; kept light on white paper so it doesn't grey it out
    a.cast.setValue(Math.min(darkRef.current ? 0.2 : 0.09, len / diag / (darkRef.current ? 2 : 4)));
    a.fade.setValue(stale.current ? 0 : len > diag * 1.6 ? Math.max(0, 1 - (len - diag * 1.6) / (diag * 0.5)) : 1);
  };

  const reset = () => {
    mode.current = 'none';
    drag.setValue({ x: 0, y: 0 });
    a.pullX.setValue(0);
    a.pullY.setValue(0);
    a.pullRot.setValue(0);
    a.fade.setValue(1);
    a.cast.setValue(0);
    a.torn.setValue(0);
    corner.current = { x: sz.current.w, y: sz.current.h };
    mode.current = 'peel';
    layout(0, 0);
    mode.current = 'none';
  };

  // Drive the geometry from the drag value, also while it animates after release.
  useLayoutEffect(() => {
    const id = drag.addListener(({ x, y }) => mode.current !== 'none' && mode.current !== 'wait' && layout(x, y));
    return () => drag.removeListener(id);
  }, []);
  useLayoutEffect(() => {
    if (rev && mode.current === 'stick' && !revReady.current) {
      revReady.current = true;
      stickDrag(stickP.current);
    }
  }, [rev]);
  // A new top sheet (or a stick that was let go) lies flat again.
  useLayoutEffect(() => {
    if (rev) return;
    revReady.current = false;
    busy.current = false;
    stale.current = false;
    if (!held.current && !turning.current) setShield(false);
    // A quick second swipe already under way (it began while the last page was still going): it
    // carries on with the page now on top instead of being cut off by laying the sheet flat.
    if (held.current && mode.current !== 'none') {
      a.fade.setValue(1);
      if (mode.current === 'stick') {
        if (revKey !== pageKey) setRevKey(pageKey);
      } else if (mode.current === 'peel') {
        const v = (drag as any).__getValue?.() ?? { x: 0, y: 0 };
        layout(v.x, v.y);
      } else {
        reset(); // lays it flat and sets the mode to none: the finger hasn't decided yet
        mode.current = 'wait';
      }
      return;
    }
    reset();
  }, [pageKey, size.w, size.h, rev]);
  // The top sheet mounts in the same commit its fold values are first set, and those first values
  // could be lost on launch: lay it flat once more after it is on screen.
  const ready0 = size.w > 0 && size.h > 0;
  useEffect(() => {
    if (!ready0) return;
    const id = requestAnimationFrame(() => {
      if (mode.current === 'none' && !busy.current) reset();
    });
    return () => cancelAnimationFrame(id);
  }, [ready0]);

  /** The page turn still animating (1 tear, -1 stick back), if any. */
  const turning = useRef<0 | 1 | -1>(0);
  const turnAfter = (dir: 1 | -1) => {
    turning.current = dir;
    return () => {
      if (turning.current !== dir) return; // already completed by a new touch
      turning.current = 0;
      finish(dir);
    };
  };
  const finish = (dir: 1 | -1) => {
    mode.current = 'none';
    setRevKey(null); // batched with the page turn, so no stale reversed state can come back later
    // The pad is free as soon as the turn is done, not once the next page is drawn (that took long
    // enough for a quick second swipe to be over before it was noticed). Until it is drawn the top
    // layer still holds the old sheet, so a swipe that starts meanwhile doesn't show it.
    stale.current = true;
    busy.current = false;
    if (dir === 1) a.fade.setValue(0); // the torn sheet is gone
    // if the page didn't change after all (nothing further to turn to), show the sheet again
    setTimeout(() => {
      if (!stale.current) return;
      stale.current = false;
      if (!held.current) setShield(false);
      if (mode.current === 'none') reset();
      else a.fade.setValue(1);
    }, 600);
    onTurnRef.current(dir);
  };
  const onTurnRef = useRef(onTurn);
  onTurnRef.current = onTurn;

  // The finger is tracked here rather than through PanResponder's gesture state: after a sheet was
  // stuck back that state could keep a stale touch, so a plain tap looked like a long drag, tore
  // the page and never reached the day under the finger.
  const touch0 = useRef({ x: 0, y: 0 });
  const guard = useRef(false);
  const trail = useRef<{ x: number; y: number; t: number }[]>([]);
  type Ev = { nativeEvent: { pageX: number; pageY: number; timestamp?: number } };
  const moved = (e: Ev) => ({ dx: e.nativeEvent.pageX - touch0.current.x, dy: e.nativeEvent.pageY - touch0.current.y });
  const far = (e: Ev, d: number) => {
    const m = moved(e);
    return Math.hypot(m.dx, m.dy) > d;
  };
  const sample = (e: Ev) => {
    const t = Date.now();
    const tr = trail.current;
    tr.push({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, t });
    while (tr.length > 2 && t - tr[0].t > 100) tr.shift();
  };
  /** px per ms over the last tenth of a second. */
  const velocity = () => {
    const tr = trail.current;
    if (tr.length < 2) return { vx: 0, vy: 0 };
    const a0 = tr[0];
    const a1 = tr[tr.length - 1];
    const dt = Math.max(1, a1.t - a0.t);
    return { vx: (a1.x - a0.x) / dt, vy: (a1.y - a0.y) / dt };
  };

  const pan = useRef(
    PanResponder.create({
      // never takes the touch at the start (taps belong to the days); only notes where it began
      onStartShouldSetPanResponderCapture: (e) => {
        touch0.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
        held.current = true;
        trail.current = [];
        // Touched while a page is still turning (or the next one isn't drawn yet): this touch is a
        // quick next swipe, so the pad takes it at once. Completing the turn redraws the page, which
        // keeps the app busy for a moment, and meanwhile a scroll view around the pad would take a
        // vertical swipe for itself: the swipe up was lost. (Taps don't reach the page mid-turn anyway.)
        const claim = turning.current !== 0 || stale.current;
        // Swiping again before the last page has gone: that turn completes now, so quick swipes
        // each turn a page instead of the second one being lost.
        if (turning.current) {
          const dir = turning.current;
          turning.current = 0;
          drag.stopAnimation();
          finish(dir);
          a.fade.setValue(0); // the sheet that was going is hidden until the next page is drawn
          drag.setValue({ x: 0, y: 0 });
        }
        return claim;
      },
      onMoveShouldSetPanResponder: (e) => !busy.current && !guard.current && e.nativeEvent.touches.length <= 1 && far(e, 6),
      onMoveShouldSetPanResponderCapture: (e) => !busy.current && !guard.current && e.nativeEvent.touches.length <= 1 && far(e, 8),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        // Don't guess yet: the first real movement decides (and then locks) what this gesture is.
        start.current = { x: touch0.current.x - padPos.current.x, y: touch0.current.y - padPos.current.y };
        // a gesture whose end never arrived left a sheet half-way: lay it flat before starting again
        if (mode.current === 'stick') setRevKey(null);
        if (mode.current !== 'none') drag.setValue({ x: 0, y: 0 });
        mode.current = 'wait';
        sample(e);
        measure(); // keep the pad position fresh for the next touch (the pad can scroll)
      },
      onPanResponderMove: (e) => {
        sample(e);
        const g = moved(e);
        if (mode.current === 'wait' && !decide(g.dx, g.dy)) return;
        const clearlyRight = g.dx > DECIDE * 2 && g.dx >= Math.abs(g.dy) * 2.5;
        if (mode.current === 'peel' && clearlyRight && Math.hypot(g.dx, g.dy) < sz.current.w * 0.5) {
          // A thumb arcs: the swipe started one way but is really going back a page: stick, don't rip.
          drag.setValue({ x: 0, y: 0 });
          decide(g.dx, g.dy, true);
        }
        if (mode.current === 'stick') {
          stickDrag(stickProgress(g.dx, g.dy));
          return;
        }
        if (mode.current === 'peel') drag.setValue({ x: g.dx, y: g.dy });
      },
      onPanResponderRelease: (e) => {
        try {
          release(e);
        } finally {
          setShield(turning.current !== 0);
        }
      },
      onPanResponderTerminate: () => {
        setShield(turning.current !== 0);
        terminate();
      },
    }),
  ).current;
  /** The finger came off the pad (a tap too): the clear layer goes once nothing is turning. */
  function lift(e: { nativeEvent: { touches: readonly unknown[] } }) {
    if (e.nativeEvent.touches.length > 0) return;
    held.current = false;
    if (!turning.current) setShield(false);
  }
  function release(e: Ev) {
    held.current = false;
    sample(e);
    const g = { ...moved(e), ...velocity() };
    const { w, h } = sz.current;
    const diag = Math.hypot(w, h) || 800;
    if (mode.current === 'wait' && !decide(g.dx, g.dy, true)) {
      mode.current = 'none'; // a tap: nothing to do
      return;
    }
    if (mode.current === 'stick') {
      const now = Math.max(stickP.current, stickProgress(g.dx, g.dy));
      const settle = () => {
        // wait for the reversed layers if the swipe was quicker than a render
        if (!revReady.current) {
          revReady.current = true;
          stickDrag(now);
        }
      };
      settle();
      busy.current = true;
      const speed = -(g.vx * stickDir.current.x + g.vy * stickDir.current.y); // along the swipe
      if (now > 0.45 || speed > FLICK) {
        // unfold the rest of the way and press it flat; the tick goes with the release, not after
        tick();
        Animated.timing(drag, { toValue: { x: 0, y: 0 }, duration: 320 * (1 - now) + 140, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(turnAfter(-1));
      } else {
        // not far enough: it folds away again
        Animated.timing(drag, { toValue: off.current, duration: 200 + 260 * now, easing: Easing.out(Easing.quad), useNativeDriver: false }).start(() => {
          busy.current = false;
          setRevKey(null);
        });
      }
      return;
    }
    const d = Math.hypot(g.dx, g.dy) || 1;
    const speed = (g.vx * g.dx + g.vy * g.dy) / d; // along the pull
    const pulledFar = d > diag * 1.1;
    // only a swipe going left tears the page off; straight up or down just settles back
    if (canRip(g.dx, g.dy) && (speed > FLICK || pulledFar)) {
      // rip: carry on in the same direction until the sheet is off the pad
      busy.current = true;
      tick();
      const k = (diag * 2.3) / d;
      Animated.timing(drag, {
        toValue: { x: g.dx * k, y: g.dy * k },
        duration: Math.max(200, 420 - speed * 120),
        easing: Easing.out(Easing.quad),
        useNativeDriver: false,
      }).start(turnAfter(1));
    } else {
      // let go slowly: the paper settles back onto the pad
      // let go slowly: the paper settles back flat, easing in without overshooting the corner
      Animated.timing(drag, { toValue: { x: 0, y: 0 }, duration: 260 + Math.min(180, d * 0.4), easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => {
        if (!busy.current) mode.current = 'none';
      });
    }
  }
  function terminate() {
    held.current = false;
    Animated.timing(drag, { toValue: { x: 0, y: 0 }, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    if (mode.current === 'stick') setRevKey(null);
  }

  const abs = StyleSheet.absoluteFill;
  const crumple = (o: -1 | 0 | 1) =>
    used?.(o) ? (
      // the wrapper keeps the overlay out of hit-testing (an Image's own pointerEvents isn't honoured
      // on Android), otherwise days on a past month's sheet couldn't be tapped
      <View pointerEvents="none" style={abs}>
        <Image source={CRUMPLE} resizeMode="stretch" style={[abs, { width: '100%', height: '100%', opacity: dark ? 0.45 : 0.75 }]} />
      </View>
    ) : null;
  const ready = W > 0 && H > 0;
  // last sheet of the year: nothing left underneath but the board
  const blockH = Math.round(BLOCK * Math.min(1, Math.max(0, left)) * 2) / 2;
  const lines = Math.max(1, Math.round(blockH / 1.5));

  return (
    <TearGuard.Provider value={guard}>
    <View style={[styles.wrap, fill && { flex: 1 }, style]}>
      <Binding dark={dark} />
      <View
        style={[{ userSelect: 'none' } as any, fill && { flex: 1 }]}
        ref={padRef}
        onTouchEnd={lift}
        onTouchCancel={lift}
        onLayout={(e) => {
          setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
          measure();
        }}
        {...pan.panHandlers}
      >
        {/* cardboard backing board the pad is glued to: shows past the paper at the sides and below */}
        <View pointerEvents="none" style={[styles.board, { backgroundColor: pal.board, borderColor: pal.boardEdge }]}>
          <LinearGradient
            colors={dark ? ['rgba(255,255,255,0.04)', 'rgba(0,0,0,0.25)'] : ['rgba(255,255,255,0.12)', 'rgba(0,0,0,0.18)']}
            style={StyleSheet.absoluteFill}
          />
        </View>
        {/* the block of sheets still to come: many fine page edges, a little uneven */}
        <View pointerEvents="none" style={[styles.block, { height: blockH, bottom: -blockH }]}>
          {Array.from({ length: lines }, (_, i) => {
            const k = lines > 1 ? i / (lines - 1) : 0;
            const wob = ((i * 37) % 5) * 0.35;
            return (
              <View
                key={i}
                style={{
                  height: blockH / lines,
                  marginLeft: wob + k * 1.2,
                  marginRight: ((i * 53) % 4) * 0.35 + k * 1.2,
                  backgroundColor: i % 3 ? pal.edge2 : pal.edge1,
                  borderBottomWidth: 0.6,
                  borderBottomColor: dark ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.14)',
                  opacity: 1 - k * 0.2,
                }}
              />
            );
          })}
          {/* light from above: the top of the block is brighter, the sides fall into shadow */}
          <LinearGradient
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            colors={['rgba(0,0,0,0.22)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.22)']}
            locations={[0, 0.04, 0.96, 1]}
            style={StyleSheet.absoluteFill}
          />
          <LinearGradient colors={['rgba(0,0,0,0.18)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.12)']} locations={[0, 0.25, 1]} style={StyleSheet.absoluteFill} />
        </View>

        {/* next sheet waits underneath; it also gives the pad its height when not filling */}
        <View style={[fill ? abs : null, styles.clip]}>
          {/* Every sheet a swipe can need is built ahead and only shown or hidden: building one
              while the finger is moving stalled the start of the swipe. */}
          {render(1, H)}
          {crumple(1)}
          <View pointerEvents="none" style={[abs, { backgroundColor: pal.paper, opacity: rev ? 1 : 0 }]}>
            {(warm || rev) && render(0, H)}
            {(warm || rev) && crumple(0)}
          </View>
          <Animated.View pointerEvents="none" style={[styles.cast, { opacity: a.cast }]} />
        </View>

        {ready && (
          <Animated.View
            // box-none here and on the clip box: the box is far bigger than the page (so the fold can
            // turn freely) and reaches over the top and bottom bars; only the page itself takes touches
            pointerEvents="box-none"
            style={[
              abs,
              styles.top,
              {
                opacity: a.fade,
                transformOrigin: 'top',
                transform: [{ translateX: a.pullX }, { translateY: a.pullY }, { rotate: deg(a.pullRot) }],
              },
            ]}
          >
            {/* rotated clipping box: everything past the fold line is cut away */}
            <Animated.View
              pointerEvents="box-none"
              style={{
                position: 'absolute', left: W / 2 - L / 2, top: H / 2 - L / 2, width: L, height: L, overflow: 'hidden',
                transform: [{ translateX: a.boxX }, { translateY: a.boxY }, { rotate: deg(a.boxRot) }],
              }}
            >
              {/* the part of the sheet still flat on the pad */}
              <Animated.View
                shouldRasterizeIOS
                style={{ position: 'absolute', left: L / 2 - W / 2, top: L / 2 - H / 2, width: W, height: H, transform: [{ translateX: a.pageX }, { rotate: deg(a.pageRot) }] }}
              >
                {/* The page you touched stays mounted even while sticking: if the view under the finger
                    went away mid-swipe, Android would drop the rest of the gesture (the lift too) and
                    leave the returning sheet stuck halfway. The previous sheet is laid over it instead. */}
                {render(0, H)}
                {crumple(0)}
                {/* never takes touches: it goes away the moment a stick completes, and a quick next swipe
                    that landed on it would be dropped with it. The page below stays mounted. */}
                <View pointerEvents="none" style={[abs, { backgroundColor: pal.paper, opacity: rev ? 1 : 0 }]}>
                  {(warm || rev) && render(-1, H)}
                  {(warm || rev) && crumple(-1)}
                </View>
              </Animated.View>
              {/* the folded part: back of the paper, mirrored across the fold */}
              <Animated.View
                pointerEvents="none"
                style={{
                  position: 'absolute', left: L / 2 - W / 2, top: L / 2 - H / 2, width: W, height: H, overflow: 'hidden',
                  // only there while a corner is lifted: if the fold values ever lag behind (they start at 0,
                  // which lays the flap right over the page), the page still shows instead of a blank back
                  opacity: a.torn,
                  transform: [{ translateX: a.flapX }, { rotate: deg(a.flapRot) }],
                }}
              >
                {/* Mirrored across the fold, the sheet's top edge lands at the flap's bottom: that is
                    where it tore away from the binding, so it ends in a ragged, fibrous edge. */}
                <Image source={TORN} resizeMode="repeat" style={[styles.flapTear, { tintColor: pal.paper }]} />
                <View style={[styles.flapBody, { backgroundColor: pal.paper }]}>
                <PaperGrain dark={dark} />
                {/* Thin paper: the print on the front shows faintly through the back, mirrored. The flap
                    is the page turned 180° about the fold; flipping it top to bottom as well makes it a
                    true reflection, so each line of ink sits right behind where it was printed. */}
                <View
                  pointerEvents="none"
                  renderToHardwareTextureAndroid
                  needsOffscreenAlphaCompositing
                  style={{ position: 'absolute', top: 0, left: 0, width: W, height: H, opacity: dark ? 0.1 : 0.08, transform: [{ scaleY: -1 }] }}
                >
                  {render(0, H)}
                  <View style={[abs, { backgroundColor: pal.paper, opacity: rev ? 1 : 0 }]}>
                    {(warm || rev) && render(-1, H)}
                  </View>
                </View>
                <View style={[abs, { backgroundColor: dark ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.35)' }]} />
                {/* shading that hugs the fold, turned back to the fold's direction */}
                <Animated.View style={{ position: 'absolute', left: W / 2 - L, top: H / 2 - L, width: 2 * L, height: 2 * L, transform: [{ rotate: deg(a.foldRot) }] }}>
                  <Animated.View style={{ position: 'absolute', left: L - 60, top: 0, bottom: 0, width: 60, transform: [{ translateX: a.foldX }] }}>
                    <LinearGradient
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      colors={dark ? ['rgba(0,0,0,0)', 'rgba(0,0,0,0.45)'] : ['rgba(0,0,0,0)', 'rgba(0,0,0,0.16)']}
                      style={abs}
                    />
                  </Animated.View>
                </Animated.View>
                </View>
              </Animated.View>
            </Animated.View>
          </Animated.View>
        )}

        <Shield ctl={shieldCtl} />

        {/* ragged stubs left in the binding by the sheets already torn off */}
        {/* The strip with the punched holes stays on the wires when a sheet tears off below them,
            so a peel never lifts paper out from under the springs. */}
        <View pointerEvents="none" style={[styles.stubs, { height: tear + 3 }]}>
          <View style={[styles.stubBody, { height: tear - 3, backgroundColor: pal.paper }]}>
            <PaperGrain dark={dark} />
          </View>
          <Image source={TORN_SHADOW} resizeMode="repeat" style={[styles.stubImg, { top: tear - 3, opacity: dark ? 0.9 : 1 }]} />
          <Image source={TORN} resizeMode="repeat" style={[styles.stubImg, { top: tear - 3, tintColor: pal.paper }]} />
        </View>
      </View>
    </View>
    </TearGuard.Provider>
  );
}

/** A clear layer over the pad that takes touches while switched on. */
function Shield({ ctl }: { ctl: React.MutableRefObject<((on: boolean) => void) | null> }) {
  const [on, setOn] = useState(false);
  ctl.current = setOn;
  // above the sheets (they sit at zIndex 2), or the touch would still land on the page itself
  return <View pointerEvents={on ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, { zIndex: 4 }]} collapsable={false} />;
}

const styles = StyleSheet.create({
  wrap: {
    zIndex: 5,
    marginBottom: BLOCK + 7, // room for the page block and the board under it
    // the pad hangs on a wall
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
  },
  top: { zIndex: 2 },
  clip: { overflow: 'hidden', borderBottomLeftRadius: 1.5, borderBottomRightRadius: 1.5 },
  board: { position: 'absolute', top: -6, left: -5, right: -5, bottom: -(BLOCK + 7), borderRadius: 3, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  block: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
  cast: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000' },
  stubs: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden', zIndex: 3, borderTopLeftRadius: 1.5, borderTopRightRadius: 1.5 },
  stubBody: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  stubImg: { position: 'absolute', top: 0, left: 0, width: '100%', height: 6 },
  flapBody: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 4, overflow: 'hidden', borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  flapTear: { position: 'absolute', left: 0, right: 0, bottom: 0, width: '100%', height: 6 },
});
