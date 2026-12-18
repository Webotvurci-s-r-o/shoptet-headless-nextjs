import type { cs } from "./cs";
import type { Locale } from "./locale";

/** Widens the `as const` literals of the Czech dictionary so other locales can hold their own strings. */
type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => infer R
    ? (...args: A) => Widen<R>
    : T extends readonly (infer U)[]
      ? readonly Widen<U>[]
      : T extends object
        ? { readonly [K in keyof T]: Widen<T[K]> }
        : T;

/** Shape every UI dictionary must satisfy (the Czech one is the source of truth). */
export type Dict = Widen<typeof cs>;

export type { Locale };
