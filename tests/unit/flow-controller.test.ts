import { describe, expect, it, vi } from "vitest";
import { createEventBus } from "../../src/app/events";
import { createFlowController } from "../../src/app/flow";
import { TIMING } from "../../src/config";
import { createFlow } from "../../src/core/fsm";

describe("createFlowController", () => {
  it("dispatches and forwards every successful transition to `flow:change`", () => {
    const bus = createEventBus();
    const changes = vi.fn();
    bus.on("flow:change", changes);
    const flow = createFlowController(createFlow(), bus);

    expect(flow.dispatch("start")).toBe(true);
    expect(flow.state).toBe("intro");
    expect(changes).toHaveBeenCalledWith({ from: "idle", to: "intro" });

    expect(flow.dispatch("launchDone")).toBe(false);
    expect(changes).toHaveBeenCalledTimes(1);
  });

  it("completes intro at TIMING.intro, not before", () => {
    const flow = createFlowController(createFlow());
    flow.dispatch("start");
    flow.beginIntro(1000);

    expect(flow.update(1000 + TIMING.intro - 1, false).introDone).toBe(false);
    expect(flow.state).toBe("intro");

    const tick = flow.update(1000 + TIMING.intro, false);
    expect(tick.introDone).toBe(true);
    expect(flow.state).toBe("front");
  });

  it("completes intro instantly under reduced motion", () => {
    const flow = createFlowController(createFlow());
    flow.dispatch("start");
    flow.beginIntro(0);
    expect(flow.update(1, true).introDone).toBe(true);
  });

  it("beginTurn dispatches `turn`, records the start time and completes at TIMING.turn", () => {
    const flow = createFlowController(createFlow());
    flow.dispatch("start");
    flow.beginIntro(0);
    flow.update(TIMING.intro, false);
    flow.dispatch("half");
    expect(flow.state).toBe("turn");

    expect(flow.beginTurn(500)).toBe(500);
    expect(flow.state).toBe("turning");
    expect(flow.update(500 + TIMING.turn - 1, false).turnDone).toBe(false);
    expect(flow.update(500 + TIMING.turn, false).turnDone).toBe(true);
    expect(flow.state).toBe("back");
  });

  it("uses the reduced 460 ms turn window", () => {
    const flow = createFlowController(createFlow());
    flow.dispatch("start");
    flow.beginIntro(0);
    flow.update(TIMING.intro, false);
    flow.dispatch("half");
    flow.beginTurn(0);
    expect(flow.update(459, true).turnDone).toBe(false);
    expect(flow.update(460, true).turnDone).toBe(true);
  });

  it("exposes shine progress and hands off to tune after 1830 ms", () => {
    const flow = createFlowController(createFlow());
    flow.dispatch("start");
    flow.beginIntro(0);
    flow.update(TIMING.intro, false);
    flow.dispatch("half");
    flow.beginTurn(0);
    flow.update(TIMING.turn, false);
    flow.dispatch("washDone");
    flow.beginDone(2000);

    const half = flow.update(2000 + TIMING.shine / 2, false);
    expect(half.shineProgress).toBeCloseTo(0.5);
    expect(half.shineDone).toBe(false);
    expect(flow.state).toBe("done");

    const late = flow.update(2000 + 1831, false);
    expect(late.shineDone).toBe(true);
    expect(flow.state).toBe("tune");
  });

  it("reports `isWashing` only for front/back", () => {
    const flow = createFlowController(createFlow());
    expect(flow.isWashing()).toBe(false);
    flow.dispatch("start");
    flow.beginIntro(0);
    flow.update(TIMING.intro, false);
    expect(flow.isWashing()).toBe(true);
    flow.dispatch("half");
    expect(flow.isWashing()).toBe(false);
    flow.dispatch("turn");
    flow.dispatch("turnDone");
    expect(flow.isWashing()).toBe(true);
  });

  it("dispose removes the bus forwarder and clears the FSM listeners", () => {
    const bus = createEventBus();
    const changes = vi.fn();
    bus.on("flow:change", changes);
    const flow = createFlowController(createFlow(), bus);
    flow.dispatch("start");
    expect(changes).toHaveBeenCalledTimes(1);

    flow.dispose();
    bus.emit("flow:change", { from: "intro", to: "front" });
    expect(changes).toHaveBeenCalledTimes(2); // only the manual emit; controller no longer forwards
    expect(flow.dispatch("introDone")).toBe(true); // FSM still works, but no forwarder
    expect(changes).toHaveBeenCalledTimes(2);
  });
});
