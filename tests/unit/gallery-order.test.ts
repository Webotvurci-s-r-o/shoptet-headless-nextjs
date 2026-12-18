import { describe, expect, it } from "vitest";
import { orderShotsByRole, shotsOfColor } from "@/lib/content/gallery-order";
import type { Shot } from "@/lib/content/product-story";

const shot = (name: string, role: Shot["role"]): Shot => ({
  image: { src: `https://x/${name}.jpg`, alt: name, width: 1, height: 1 } as Shot["image"],
  role,
  caption: name,
});
const shots = [shot("front", "front"), shot("back", "back"), shot("cherry", "color"), shot("ecru", "color")];
const at = new Map([["black", 0], ["cherry", 2], ["ecru", 3]]);

describe("shotsOfColor", () => {
  it("main colour: its front plus the neutral shots, no other colour", () => {
    expect(shotsOfColor(shots, at, "black").map((s) => s.caption)).toEqual(["front", "back"]);
  });
  it("another colour: only its own shot", () => {
    expect(shotsOfColor(shots, at, "cherry").map((s) => s.caption)).toEqual(["cherry"]);
  });
  it("shared gallery (colour without own shot) keeps everything", () => {
    expect(shotsOfColor(shots, new Map([["a", -1]]), "a")).toEqual(shots);
    expect(shotsOfColor(shots, at, "unknown")).toEqual(shots);
  });
});

describe("orderShotsByRole", () => {
  it("keeps the lead, then macro, then others, person last", () => {
    const out = orderShotsByRole([shot("a", "front"), shot("m", "onmodel"), shot("b", "back"), shot("x", "macro")]);
    expect(out.map((s) => s.caption)).toEqual(["a", "x", "b", "m"]);
  });
  it("handles empty input", () => {
    expect(orderShotsByRole([])).toEqual([]);
  });
});
