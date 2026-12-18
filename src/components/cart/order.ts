/** Cart lines newest first (the API appends new lines), shared by the drawer and /kosik/. Stable for equal input. */
export function newestFirst<T>(lines: readonly T[]): T[] {
  return [...lines].reverse();
}
