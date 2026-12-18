/** Pure pan/zoom math for the gallery lightbox. Coordinates are px relative to the stage centre. */

export interface View {
  scale: number;
  x: number;
  y: number;
}

export interface Size {
  w: number;
  h: number;
}

export const MIN_SCALE = 1;
export const MAX_SCALE = 4;
/** Source photos top out at 1536 px: past ~2x their natural size they only look blurry. */
export const MIN_MAX_SCALE = 1.25;

/** Highest useful scale: displayed css px never exceed the photo's natural px (but zoom always does something). */
export function maxScaleFor(naturalW: number, frameW: number): number {
  if (!naturalW || !frameW) return MAX_SCALE;
  return Math.min(MAX_SCALE, Math.max(MIN_MAX_SCALE, naturalW / frameW));
}
export const DOUBLE_TAP_SCALE = 2.5;
export const HOME: View = { scale: MIN_SCALE, x: 0, y: 0 };

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Keeps the zoomed frame covering the stage: no panning past its edges, centred when smaller than the stage. */
export function clampView(view: View, stage: Size, frame: Size, max = MAX_SCALE): View {
  const scale = clamp(view.scale, MIN_SCALE, max);
  const maxX = Math.max(0, (frame.w * scale - stage.w) / 2);
  const maxY = Math.max(0, (frame.h * scale - stage.h) / 2);
  return { scale, x: clamp(view.x, -maxX, maxX), y: clamp(view.y, -maxY, maxY) };
}

/** Zooms to `nextScale` keeping the point under (px, py) fixed on screen. */
export function zoomAt(view: View, nextScale: number, px: number, py: number, stage: Size, frame: Size, max = MAX_SCALE): View {
  const scale = clamp(nextScale, MIN_SCALE, max);
  const k = scale / view.scale;
  return clampView({ scale, x: px - (px - view.x) * k, y: py - (py - view.y) * k }, stage, frame, max);
}

/** Double-tap: zoom in toward the point, or back home when already zoomed. */
export function toggleZoom(view: View, px: number, py: number, stage: Size, frame: Size, max = MAX_SCALE): View {
  return view.scale > MIN_SCALE + 0.01 ? HOME : zoomAt(view, DOUBLE_TAP_SCALE, px, py, stage, frame, max);
}

/** Wheel: smooth exponential zoom, so a trackpad pinch (ctrl+wheel, small deltas) and a mouse wheel both feel right. */
export function wheelScale(scale: number, deltaY: number, deltaMode = 0): number {
  const px = deltaMode === 1 ? deltaY * 16 : deltaY;
  return scale * Math.exp(-px * 0.0022);
}

/** Two-finger gesture: scale by the change in finger distance, follow the midpoint (pinch + pan in one). */
export function pinch(
  view: View,
  prev: { dist: number; cx: number; cy: number },
  next: { dist: number; cx: number; cy: number },
  stage: Size,
  frame: Size,
  max = MAX_SCALE,
): View {
  if (prev.dist <= 0) return view;
  const zoomed = zoomAt(view, view.scale * (next.dist / prev.dist), prev.cx, prev.cy, stage, frame, max);
  return clampView({ ...zoomed, x: zoomed.x + (next.cx - prev.cx), y: zoomed.y + (next.cy - prev.cy) }, stage, frame, max);
}

/** Horizontal swipe at home scale: -1 previous, 1 next, 0 not a swipe. */
export function swipeDirection(dx: number, dy: number, min = 60): -1 | 0 | 1 {
  if (Math.abs(dx) < min || Math.abs(dx) < Math.abs(dy) * 1.5) return 0;
  return dx < 0 ? 1 : -1;
}
