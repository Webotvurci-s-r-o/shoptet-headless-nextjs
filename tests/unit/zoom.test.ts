import { describe, expect, it } from "vitest";
import { HOME, MAX_SCALE, clampView, pinch, swipeDirection, toggleZoom, wheelScale, zoomAt } from "@/lib/domain/zoom";

const stage = { w: 400, h: 800 };
const frame = { w: 400, h: 500 }; // fitted photo, letterboxed vertically

describe("zoom math", () => {
  it("clamps scale and keeps the photo centred when smaller than the stage", () => {
    expect(clampView({ scale: 9, x: 0, y: 0 }, stage, frame).scale).toBe(MAX_SCALE);
    expect(clampView({ scale: 1.2, x: 300, y: 300 }, stage, frame)).toEqual({ scale: 1.2, x: 40, y: 0 });
  });

  it("zooms toward the pointer: the point under it stays put", () => {
    const px = 100;
    const py = 0;
    const v = zoomAt(HOME, 2, px, py, stage, frame);
    // a point at p on screen maps to (p - x) / scale in frame space; must be unchanged
    expect((px - v.x) / v.scale).toBeCloseTo(px, 5);
    expect(v.scale).toBe(2);
  });

  it("never pans past the edges", () => {
    const v = zoomAt(HOME, 2, 200, 0, stage, frame);
    expect(v.x).toBe(-200);
  });

  it("double-tap toggles between zoomed and home", () => {
    const zoomed = toggleZoom(HOME, 50, 0, stage, frame);
    expect(zoomed.scale).toBeGreaterThan(1);
    expect(toggleZoom(zoomed, 0, 0, stage, frame)).toEqual(HOME);
  });

  it("wheel up zooms in, wheel down zooms out", () => {
    expect(wheelScale(1, -100)).toBeGreaterThan(1);
    expect(wheelScale(2, 100)).toBeLessThan(2);
  });

  it("pinch scales by finger distance and follows the midpoint", () => {
    const v = pinch(HOME, { dist: 100, cx: 0, cy: 0 }, { dist: 200, cx: 0, cy: 0 }, stage, frame);
    expect(v.scale).toBe(2);
    const moved = pinch(v, { dist: 200, cx: 0, cy: 0 }, { dist: 200, cx: -30, cy: 0 }, stage, frame);
    expect(moved.x).toBe(v.x - 30);
  });

  it("recognises horizontal swipes only", () => {
    expect(swipeDirection(-90, 10)).toBe(1);
    expect(swipeDirection(90, 10)).toBe(-1);
    expect(swipeDirection(20, 0)).toBe(0);
    expect(swipeDirection(70, 80)).toBe(0);
  });
});
