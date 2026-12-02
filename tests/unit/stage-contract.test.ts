import { describe, expect, it } from "vitest";
import type { FinaleStage } from "../../src/stages/finale/finale-stage";
import type { WashStage } from "../../src/stages/wash/wash-stage";
import type { Stage } from "../../src/types";

/** Compile-time check: the argument must be assignable to `Stage`. */
function asStage(stage: Stage): Stage {
  return stage;
}

describe("Stage contract", () => {
  it("WashStage is assignable to Stage", () => {
    const stage = null as unknown as WashStage;
    expect(asStage(stage)).toBe(stage);
  });

  it("FinaleStage is assignable to Stage", () => {
    const stage = null as unknown as FinaleStage;
    expect(asStage(stage)).toBe(stage);
  });
});
