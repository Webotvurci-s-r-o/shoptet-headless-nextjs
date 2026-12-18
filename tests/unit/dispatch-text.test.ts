import { describe, expect, it } from "vitest";
import { dispatchPromise } from "@/lib/domain/delivery";
import { dispatchLine } from "@/lib/domain/dispatch-text";

const line = (at: string) => dispatchLine(dispatchPromise(new Date(at)));

describe("dispatchLine", () => {
  it("weekday morning ships today", () => {
    expect(line("2026-12-09T09:00:00+01:00")).toBe("Objednávky do 14:00 odesíláme ještě dnes");
  });
  it("Friday after 14:00 promises Monday", () => {
    expect(line("2026-12-11T15:00:00+01:00")).toBe("Objednáte-li nyní, odešleme v pondělí");
  });
  it("Saturday promises Monday", () => {
    expect(line("2026-12-12T09:00:00+01:00")).toBe("Objednáte-li nyní, odešleme v pondělí");
  });
  it("Sunday promises tomorrow (Monday)", () => {
    expect(line("2026-12-13T09:00:00+01:00")).toBe("Objednáte-li nyní, odešleme zítra");
  });
  it("Monday after 14:00 promises tomorrow", () => {
    expect(line("2026-12-14T15:00:00+01:00")).toBe("Objednáte-li nyní, odešleme zítra");
  });
});
