import { describe, expect, it } from "vitest";
import { deliveryPromise, dispatchPromise, isWorkingDay, lastPiecesCount } from "@/lib/domain/delivery";

const iso = (d: Date) => d.toISOString().slice(0, 10);

describe("deliveryPromise (Europe/Prague)", () => {
  it("Monday morning: delivered Tuesday, before the cutoff", () => {
    const r = deliveryPromise(new Date("2026-12-07T08:00:00+01:00"));
    expect(iso(r.date)).toBe("2026-12-08");
    expect(r.weekday).toBe(2);
    expect(r.beforeCutoff).toBe(true);
  });
  it("Monday after 14:00 ships Tuesday, delivered Wednesday", () => {
    const r = deliveryPromise(new Date("2026-12-07T14:30:00+01:00"));
    expect(iso(r.date)).toBe("2026-12-09");
    expect(r.beforeCutoff).toBe(false);
  });
  it("Friday before cutoff is delivered Monday; weekend likewise", () => {
    expect(iso(deliveryPromise(new Date("2026-12-11T10:00:00+01:00")).date)).toBe("2026-12-14");
    const sat = deliveryPromise(new Date("2026-12-12T10:00:00+01:00"));
    expect(iso(sat.date)).toBe("2026-12-15");
    expect(sat.beforeCutoff).toBe(false);
  });
  it("skips public holidays", () => {
    // Wed 23 Dec 2026 morning: next working days skip 24-26 Dec (Thu-Sat), Sun, so Monday 28th
    expect(iso(deliveryPromise(new Date("2026-12-23T09:00:00+01:00")).date)).toBe("2026-12-28");
    expect(isWorkingDay(new Date("2027-03-29T00:00:00Z"))).toBe(false); // Easter Monday 2027
  });
  it("uses the shop time zone, not UTC", () => {
    // 12:30 UTC in winter = 13:30 Prague: still before 14:00
    expect(deliveryPromise(new Date("2026-12-07T12:30:00Z")).beforeCutoff).toBe(true);
    expect(deliveryPromise(new Date("2026-12-07T13:30:00Z")).beforeCutoff).toBe(false);
  });
});

describe("lastPiecesCount", () => {
  it("flags 1-4 pieces only", () => {
    expect(lastPiecesCount("3")).toBe(3);
    expect(lastPiecesCount("4.00")).toBe(4);
    expect(lastPiecesCount("5")).toBeNull();
    expect(lastPiecesCount("0")).toBeNull();
    expect(lastPiecesCount(null)).toBeNull();
  });
});

describe("dispatchPromise (Europe/Prague)", () => {
  it("working day before 14:00 ships today", () => {
    const r = dispatchPromise(new Date("2026-12-09T13:59:00+01:00"));
    expect(r.kind).toBe("today");
    expect(iso(r.date)).toBe("2026-12-09");
  });
  it("working day from 14:00 ships tomorrow", () => {
    const r = dispatchPromise(new Date("2026-12-09T14:00:00+01:00"));
    expect(r.kind).toBe("tomorrow");
    expect(iso(r.date)).toBe("2026-12-10");
  });
  it("Friday after the cutoff and the weekend ship on Monday", () => {
    for (const [at, kind] of [
      ["2026-12-11T15:00:00+01:00", "weekday"],
      ["2026-12-12T09:00:00+01:00", "weekday"],
      ["2026-12-13T09:00:00+01:00", "tomorrow"],
    ] as const) {
      const r = dispatchPromise(new Date(at));
      expect(r.kind).toBe(kind);
      expect(r.weekday).toBe(1);
      expect(iso(r.date)).toBe("2026-12-14");
    }
  });
  it("a public holiday morning does not ship today", () => {
    // Thu 24 Dec 2026 is a holiday: next working day is Mon 28 Dec
    const r = dispatchPromise(new Date("2026-12-24T09:00:00+01:00"));
    expect(r.kind).toBe("weekday");
    expect(iso(r.date)).toBe("2026-12-28");
    // Easter Monday 2027, morning
    expect(dispatchPromise(new Date("2027-03-29T09:00:00+02:00")).kind).toBe("tomorrow");
  });
  it("evening before a holiday ships after it", () => {
    // Wed 23 Dec after 14:00 -> next working day is Mon 28 Dec
    expect(iso(dispatchPromise(new Date("2026-12-23T16:00:00+01:00")).date)).toBe("2026-12-28");
  });
  it("uses the shop time zone", () => {
    expect(dispatchPromise(new Date("2026-12-09T12:30:00Z")).kind).toBe("today");
    expect(dispatchPromise(new Date("2026-12-09T13:30:00Z")).kind).toBe("tomorrow");
  });
});
