import { describe, expect, it } from "vitest";
import { offerSizePick, selectedSizeLabel, sizeKeyByLabel } from "@/lib/domain/size-sync";
import type { OptionAxis } from "@/lib/domain/variant-select";

const axes: OptionAxis[] = [
  { code: "velikost", name: "Velikost", kind: "size", values: [{ key: "s", label: "S", color: null }, { key: "xl", label: "XL", color: null }] },
];

describe("size sync", () => {
  it("finds the axis key by label", () => {
    expect(sizeKeyByLabel(axes[0], " xl ")).toBe("xl");
    expect(sizeKeyByLabel(axes[0], "XXL")).toBeNull();
    expect(sizeKeyByLabel(undefined, "S")).toBeNull();
  });
  it("reads the selected size label", () => {
    expect(selectedSizeLabel(axes, { velikost: "s" })).toBe("S");
    expect(selectedSizeLabel(axes, {})).toBe("");
  });
  it("offers a pick only for a different pickable size", () => {
    const pickable = new Set(["s", "xl"]);
    expect(offerSizePick("XL", "S", pickable)).toBe(true);
    expect(offerSizePick("S", "s", pickable)).toBe(false);
    expect(offerSizePick("M", "S", pickable)).toBe(false);
  });
});
