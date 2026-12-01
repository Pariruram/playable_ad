import { describe, expect, it } from "vitest";
import { createOnce } from "../../src/ad/cta";

describe("createOnce", () => {
  it("calls the action only once", () => {
    let calls = 0;
    const run = createOnce(() => {
      calls++;
    });
    run();
    run();
    run();
    expect(calls).toBe(1);
  });
});
