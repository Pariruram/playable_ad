import { describe, expect, it } from "vitest";
import {
  ENOUGH,
  FULL_PROGRESS,
  HALF_PROGRESS,
  MIN_SPAN,
  SIDE_CAP,
  mapWashProgress,
} from "../../src/core/progress";

/** Baseline used while washing (e.g. dirt already removed when a side starts). */
const BASELINE = 0.2;

describe("mapWashProgress", () => {
  it("ENOUGH threshold is 0.9; completion progress is 50 front / 100 back", () => {
    expect(ENOUGH).toBe(0.9);
    expect(HALF_PROGRESS).toBe(50);
    expect(FULL_PROGRESS).toBe(100);
  });

  it("incomplete at `lastScore < ENOUGH`, complete at `lastScore >= ENOUGH`", () => {
    const justBelow = mapWashProgress(ENOUGH - 0.0001, BASELINE, 0, 0);
    expect(justBelow.complete).toBe(false);
    expect(justBelow.progress).toBe(SIDE_CAP); // capped at 49, not yet 50

    const atThreshold = mapWashProgress(ENOUGH, BASELINE, 0, 0);
    expect(atThreshold.complete).toBe(true);
    expect(atThreshold.progress).toBe(HALF_PROGRESS);

    const above = mapWashProgress(ENOUGH + 0.05, BASELINE, 0, 1);
    expect(above.complete).toBe(true);
    expect(above.progress).toBe(FULL_PROGRESS);
  });

  it("front completion (`side === 0`) → 50; back completion (`side === 1`) → 100", () => {
    expect(mapWashProgress(ENOUGH, BASELINE, 0, 0)).toEqual({ complete: true, progress: 50 });
    expect(mapWashProgress(ENOUGH, BASELINE, 50, 1)).toEqual({ complete: true, progress: 100 });
    // Completion ignores `display`.
    expect(mapWashProgress(ENOUGH, BASELINE, 49, 0).progress).toBe(50);
    expect(mapWashProgress(ENOUGH, BASELINE, 99, 1).progress).toBe(100);
  });

  it("baseline: no progress before `lastScore` exceeds baseline", () => {
    // lastScore === baseline → relative 0.
    expect(mapWashProgress(BASELINE, BASELINE, 0, 0).progress).toBe(0);
    expect(mapWashProgress(BASELINE, BASELINE, 50, 1).progress).toBe(50); // back side starts at 50
    // lastScore below baseline → clamped to 0 contribution (never negative).
    expect(mapWashProgress(BASELINE - 0.1, BASELINE, 0, 0).progress).toBe(0);
    expect(mapWashProgress(0, BASELINE, 50, 1).progress).toBe(50);
  });

  it("relative mapping: `min(49, floor(relative * 50))` on top of `50 * side`", () => {
    const span = ENOUGH - BASELINE;
    // Halfway between baseline and ENOUGH → +25.
    expect(mapWashProgress(BASELINE + span / 2, BASELINE, 0, 0).progress).toBe(25);
    expect(mapWashProgress(BASELINE + span / 2, BASELINE, 50, 1).progress).toBe(75);
    // 49% → floor(24.5) = 24.
    expect(mapWashProgress(BASELINE + span * 0.49, BASELINE, 0, 0).progress).toBe(24);
    // Exactly half a percent step granularity: 0.51 → floor(25.5) = 25.
    expect(mapWashProgress(BASELINE + span * 0.51, BASELINE, 0, 0).progress).toBe(25);
    // Approaching ENOUGH caps at 49; completion reports 50/100 separately.
    expect(mapWashProgress(ENOUGH - 0.0001, BASELINE, 0, 0).progress).toBe(SIDE_CAP);
    expect(mapWashProgress(ENOUGH - 0.0001, BASELINE, 50, 1).progress).toBe(50 + SIDE_CAP);
  });

  it("side contributes `50 * side` (front 0, back 50)", () => {
    expect(mapWashProgress(BASELINE, BASELINE, 0, 0).progress).toBe(0);
    expect(mapWashProgress(BASELINE, BASELINE, 0, 1).progress).toBe(50);
  });

  it("progress never decreases below current `display`", () => {
    expect(mapWashProgress(BASELINE, BASELINE, 40, 0).progress).toBe(40);
    expect(mapWashProgress(BASELINE - 0.1, BASELINE, 37, 0).progress).toBe(37);
    expect(mapWashProgress(BASELINE + (ENOUGH - BASELINE) * 0.1, BASELINE, 44, 0).progress).toBe(
      44,
    );
    // Higher computed value still wins.
    expect(mapWashProgress(ENOUGH - 0.0001, BASELINE, 10, 0).progress).toBe(SIDE_CAP);
  });

  it("denominator floor `max(0.001, ENOUGH - baseline)` prevents division by zero", () => {
    expect(MIN_SPAN).toBe(0.001);
    // baseline === ENOUGH → denominator `MIN_SPAN`; lastScore < ENOUGH → relative clamps to 0.
    const r = mapWashProgress(ENOUGH - 0.01, ENOUGH, 0, 0);
    expect(r.complete).toBe(false);
    expect(r.progress).toBe(0);
    expect(Number.isFinite(r.progress)).toBe(true);
    // baseline above ENOUGH → still finite.
    const r2 = mapWashProgress(0.5, 0.95, 0, 0);
    expect(Number.isFinite(r2.progress)).toBe(true);
    expect(r2.progress).toBe(0);
    // baseline at ENOUGH with lastScore at ENOUGH → complete, finite.
    expect(mapWashProgress(ENOUGH, ENOUGH, 0, 0)).toEqual({ complete: true, progress: 50 });
  });

  it("front/back symmetry on a realistic back-side baseline", () => {
    // On back side app sets baseline after turn and `display` = 50.
    const baseline = 0.1;
    const halfway = baseline + (ENOUGH - baseline) / 2;
    expect(mapWashProgress(halfway, baseline, 50, 1).progress).toBe(75);
    expect(mapWashProgress(ENOUGH, baseline, 50, 1)).toEqual({ complete: true, progress: 100 });
  });
});
