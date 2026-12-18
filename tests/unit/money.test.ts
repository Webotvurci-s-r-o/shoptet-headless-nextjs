import { describe, expect, it } from "vitest";
import { addMoney, compareMoney, formatMoney, isZeroMoney, subtractMoney, toMoney } from "@/lib/domain/money";

const czk = (a: string) => toMoney(a, "CZK");
const nbsp = (s: string) => s.replace(/\s/g, " ");

describe("Money", () => {
  it("keeps catalog and cart decimals exact", () => {
    expect(czk("500.00").amount).toBe("500.00");
    expect(czk("500").amount).toBe("500");
    expect(toMoney("429.75", "CZK").amount).toBe("429.75");
  });

  it("rejects garbage", () => {
    expect(() => czk("abc")).toThrow();
    expect(() => czk("1e3")).toThrow();
  });

  it("adds and subtracts without float error", () => {
    expect(addMoney(czk("0.1"), czk("0.2")).amount).toBe("0.3");
    expect(addMoney(czk("500"), czk("19.50")).amount).toBe("519.50");
    expect(subtractMoney(czk("260.00"), czk("240")).amount).toBe("20.00");
    expect(subtractMoney(czk("1"), czk("1.50")).amount).toBe("-0.50");
  });

  it("compares across scales", () => {
    expect(compareMoney(czk("500.00"), czk("500"))).toBe(0);
    expect(compareMoney(czk("19.99"), czk("20"))).toBe(-1);
    expect(compareMoney(czk("20.01"), czk("20"))).toBe(1);
  });

  it("refuses to mix currencies", () => {
    expect(() => compareMoney(czk("1"), toMoney("1", "EUR"))).toThrow();
    expect(() => addMoney(czk("1"), toMoney("1", "EUR"))).toThrow();
  });

  it("detects zero", () => {
    expect(isZeroMoney(czk("0.00"))).toBe(true);
    expect(isZeroMoney(czk("0.01"))).toBe(false);
  });

  it("formats per language and currency", () => {
    expect(nbsp(formatMoney(czk("260.00"), "cs"))).toBe("260 Kč");
    expect(nbsp(formatMoney(czk("1299.5"), "cs"))).toBe("1 299,50 Kč");
    expect(formatMoney(toMoney("19.5", "EUR"), "en")).toBe("€19.50");
    expect(formatMoney(toMoney("23.6", "EUR"), "en")).toBe("€23.60");
    expect(formatMoney(toMoney("1000", "EUR"), "en")).toBe("€1,000.00");
    expect(formatMoney(toMoney("4", "EUR"), "en")).toBe("€4.00");
    expect(formatMoney(toMoney("3.2", "EUR"), "en")).toBe("€3.20");
    expect(formatMoney(toMoney("60", "EUR"), "en", { marketing: true })).toBe("€60");
    expect(formatMoney(toMoney("59.5", "EUR"), "en", { marketing: true })).toBe("€59.50");
    expect(nbsp(formatMoney(czk("1500.00"), "cs", { marketing: true }))).toBe("1 500 Kč");
    expect(nbsp(formatMoney(czk("590"), "cs"))).toBe("590 Kč");
  });
});
