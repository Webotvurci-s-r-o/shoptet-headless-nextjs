import { describe, expect, it } from "vitest";
import { sortPayments } from "@/lib/domain/payments";

describe("sortPayments", () => {
  it("puts card first and cash last, keeping order otherwise", () => {
    const out = sortPayments([
      { code: "cashOnDelivery", name: "Dobírka" },
      { code: "other", name: "Hotově při převzetí" },
      { code: "transfer", name: "Převod" },
      { code: "paymentCard", name: "Kartou online" },
    ]);
    expect(out.map((m) => m.name)).toEqual(["Kartou online", "Převod", "Dobírka", "Hotově při převzetí"]);
  });
});
