import type { Group } from "three";
import type { EventBus } from "../../app/events";
import { gameBus } from "../../app/events";
import type { Stage } from "../../types";
import {
  DROP_MS,
  LIFT,
  SPRING_REBOUND,
  SPRING_REBOUND_SPAN,
  SPRING_SETTLE_EXP,
  SPRING_SPLIT,
  TUNE_STAGE_COUNT,
  VARIANT_COUNT,
} from "./parts";
import { createTuneView } from "./tune-panel-view";

export interface TuneStageOptions {
  /** Install a part; returns the lifted `Group`, or `null` to abort the pick. */
  install(stage: number, variant: number): Group | null;
  /** Event bus; defaults to the app-wide `gameBus`. */
  bus?: EventBus;
}

export interface TuneStage extends Stage {
  /** Guarded pick: `enabled && !done && !animation && variant 0..2`. */
  pick(variant: number): void;
  /** Current stage `0..3`. */
  readonly stage: number;
  /** Whether the stage is currently accepting picks. */
  readonly active: boolean;
}

interface Animation {
  part: Group;
  original: number;
  start: number;
  lift: number;
}

/** Tune controller: stage state, guarded pick, `DROP_MS` spring drop; emits `tune:*` + `audio:cue`. */
export function createTuneStage(host: HTMLElement, options: TuneStageOptions): TuneStage {
  const bus = options.bus ?? gameBus;

  let stage = 0;
  let animation: Animation | null = null;
  let enabled = false;
  let done = false;
  let disposed = false;

  const view = createTuneView({ onPick: (variant) => pick(variant) });

  function render(chosen = -1): void {
    view.render(stage, { chosen, disabled: animation !== null });
  }

  function pick(variant: number): void {
    if (disposed) {
      return;
    }
    if (!enabled || done || animation || variant < 0 || variant >= VARIANT_COUNT) {
      return;
    }
    const part = options.install(stage, variant);
    if (!part) {
      return;
    }
    bus.emit("tune:pick", { stage, variant });
    bus.emit("audio:cue", { id: "ui_click", volume: 0.44 });
    part.position.y += LIFT;
    animation = { part, original: part.position.y - LIFT, start: performance.now(), lift: LIFT };
    render(variant);
  }

  function complete(): void {
    const current = animation;
    if (!current) {
      return;
    }
    current.part.position.y = current.original;
    animation = null;
    bus.emit("tune:mount", { stage });
    bus.emit("audio:cue", { id: "drop_place", volume: 0.62, rate: 0.95 + stage * 0.038 });
    view.flash();
    stage++;
    if (stage === TUNE_STAGE_COUNT) {
      done = true;
      enabled = false;
      view.setVisible(false);
      bus.emit("tune:done", {});
    } else {
      bus.emit("tune:stage", { stage });
      render();
    }
  }

  view.mount(host);

  return {
    enter(): void {
      if (disposed) {
        return;
      }
      if (enabled || done) {
        return;
      }
      enabled = true;
      view.setVisible(true);
      bus.emit("tune:stage", { stage });
      render();
    },

    update(_dt: number, now: number): void {
      if (disposed || !animation) {
        return;
      }
      const progress = Math.min(1, (now - animation.start) / DROP_MS);
      const spring =
        progress < SPRING_SPLIT
          ? 1 - (progress / SPRING_SPLIT) ** SPRING_SETTLE_EXP
          : SPRING_REBOUND * Math.sin((Math.PI * (progress - SPRING_SPLIT)) / SPRING_REBOUND_SPAN);
      animation.part.position.y = animation.original + animation.lift * spring;
      if (progress === 1) {
        complete();
      }
    },

    pick,

    exit(): void {
      if (disposed) {
        return;
      }
      enabled = false;
    },

    reset(): void {
      if (disposed) {
        return;
      }
      if (animation) {
        animation.part.position.y = animation.original;
        animation = null;
      }
      stage = 0;
      enabled = false;
      done = false;
      view.setVisible(false);
      render();
    },

    dispose(): void {
      if (disposed) {
        return;
      }
      disposed = true;
      if (animation) {
        animation.part.position.y = animation.original;
        animation = null;
      }
      view.dispose();
    },

    get stage() {
      return stage;
    },

    get active() {
      return enabled;
    },
  };
}
