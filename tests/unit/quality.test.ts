import { describe, expect, it } from "vitest";
import { createQualityController } from "../../src/core/quality";
import type { QualityController } from "../../src/core/quality";

const LEVELS = 4; // QUALITY.pixelRatios length
const WARMUP = 1000;
const WINDOW = 2000;

/** Feed `ms` total active time in `frameMs`-sized frames. */
function feed(q: QualityController, frameMs: number, ms: number): number {
  const frames = Math.round(ms / frameMs);
  let level = q.level;
  for (let f = 0; f < frames; f++) {
    level = q.sample(frameMs);
  }
  return level;
}

describe("createQualityController", () => {
  it("ignores frames during warmup (~1s)", () => {
    const q = createQualityController(LEVELS);
    feed(q, 100, WARMUP - 100); // poor frames, still inside warmup
    expect(q.level).toBe(0);
  });

  it("ignores zero, negative and non-finite samples (pause/resume, first frame)", () => {
    const q = createQualityController(LEVELS);
    expect(q.sample(0)).toBe(0);
    expect(q.sample(-5)).toBe(0);
    expect(q.sample(Number.NaN)).toBe(0);
    expect(q.sample(Number.POSITIVE_INFINITY)).toBe(0);
    expect(q.level).toBe(0);
  });

  it("averages over ~2s windows: no step down on a short poor burst", () => {
    const q = createQualityController(LEVELS);
    feed(q, 16, WARMUP);
    feed(q, 40, 300); // brief poor burst inside an otherwise good window
    expect(q.level).toBe(0);
  });

  it("steps down one level when a ~2s window averages poor (>22ms)", () => {
    const q = createQualityController(LEVELS);
    feed(q, 16, WARMUP);
    feed(q, 16, WINDOW); // one good window
    expect(q.level).toBe(0);
    feed(q, 40, WINDOW); // one poor window
    expect(q.level).toBe(1);
    feed(q, 40, WINDOW); // another poor window -> one more level
    expect(q.level).toBe(2);
  });

  it("never steps below the last (lowest quality) level", () => {
    const q = createQualityController(LEVELS);
    feed(q, 16, WARMUP);
    feed(q, 50, WINDOW * 12); // many poor windows
    expect(q.level).toBe(LEVELS - 1);
  });

  it("steps up with hysteresis after several consecutive good windows", () => {
    const q = createQualityController(LEVELS);
    feed(q, 16, WARMUP);
    feed(q, 50, WINDOW); // down to level 1
    expect(q.level).toBe(1);
    expect(feed(q, 16, WINDOW)).toBe(1); // good window 1
    expect(feed(q, 16, WINDOW)).toBe(1); // good window 2
    expect(feed(q, 16, WINDOW)).toBe(0); // good window 3 -> up
  });

  it("does not oscillate: no rapid down/up toggling in adjacent windows", () => {
    const q = createQualityController(LEVELS);
    feed(q, 16, WARMUP);
    feed(q, 50, WINDOW); // down to 1
    expect(q.level).toBe(1);
    expect(feed(q, 16, WINDOW)).toBe(1); // a single good window can't undo the down-step
    expect(feed(q, 16, WINDOW)).toBe(1); // nor can two
    expect(feed(q, 16, WINDOW)).toBe(0); // only after several good windows
  });

  it("resets the consecutive-good counter when a window is not good", () => {
    const q = createQualityController(LEVELS);
    feed(q, 16, WARMUP);
    feed(q, 50, WINDOW); // down to 1
    feed(q, 16, WINDOW); // good 1
    feed(q, 20, WINDOW); // neutral (17..22ms) resets
    feed(q, 16, WINDOW); // good 1
    expect(q.level).toBe(1); // only 1 consecutive good window so far
  });
});
