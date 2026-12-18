import { hoodCs, type HoodDict } from "@/i18n/hood";
import { blockSources } from "./payload";
import type { HoodKind, HoodPayload } from "./types";

export type XrayKind = HoodKind | "static";

export interface XrayLabel {
  kind: XrayKind;
  text: string;
}

const num = new Intl.NumberFormat("cs-CZ");

function lifetime(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)} s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  if (seconds < 86_400) return `${Math.round(seconds / 3600)} h`;
  return `${Math.round(seconds / 86_400)} d`;
}

function modePart(t: HoodDict, payload: Pick<HoodPayload, "mode" | "revalidate">): string {
  if (payload.mode === "isr") return payload.revalidate ? `ISR ${lifetime(payload.revalidate)}` : "ISR";
  return payload.mode === "static" ? t.xray.modeStatic : t.xray.modeDynamic;
}

/**
 * Label of one block for the Rentgen: "Headless, ProductDetail, 562 b, ISR 1 h".
 * Sources without a matching call of this render are dropped; no source left = static content.
 */
export function blockLabel(attr: string, payload: HoodPayload, t: HoodDict = hoodCs, compact = false): XrayLabel {
  const used = blockSources(attr, payload.entries).filter((s) => s.entries.length > 0);
  const first = used[0];
  if (!first) return { kind: "static", text: t.xray.static };
  const parts = used.map((s) => {
    const cost = s.entries.reduce((sum, e) => sum + (e.cost ?? 0), 0);
    const known = s.entries.some((e) => e.cost !== null);
    const name = t.xray.restNames[s.name as keyof typeof t.xray.restNames] ?? s.name;
    const calls = s.entries.length > 1 ? ` ×${s.entries.length}` : "";
    return [t.xray.kinds[s.kind as HoodKind], `${name}${calls}`, known ? `${num.format(cost)} ${t.xray.bytes}` : null]
      .filter(Boolean)
      .join(", ");
  });
  if (compact) {
    // Narrow viewports: query names only (costs stay in the title), one line.
    const names = used.map((s) => {
      const name = t.xray.restNames[s.name as keyof typeof t.xray.restNames] ?? s.name;
      return s.entries.length > 1 ? `${name} ×${s.entries.length}` : name;
    });
    return { kind: first.kind, text: `${names.join(" + ")}, ${modePart(t, payload)}` };
  }
  return { kind: first.kind, text: `${parts.join(" + ")}, ${modePart(t, payload)}` };
}
