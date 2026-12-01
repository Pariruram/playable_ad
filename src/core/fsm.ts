export type Phase =
  | "idle"
  | "intro"
  | "front"
  | "turn"
  | "turning"
  | "back"
  | "done"
  | "tune"
  | "launch"
  | "cta";

export type FlowEvent =
  | "start"
  | "introDone"
  | "half"
  | "turn"
  | "turnDone"
  | "washDone"
  | "shineDone"
  | "tuneDone"
  | "launchDone";

const TRANSITIONS: Record<Phase, Partial<Record<FlowEvent, Phase>>> = {
  idle: { start: "intro" },
  intro: { introDone: "front" },
  front: { half: "turn" },
  turn: { turn: "turning" },
  turning: { turnDone: "back" },
  back: { washDone: "done" },
  done: { shineDone: "tune" },
  tune: { tuneDone: "launch" },
  launch: { launchDone: "cta" },
  cta: {},
};

export interface Flow {
  readonly state: Phase;
  dispatch(event: FlowEvent): boolean;
  on(event: "change", listener: (detail: { from: Phase; to: Phase }) => void): () => void;
  isWashing(): boolean;
  clear(): void;
}

export function createFlow(initial: Phase = "idle"): Flow {
  let state = initial;
  const listeners = new Set<(detail: { from: Phase; to: Phase }) => void>();

  return {
    get state() {
      return state;
    },
    dispatch(event) {
      const next = TRANSITIONS[state][event];
      if (!next) {
        return false;
      }
      const from = state;
      state = next;
      for (const listener of listeners) {
        listener({ from, to: next });
      }
      return true;
    },
    on(_event, listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    isWashing() {
      return state === "front" || state === "back";
    },
    clear() {
      listeners.clear();
    },
  };
}
