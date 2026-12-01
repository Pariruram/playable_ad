/**
 * Adaptive quality controller.
 *
 * Feeds on per-frame durations (milliseconds) from the single native render loop
 * and emits a discrete quality `level` (0 = highest quality, e.g. pixel ratio 1.65).
 *
 * - Ignores the first `warmupMs` of active time.
 * - Averages frame time over ~`windowMs` windows.
 * - Steps down one level when a window's average exceeds `poorFrameMs`.
 * - Steps up one level only after `stepUpWindows` consecutive good windows
 *   (average below `goodFrameMs`), with hysteresis. The good/poor thresholds
 *   are disjoint and a change always resets the consecutive-good counter, so
 *   it cannot oscillate.
 * - Never exceeds `levelCount - 1`, never drops below 0.
 */

export interface QualityController {
  /** Current discrete quality level (0 = highest). */
  readonly level: number;
  /** Feed one frame's duration in milliseconds; returns the current level. */
  sample(frameMs: number): number;
}

export interface QualityOptions {
  /** Active milliseconds to ignore before evaluating. Default 1000. */
  warmupMs?: number;
  /** Window length in active milliseconds. Default 2000. */
  windowMs?: number;
  /** Average frame time (ms) above which a window is "poor". Default 22. */
  poorFrameMs?: number;
  /** Average frame time (ms) below which a window is "good". Default 17. */
  goodFrameMs?: number;
  /** Consecutive good windows required to step up. Default 3. */
  stepUpWindows?: number;
  /** Clamp for a single sample so spikes can't dominate. Default 100. */
  maxSampleMs?: number;
}

const DEFAULTS = {
  warmupMs: 1000,
  windowMs: 2000,
  poorFrameMs: 22,
  goodFrameMs: 17,
  stepUpWindows: 3,
  maxSampleMs: 100,
} as const;

export function createQualityController(levelCount: number, options: QualityOptions = {}): QualityController {
  const total = Math.max(1, Math.floor(levelCount));
  const warmupMs = options.warmupMs ?? DEFAULTS.warmupMs;
  const windowMs = options.windowMs ?? DEFAULTS.windowMs;
  const poorFrameMs = options.poorFrameMs ?? DEFAULTS.poorFrameMs;
  const goodFrameMs = options.goodFrameMs ?? DEFAULTS.goodFrameMs;
  const stepUpWindows = Math.max(1, Math.floor(options.stepUpWindows ?? DEFAULTS.stepUpWindows));
  const maxSampleMs = options.maxSampleMs ?? DEFAULTS.maxSampleMs;

  let level = 0;
  let activeMs = 0;
  let windowElapsed = 0;
  let windowFrames = 0;
  let goodWindows = 0;

  return {
    get level() {
      return level;
    },
    sample(frameMs: number): number {
      // Skip non-finite, zero (e.g. first frame / pause-resume), negative samples.
      if (!Number.isFinite(frameMs) || frameMs <= 0) {
        return level;
      }
      const dt = Math.min(frameMs, maxSampleMs);
      activeMs += dt;
      if (activeMs < warmupMs) {
        return level;
      }
      windowElapsed += dt;
      windowFrames += 1;
      if (windowElapsed < windowMs) {
        return level;
      }

      const averageMs = windowElapsed / windowFrames;
      windowElapsed = 0;
      windowFrames = 0;

      if (averageMs > poorFrameMs) {
        goodWindows = 0;
        if (level < total - 1) {
          level += 1;
        }
      } else if (averageMs < goodFrameMs) {
        goodWindows += 1;
        if (goodWindows >= stepUpWindows && level > 0) {
          level -= 1;
          goodWindows = 0;
        }
      } else {
        goodWindows = 0;
      }

      return level;
    },
  };
}
