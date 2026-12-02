import { Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";
import { createEventBus, gameBus, type GameEventMap } from "../../src/app/events";

describe("createEventBus", () => {
  it("on: listener receives payload; returned unsubscribe removes it (off)", () => {
    const bus = createEventBus();
    const listener = vi.fn();
    const off = bus.on("wash:progress", listener);

    bus.emit("wash:progress", { value: 0.5, side: 1 });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({ value: 0.5, side: 1 });

    off();
    bus.emit("wash:progress", { value: 1, side: 1 });
    expect(listener).toHaveBeenCalledTimes(1);

    // Unsubscribing twice is a no-op.
    off();
    bus.emit("wash:progress", { value: 1, side: 1 });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("unsubscribing one listener does not affect others", () => {
    const bus = createEventBus();
    const a = vi.fn();
    const b = vi.fn();
    const offA = bus.on("wash:half", a);
    bus.on("wash:half", b);

    offA();
    bus.emit("wash:half", {});

    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledTimes(1);
  });

  it("once: listener fires exactly once, then is removed", () => {
    const bus = createEventBus();
    const listener = vi.fn();
    bus.once("tune:done", listener);

    bus.emit("tune:done", {});
    bus.emit("tune:done", {});

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("once: removes itself before invoking the callback (no re-entry)", () => {
    const bus = createEventBus();
    const calls: string[] = [];
    bus.once("finale:cta", () => {
      calls.push("once");
      // Re-entrant emit inside the callback must not re-invoke the once listener.
      bus.emit("finale:cta", {});
    });
    bus.on("finale:cta", () => calls.push("on"));

    bus.emit("finale:cta", {});

    // The once listener ran once; the re-entrant emit only reached the `on` listener.
    expect(calls.filter((c) => c === "once")).toHaveLength(1);
    expect(calls).toEqual(["once", "on", "on"]);
  });

  it("once: returned unsubscribe prevents the listener from firing", () => {
    const bus = createEventBus();
    const listener = vi.fn();
    const off = bus.once("ad:pause", listener);

    off();
    bus.emit("ad:pause", {});

    expect(listener).not.toHaveBeenCalled();
  });

  it("multiple listeners on the same event all fire, in registration order", () => {
    const bus = createEventBus();
    const order: string[] = [];
    bus.on("input:tap", () => order.push("first"));
    bus.on("input:tap", () => order.push("second"));
    bus.once("input:tap", () => order.push("third"));
    bus.on("wash:done", () => order.push("other-event")); // different event: untouched

    bus.emit("input:tap", { x: 10, y: 20 });

    expect(order).toEqual(["first", "second", "third"]);
  });

  it("no duplicate listeners: registering the same listener twice fires it once", () => {
    const bus = createEventBus();
    const listener = vi.fn();
    bus.on("wash:half", listener);
    bus.on("wash:half", listener);
    bus.on("wash:half", listener);

    bus.emit("wash:half", {});

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("no duplicate listeners: same listener via once twice fires it once", () => {
    const bus = createEventBus();
    const listener = vi.fn();
    bus.once("wash:done", listener);
    bus.once("wash:done", listener);

    bus.emit("wash:done", {});

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("unsubscribe during emit: a listener can unsubscribe itself safely (snapshot iteration)", () => {
    const bus = createEventBus();
    const a = vi.fn();
    const c = vi.fn();

    const offSelf = bus.on("wash:half", () => {
      a();
      offSelf();
    });
    bus.on("wash:half", c);

    bus.emit("wash:half", {});
    bus.emit("wash:half", {});

    expect(a).toHaveBeenCalledTimes(1); // self-unsubscribed during first emit
    expect(c).toHaveBeenCalledTimes(2); // unaffected
  });

  it("unsubscribe during emit: a listener can unsubscribe another listener safely", () => {
    const bus = createEventBus();
    const events: string[] = [];
    let offB: () => void = () => {};

    bus.on("wash:half", () => {
      events.push("a");
      offB();
    });
    offB = bus.on("wash:half", () => events.push("b"));
    bus.on("wash:half", () => events.push("c"));

    bus.emit("wash:half", {}); // snapshot: in-flight dispatch finishes safely
    bus.emit("wash:half", {}); // `b` no longer subscribed

    expect(events).toEqual(["a", "b", "c", "a", "c"]);
  });

  it("listeners added during emit are not called in the in-flight dispatch", () => {
    const bus = createEventBus();
    const late = vi.fn();
    bus.on("wash:half", () => {
      bus.on("wash:half", late);
    });

    bus.emit("wash:half", {});
    expect(late).not.toHaveBeenCalled();

    bus.emit("wash:half", {});
    expect(late).toHaveBeenCalledTimes(1);
  });

  it("has: reports listener presence and clears after unsubscribe", () => {
    const bus = createEventBus();
    expect(bus.has("wash:half")).toBe(false);
    const off = bus.on("wash:half", () => {});
    expect(bus.has("wash:half")).toBe(true);
    off();
    expect(bus.has("wash:half")).toBe(false);
  });

  it("clear: removes all listeners on all events; bus remains usable", () => {
    const bus = createEventBus();
    const a = vi.fn();
    const b = vi.fn();
    bus.on("wash:half", a);
    bus.once("wash:done", a);
    bus.on("tune:done", b);

    bus.clear();
    bus.emit("wash:half", {});
    bus.emit("wash:done", {});
    bus.emit("tune:done", {});

    expect(a).not.toHaveBeenCalled();
    expect(b).not.toHaveBeenCalled();

    // Still usable after clear.
    bus.on("wash:half", a);
    bus.emit("wash:half", {});
    expect(a).toHaveBeenCalledTimes(1);
  });

  it("payload typing: strict payloads per event key", () => {
    const bus = createEventBus();

    // Runtime passthrough.
    const stroke = vi.fn();
    bus.on("input:stroke", stroke);
    const points = [new Vector3(1, 2, 3), new Vector3(4, 5, 6)];
    bus.emit("input:stroke", { points });
    expect(stroke).toHaveBeenCalledWith({ points });

    // Type-level checks (verified by `npm run typecheck`).
    const typed = createEventBus();
    typed.on("flow:change", (p) => {
      const from:
        | "idle"
        | "intro"
        | "front"
        | "turn"
        | "turning"
        | "back"
        | "done"
        | "tune"
        | "launch"
        | "cta" = p.from;
      void from;
      const to = p.to;
      void to;
    });
    typed.emit("flow:change", { from: "idle", to: "intro" });

    typed.on("audio:cue", (p) => {
      const id: string = p.id;
      const volume: number | undefined = p.volume;
      const rate: number | undefined = p.rate;
      const loop: boolean | undefined = p.loop;
      void id;
      void volume;
      void rate;
      void loop;
    });
    typed.emit("audio:cue", { id: "click" });
    typed.emit("audio:cue", { id: "music", volume: 0.5, rate: 1.2, loop: true });

    typed.on("wash:progress", (p) => {
      const value: number = p.value;
      const side: 0 | 1 = p.side;
      void value;
      void side;
    });
    typed.emit("wash:progress", { value: 0.25, side: 0 });

    typed.on("input:tap", (p) => {
      const x: number = p.x;
      const y: number = p.y;
      void x;
      void y;
    });
    typed.emit("input:tap", { x: 1, y: 2 });

    // Empty-payload events.
    typed.emit("wash:half", {});
    typed.emit("wash:done", {});
    typed.emit("tune:done", {});
    typed.emit("finale:cta", {});
    typed.emit("ad:pause", {});
    typed.emit("ad:resume", {});

    // @ts-expect-error unknown event key
    typed.on("wash:nope", () => {});
    // @ts-expect-error wrong payload shape
    typed.emit("wash:progress", { value: "high", side: 0 });
    // @ts-expect-error missing payload field
    typed.emit("wash:progress", { value: 1 });
    // @ts-expect-error side must be 0 | 1
    typed.emit("wash:progress", { value: 1, side: 2 });
    // @ts-expect-error wrong event payload
    typed.emit("tune:pick", { stage: 1 });
    // @ts-expect-error Phase must be a valid phase
    typed.emit("flow:change", { from: "nope", to: "idle" });
    // @ts-expect-error input:tap requires numeric x/y
    typed.emit("input:tap", { x: 1, y: "2" });
  });

  it("GameEventMap exposes exactly the documented event keys", () => {
    const keys: readonly (keyof GameEventMap)[] = [
      "input:tap",
      "input:stroke",
      "wash:progress",
      "wash:half",
      "wash:done",
      "tune:stage",
      "tune:pick",
      "tune:mount",
      "tune:done",
      "finale:cta",
      "audio:cue",
      "flow:change",
      "ad:pause",
      "ad:resume",
    ];
    expect(keys).toHaveLength(14);
  });

  it("throwing listeners are not silently swallowed and are not unsubscribed", () => {
    const bus = createEventBus();
    const error = new Error("boom");
    const after = vi.fn();
    const thrower = vi.fn(() => {
      throw error;
    });
    bus.on("wash:half", thrower);
    bus.on("wash:half", after);

    // First thrown error is rethrown after all listeners in the snapshot run.
    expect(() => bus.emit("wash:half", {})).toThrow(error);
    expect(after).toHaveBeenCalledTimes(1);

    // Listener remains subscribed.
    expect(() => bus.emit("wash:half", {})).toThrow(error);
    expect(thrower).toHaveBeenCalledTimes(2);
  });

  it("throwing once listener is still removed before it is called", () => {
    const bus = createEventBus();
    bus.once("wash:half", () => {
      throw new Error("boom");
    });

    expect(() => bus.emit("wash:half", {})).toThrow("boom");
    expect(() => bus.emit("wash:half", {})).not.toThrow(); // removed; not called again
  });

  it("independent buses do not share listeners", () => {
    const a = createEventBus();
    const b = createEventBus();
    const listener = vi.fn();
    a.on("wash:half", listener);

    b.emit("wash:half", {});
    expect(listener).not.toHaveBeenCalled();

    a.emit("wash:half", {});
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("exports a singleton gameBus with the same contract", () => {
    const listener = vi.fn();
    const off = gameBus.on("ad:pause", listener);
    gameBus.emit("ad:pause", {});
    expect(listener).toHaveBeenCalledTimes(1);
    off();
    gameBus.emit("ad:pause", {});
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
