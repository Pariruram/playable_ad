import { describe, expect, it, vi } from "vitest";
import { createFlow, type FlowEvent, type Phase } from "../../src/core/fsm";

const PHASES: readonly Phase[] = [
  "idle",
  "intro",
  "front",
  "turn",
  "turning",
  "back",
  "done",
  "tune",
  "launch",
  "cta",
];

const ALL_EVENTS: readonly FlowEvent[] = [
  "start",
  "introDone",
  "half",
  "turn",
  "turnDone",
  "washDone",
  "shineDone",
  "tuneDone",
  "launchDone",
];

/** Every guarded transition, in order. */
const HAPPY_PATH: ReadonlyArray<readonly [from: Phase, event: FlowEvent, to: Phase]> = [
  ["idle", "start", "intro"],
  ["intro", "introDone", "front"],
  ["front", "half", "turn"],
  ["turn", "turn", "turning"],
  ["turning", "turnDone", "back"],
  ["back", "washDone", "done"],
  ["done", "shineDone", "tune"],
  ["tune", "tuneDone", "launch"],
  ["launch", "launchDone", "cta"],
];

describe("createFlow", () => {
  it("starts idle by default", () => {
    expect(createFlow().state).toBe("idle");
  });

  it("full happy path: idle → intro → front → turn → turning → back → done → tune → launch → cta", () => {
    const flow = createFlow();
    const visited: Phase[] = [flow.state];
    for (const [from, event, to] of HAPPY_PATH) {
      expect(flow.state).toBe(from);
      expect(flow.dispatch(event)).toBe(true);
      expect(flow.state).toBe(to);
      visited.push(flow.state);
    }
    expect(visited).toEqual([
      "idle",
      "intro",
      "front",
      "turn",
      "turning",
      "back",
      "done",
      "tune",
      "launch",
      "cta",
    ]);
  });

  it("rejects illegal events without changing state", () => {
    const flow = createFlow();
    // idle only accepts `start`.
    for (const event of ALL_EVENTS.filter((event) => event !== "start")) {
      expect(flow.dispatch(event)).toBe(false);
      expect(flow.state).toBe("idle");
    }
    // Unknown event names are also ignored.
    expect(flow.dispatch("nope" as FlowEvent)).toBe(false);
    expect(flow.state).toBe("idle");

    // Correct event, wrong state.
    expect(flow.dispatch("start")).toBe(true);
    expect(flow.state).toBe("intro");
    expect(flow.dispatch("start")).toBe(false); // repeat `start`
    expect(flow.dispatch("half")).toBe(false); // `half` requires `front`
    expect(flow.dispatch("washDone")).toBe(false); // `washDone` requires `back`
    expect(flow.state).toBe("intro");

    // Walk to `turn`; `turn` event only fires once, `half` only in `front`.
    expect(flow.dispatch("introDone")).toBe(true);
    expect(flow.dispatch("half")).toBe(true);
    expect(flow.state).toBe("turn");
    expect(flow.dispatch("half")).toBe(false);
    expect(flow.dispatch("turnDone")).toBe(false); // `turnDone` requires `turning`
    expect(flow.state).toBe("turn");
  });

  it("terminal `cta` state rejects every event", () => {
    const flow = createFlow("cta");
    for (const event of ALL_EVENTS) {
      expect(flow.dispatch(event)).toBe(false);
      expect(flow.state).toBe("cta");
    }
  });

  it("`isWashing()` is true only in `front` and `back`", () => {
    for (const phase of PHASES) {
      const washing = phase === "front" || phase === "back";
      expect(createFlow(phase).isWashing(), phase).toBe(washing);
    }
  });

  it("listeners fire with `{ from, to }` on successful transitions only", () => {
    const flow = createFlow();
    const listener = vi.fn();
    flow.on("change", listener);

    expect(flow.dispatch("start")).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({ from: "idle", to: "intro" });

    // Illegal event: no notification, no state change.
    expect(flow.dispatch("washDone")).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(flow.state).toBe("intro");

    expect(flow.dispatch("introDone")).toBe(true);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenLastCalledWith({ from: "intro", to: "front" });
  });

  it("multiple listeners all fire; returned unsubscribe removes one", () => {
    const flow = createFlow();
    const a = vi.fn();
    const b = vi.fn();
    const offA = flow.on("change", a);
    flow.on("change", b);

    flow.dispatch("start");
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);

    offA();
    flow.dispatch("introDone");
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(2);
  });

  it("`clear()` removes all listeners", () => {
    const flow = createFlow();
    const a = vi.fn();
    const b = vi.fn();
    flow.on("change", a);
    flow.on("change", b);

    flow.clear();

    expect(flow.dispatch("start")).toBe(true);
    expect(a).not.toHaveBeenCalled();
    expect(b).not.toHaveBeenCalled();
    expect(flow.state).toBe("intro"); // transitions still work after `clear()`
  });
});
