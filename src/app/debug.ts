import type { AdPort } from "../types";
import type { AudioPort } from "../audio/audio";
import type { RendererHandle } from "../core/renderer";
import type { WebGLCubeRenderTarget } from "three";
import type { FinaleStage } from "../stages/finale/finale-stage";
import type { TuneStage } from "../stages/tune/tune-stage";
import type { WashStage } from "../stages/wash/wash-stage";
import type { Hud } from "../ui/hud";
import type { FlowController } from "./flow";

export interface DebugOptions {
  flow: FlowController;
  wash: WashStage;
  tune: TuneStage;
  finale: FinaleStage;
  audio: AudioPort;
  hud: Hud;
  ad: AdPort;
  renderer: RendererHandle;
  environment: WebGLCubeRenderTarget;
}

/** Install the dev-only `window.__ad` inspector; stripped in release builds. */
export function installDebug({
  flow,
  wash,
  tune,
  finale,
  audio,
  hud,
  ad,
  renderer,
  environment,
}: DebugOptions): void {
  if (!import.meta.env.DEV) {
    return;
  }
  (globalThis as typeof globalThis & { __ad?: unknown }).__ad = {
    state: () => ({
      phase: flow.state,
      progress: wash.display,
      score: wash.lastScore,
      tuneStage: tune.stage,
      finale: finale.state(),
      audio: audio.ready(),
      network: ad.id,
      viewable: ad.isViewable(),
      trackerVisible: !hud.tracker.hidden,
      turnVisible: !hud.turn.hidden,
      // Perf evidence (renderer.info); pixelRatio reflects adaptive DPR.
      drawCalls: renderer.renderer.info.render.calls,
      triangles: renderer.renderer.info.render.triangles,
      pixelRatio: renderer.getPixelRatio(),
      envMap: [environment.width, environment.height],
    }),
    score: () => wash.readScore(),
    cta: () => ad.openStore(),
    paintView: (stride = 34) => wash.paintView(stride),
  };
}
