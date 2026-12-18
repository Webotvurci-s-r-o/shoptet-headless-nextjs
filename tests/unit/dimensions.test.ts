import { describe, expect, it } from "vitest";
import { columnLabel } from "@/lib/domain/size-chart";
import { chartNumber, drawingFrame, drawingMeasures, frontMeasures, garmentColumns } from "@/lib/domain/dimensions";

describe("frontMeasures", () => {
  it("backpack front shows width and height", () => {
    expect(frontMeasures([0.315, 0.12, 0.685, 0.853], { w: 30, h: 44, d: 14 })).toEqual({ across: { key: "w", cm: 30 }, up: 44 });
  });
  it("mug with its handle reads as depth", () => {
    expect(frontMeasures([0.305, 0.277, 0.787, 0.823], { w: 9, h: 9, d: 12 }).across).toEqual({ key: "d", cm: 12 });
  });
  it("lamp with equal width and depth keeps width", () => {
    expect(frontMeasures([0.367, 0.097, 0.632, 0.887], { w: 16, h: 42, d: 16 }).across?.key).toBe("w");
  });
  it("works with partial data", () => {
    expect(frontMeasures([0.3, 0.1, 0.7, 0.9], { w: null, h: 20, d: null })).toEqual({ across: null, up: 20 });
    expect(frontMeasures([0.3, 0.1, 0.7, 0.9], { w: 12, h: null, d: 30 }).across).toEqual({ key: "w", cm: 12 });
  });
});

describe("garmentColumns", () => {
  it("finds chest and length, not sleeve length", () => {
    expect(garmentColumns(["Hrudník", "Délka (od ramene k lemu)", "Rukáv"])).toEqual({ across: 0, up: 1 });
    expect(garmentColumns(["Délka rukávu", "Chest", "Length"])).toEqual({ across: 1, up: 2 });
  });
  it("trousers fall back to the waist", () => {
    expect(garmentColumns(["Pas", "Boky", "Délka nohavice"])).toEqual({ across: 0, up: 2 });
  });
  it("nothing drawable", () => {
    expect(garmentColumns(["EU", "UK"])).toEqual({ across: null, up: null });
  });
});

describe("chartNumber", () => {
  it("parses plain numbers and cm", () => {
    expect(chartNumber(102)).toBe(102);
    expect(chartNumber("42 cm")).toBe(42);
    expect(chartNumber("61,5")).toBe(61.5);
  });
  it("ignores other units and text", () => {
    expect(chartNumber("1,1 kg")).toBeNull();
    expect(chartNumber("S/M")).toBeNull();
    expect(chartNumber(undefined)).toBeNull();
  });
});

describe("drawingFrame", () => {
  it("keeps 4:3 and contains the product", () => {
    const f = drawingFrame([0.315, 0.12, 0.685, 0.853]);
    expect(f.w / f.h).toBeCloseTo(4 / 3);
    expect(f.x).toBeLessThan(0.315 * 400);
    expect(f.x + f.w).toBeGreaterThan(0.685 * 400);
    expect(f.y).toBeLessThan(0.12 * 300);
    expect(f.y + f.h).toBeGreaterThan(0.853 * 300);
  });
});

describe("columnLabel", () => {
  const names = { chest: "Obvod hrudníku", waist: "Obvod pasu" };
  it("names plain chest and waist columns as circumferences", () => {
    expect(columnLabel("Hrudník", "cm", names)).toBe("Obvod hrudníku (cm)");
    expect(columnLabel("Pas", "cm", names)).toBe("Obvod pasu (cm)");
    expect(columnLabel("Chest", "cm", { chest: "Chest circumference", waist: "Waist circumference" })).toBe("Chest circumference (cm)");
  });
  it("keeps other columns as they are", () => {
    expect(columnLabel("Délka (od ramene k lemu)", "cm", names)).toBe("Délka (od ramene k lemu, cm)");
    expect(columnLabel("Boky", "cm", names)).toBe("Boky (cm)");
    expect(columnLabel("Hrudník", "cm")).toBe("Hrudník (cm)");
  });
});

describe("drawingMeasures", () => {
  const across = { name: "Šířka hrudníku naplocho", values: ["48,5 cm", "51 cm", "53,5 cm", "56 cm"] };
  const up = { name: "Délka", values: ["72 cm", "74 cm", "76 cm", "78 cm"] };
  it("describes the active row with the size", () => {
    expect(drawingMeasures([across, up], 3, "XL")).toBe("XL: Šířka hrudníku naplocho 56 cm, Délka 78 cm");
    expect(drawingMeasures([across, up], 1, "M")).toBe("M: Šířka hrudníku naplocho 51 cm, Délka 74 cm");
  });
  it("objects have one value and no size; missing parts are skipped", () => {
    expect(drawingMeasures([{ name: "Width", values: ["30 cm"] }, null], 0)).toBe("Width 30 cm");
  });
});
