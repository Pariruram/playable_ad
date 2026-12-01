import { t } from "../content";

function requireElement<T extends Element>(root: ParentNode, id: string): T {
  const element = root.querySelector<T>(`#${id}`);
  if (!element) {
    throw new Error(`Missing #${id}`);
  }
  return element;
}

export interface Hud {
  readonly root: HTMLElement;
  readonly tracker: HTMLElement;
  readonly turn: HTMLButtonElement;
  readonly mute: HTMLButtonElement;
  readonly jet: SVGElement;
  readonly water: SVGElement;
  readonly spray: SVGElement;
  readonly core: SVGElement;
  readonly flow: SVGElement;
  readonly sparks: HTMLElement;
  readonly shine: HTMLElement;
  onTurn(listener: () => void): () => void;
  onMute(listener: (muted: boolean) => void): () => void;
  setMuted(muted: boolean): void;
  setTrackerVisible(visible: boolean): void;
  setTurnVisible(visible: boolean): void;
  dispose(): void;
}

export function createHud(root: HTMLElement): Hud {
  const tracker = requireElement<HTMLElement>(root, "tracker");
  const turn = requireElement<HTMLButtonElement>(root, "turn");
  const mute = requireElement<HTMLButtonElement>(root, "mute");
  const jet = requireElement<SVGElement>(root, "jet");
  const water = requireElement<SVGElement>(root, "water");
  const spray = requireElement<SVGElement>(root, "spray");
  const core = requireElement<SVGElement>(root, "core");
  const flow = requireElement<SVGElement>(root, "flow");
  const sparks = requireElement<HTMLElement>(root, "sparks");
  const shine = requireElement<HTMLElement>(root, "shine");

  turn.setAttribute("aria-label", t("game.turn"));
  let muted = false;

  const turnListeners = new Set<() => void>();
  const muteListeners = new Set<(muted: boolean) => void>();

  const onTurn = () => {
    for (const listener of turnListeners) {
      listener();
    }
  };
  const onMute = () => {
    muted = !muted;
    setMuted(muted);
    for (const listener of muteListeners) {
      listener(muted);
    }
  };

  function setMuted(next: boolean): void {
    muted = next;
    mute.setAttribute("aria-pressed", String(next));
    mute.setAttribute("aria-label", t(next ? "game.unmute" : "game.mute"));
    mute.dataset.muted = String(next);
  }

  turn.addEventListener("click", onTurn);
  mute.addEventListener("click", onMute);
  setMuted(false);

  return {
    root,
    tracker,
    turn,
    mute,
    jet,
    water,
    spray,
    core,
    flow,
    sparks,
    shine,
    onTurn(listener) {
      turnListeners.add(listener);
      return () => turnListeners.delete(listener);
    },
    onMute(listener) {
      muteListeners.add(listener);
      return () => muteListeners.delete(listener);
    },
    setMuted,
    setTrackerVisible(visible) {
      tracker.hidden = !visible;
    },
    setTurnVisible(visible) {
      turn.hidden = !visible;
    },
    dispose() {
      turn.removeEventListener("click", onTurn);
      mute.removeEventListener("click", onMute);
      turnListeners.clear();
      muteListeners.clear();
    },
  };
}
