/**
 * Resolves after the browser has painted the next frame (rAF, then a task). A click handler that awaits this
 * before heavy work (a server action call: argument encoding, router dispatch) lets the click's own feedback
 * paint first (PERF-7: INP of the add click). A hidden tab gets no frames, so it falls back to a task.
 */
export function afterPaint(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== "function" || document.visibilityState === "hidden") {
      setTimeout(resolve, 0);
      return;
    }
    requestAnimationFrame(() => setTimeout(resolve, 0));
  });
}
