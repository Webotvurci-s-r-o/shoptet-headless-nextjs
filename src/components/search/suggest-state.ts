import type { Suggestions } from "@/lib/search/types";

export type SuggestState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "ok"; q: string; data: Suggestions }
  | { kind: "error" };

/** Suggestions usable for keyboard/mouse: only a response for exactly the current term. */
export function freshData(state: SuggestState, term: string): Suggestions | null {
  return state.kind === "ok" && state.q === term ? state.data : null;
}

/** Previous response kept on screen (inert) while the answer for the current term is on its way. */
export function staleData(state: SuggestState, term: string): Suggestions | null {
  return state.kind === "ok" && state.q !== term ? state.data : null;
}
