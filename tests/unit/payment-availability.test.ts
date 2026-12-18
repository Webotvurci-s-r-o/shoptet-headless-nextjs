import { describe, expect, it } from "vitest";
import { knownShipping, offeredPayments } from "@/lib/domain/payment-availability";

const pay = [{ guid: "cash" }, { guid: "card" }];

describe("offeredPayments", () => {
  it("drops a payment whose only shipping is not offered", () => {
    expect(offeredPayments(pay, new Set(["courier"]), { cash: ["pickup"] })).toEqual([{ guid: "card" }]);
  });
  it("keeps it when one allowed shipping is offered", () => {
    expect(offeredPayments(pay, new Set(["pickup"]), { cash: ["pickup", "x"] })).toHaveLength(2);
  });
  it("keeps unrestricted payments", () => {
    expect(offeredPayments(pay, new Set(), {})).toHaveLength(2);
  });
});

describe("knownShipping", () => {
  it("drops methods without a config entry", () => {
    expect(knownShipping([{ guid: "a" }, { guid: "boxnow" }], new Set(["a"]))).toEqual([{ guid: "a" }]);
  });
});
