/** Wash completion threshold: a side counts as clean at or above this score. */
export const ENOUGH = 0.9;

/** Tracker value after the front side is complete. */
export const HALF_PROGRESS = 50;

/** Tracker value after the back side is complete. */
export const FULL_PROGRESS = 100;

/** Denominator floor so a baseline at/above `ENOUGH` cannot divide by zero. */
export const MIN_SPAN = 0.001;

/** In-side cap; reaching `ENOUGH` reports completion instead. */
export const SIDE_CAP = 49;

/** In-side range before `floor`. */
const SIDE_RANGE = 50;

export interface WashProgress {
  /** True when `lastScore >= ENOUGH`. */
  complete: boolean;
  /** Tracker value for `setProgress`. */
  progress: number;
}

/**
 * Pure wash→progress mapping (`app.ts` `readScore`).
 *
 * - `lastScore >= ENOUGH` → complete; progress `HALF_PROGRESS` (front, `side === 0`) or `FULL_PROGRESS` (back).
 * - Otherwise `max(display, 50 * side + min(49, floor(relative * 50)))` with
 *   `relative = max(0, lastScore - baseline) / max(0.001, ENOUGH - baseline)`.
 */
export function mapWashProgress(
  lastScore: number,
  baseline: number,
  display: number,
  side: number,
): WashProgress {
  if (lastScore >= ENOUGH) {
    return { complete: true, progress: side === 0 ? HALF_PROGRESS : FULL_PROGRESS };
  }
  const relative = Math.max(0, lastScore - baseline) / Math.max(MIN_SPAN, ENOUGH - baseline);
  return {
    complete: false,
    progress:
      Math.max(display, HALF_PROGRESS * side + Math.min(SIDE_CAP, Math.floor(relative * SIDE_RANGE))),
  };
}
