import type { AudioPort } from "../audio/audio";
import type { CameraDirector } from "../camera/director";
import type { CameraPose } from "../camera/poses";
import type { FinaleStage } from "../stages/finale/finale-stage";
import type { WashStage } from "../stages/wash/wash-stage";
import type { Hud } from "../ui/hud";
import type { EventBus } from "./events";
import type { FlowController } from "./flow";

export interface GameWiringOptions {
  bus: EventBus;
  flow: FlowController;
  audio: AudioPort;
  hud: Hud;
  wash: WashStage;
  director: CameraDirector;
  finale: FinaleStage;
  ad: { openStore(): void };
  reducedMotion(): boolean;
  /** Hero mount hook (wheels re-parent on stage 1). */
  onTuneMount(stage: number): void;
  /** Ends a wash stroke when the stage completes mid-gesture. */
  endStroke(): void;
}

/**
 * Routes discrete bus events to flow/HUD/audio/camera/finale. No per-frame work here.
 * Returns one disposer for every listener added.
 */
export function wireGameEvents(options: GameWiringOptions): () => void {
  const {
    bus,
    flow,
    audio,
    hud,
    wash,
    director,
    finale,
    ad,
    reducedMotion,
    onTuneMount,
    endStroke,
  } = options;
  const offs: Array<() => void> = [];

  offs.push(
    bus.on("wash:half", () => {
      endStroke();
      audio.hose(false);
      flow.dispatch("half");
      hud.setTurnVisible(true);
      bus.emit("audio:cue", { id: "ui_confirm", volume: 0.48 });
    }),
    bus.on("wash:done", () => {
      endStroke();
      audio.hose(false);
      flow.dispatch("washDone");
      flow.beginDone(performance.now());
      bus.emit("audio:cue", { id: "sparkle", volume: 0.66 });
    }),
    // `audio:cue` -> `audio.snd`; stages never call audio directly.
    bus.on("audio:cue", (cue) => audio.snd(cue.id, cue.volume, cue.rate)),
    bus.on("finale:cta", () => ad.openStore()),
    bus.on("tune:stage", ({ stage }) =>
      director.play(`tune${stage}` as CameraPose, { reducedMotion: reducedMotion() }),
    ),
    bus.on("tune:mount", ({ stage }) => {
      onTuneMount(stage);
      audio.hose(false);
    }),
    bus.on("tune:done", () => {
      flow.dispatch("tuneDone");
      director.stop();
      finale.start(performance.now(), director.look);
    }),
  );

  offs.push(
    hud.onTurn(() => {
      if (flow.state !== "turn") {
        return;
      }
      hud.setTurnVisible(false);
      const now = flow.beginTurn(performance.now());
      wash.turnStarted(now);
      director.play("turn", { reducedMotion: reducedMotion() });
      bus.emit("audio:cue", { id: "whoosh", volume: 0.52, rate: 0.88 });
    }),
    hud.onMute((muted) => audio.setMuted(muted)),
  );

  return () => {
    for (const off of offs) {
      off();
    }
    offs.length = 0;
  };
}
