import presetsJson from "./presets.json";
import { play, prerender } from "./synth";
import type { Preset } from "./synth";

const presets = presetsJson as unknown as Record<string, Preset>;

/** Presets the playable can play; first-wash sounds are warmed first. */
const PRELOAD_IDS = [
  "spray",
  "rain_loop",
  "ui_confirm",
  "sparkle",
  "whoosh",
  "engine_small_loop",
  "conveyor_loop",
  "drop_place",
  "ui_click",
  "tire_screech",
  "win_jingle",
  "lose_jingle",
] as const;

export interface AudioPort {
  unlock(): void;
  /** Pre-render the presets used by the game in idle slices (no AudioContext needed). */
  preload(): void;
  hose(on: boolean): void;
  garage(on: boolean): void;
  rev(time: number, speed: number): void;
  end(): void;
  cruise(): void;
  snd(id: string, volume?: number, rate?: number): AudioBufferSourceNode | null;
  setMuted(muted: boolean): void;
  suspend(): void;
  resume(): void;
  ready(): AudioContextState | "none";
  dispose(): void;
}

export function createAudio(): AudioPort {
  let context: AudioContext | null = null;
  let main: GainNode | null = null;
  let engineBus: GainNode | null = null;
  let jet: AudioBufferSourceNode | null = null;
  let gate: AudioBufferSourceNode | null = null;
  let engine: AudioBufferSourceNode | null = null;
  let sub: AudioBufferSourceNode | null = null;
  let muted = false;

  function bus(volume: number, destination: AudioNode): GainNode {
    const node = context!.createGain();
    node.gain.value = volume;
    node.connect(destination);
    return node;
  }

  function unlock(): void {
    if (!context) {
      const AudioContextClass =
        window.AudioContext ??
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) {
        return;
      }
      try {
        context = new AudioContextClass();
        main = context.createGain();
        main.gain.value = muted ? 0 : 0.76;
        main.connect(context.destination);
        engineBus = bus(0.68, main);
      } catch {
        context = null;
        main = null;
        engineBus = null;
        return;
      }
    }
    if (context.state === "suspended") {
      void context.resume().catch(() => {});
    }
  }

  function snd(
    id: string,
    volume = 0.42,
    rate = 1,
    destination: AudioNode | null = main,
  ): AudioBufferSourceNode | null {
    const preset = presets[id];
    if (!context || !destination || context.state !== "running" || !preset) {
      return null;
    }
    return play(context, destination, preset, { gain: volume, rate });
  }

  function stop(source: AudioBufferSourceNode | null): void {
    try {
      source?.stop();
    } catch {
      // already stopped
    }
  }

  let preloaded = false;
  function preload(): void {
    if (preloaded) {
      return;
    }
    preloaded = true;
    // Runs during the loading screen: synthesize every preset once, before any gesture/sound.
    for (const id of PRELOAD_IDS) {
      const preset = presets[id];
      if (preset) {
        prerender(preset);
      }
    }
  }

  function hose(on: boolean): void {
    if (on) {
      if (!jet) {
        snd("spray", 0.39, 1.21);
        jet = snd("rain_loop", 0.19, 1.77);
      }
    } else {
      stop(jet);
      jet = null;
    }
  }

  function rev(time: number, speed: number): void {
    if (!engine) {
      engine = snd("engine_small_loop", 0.88, 0.69, engineBus);
      sub = snd("engine_small_loop", 0.37, 0.47, engineBus);
    }
    if (!engine || !context) {
      return;
    }
    const up =
      time < 1.08
        ? 0.64 + 0.57 * Math.pow(Math.sin((time / 1.08) * Math.PI), 2)
        : 0.9 + Math.min(0.94, speed / 25);
    const shift = time > 1.9 ? 0.075 * Math.sin(time * 7) : 0;
    engine.playbackRate.setTargetAtTime(up + shift, context.currentTime, 0.045);
    sub?.playbackRate.setTargetAtTime(0.64 * (up + shift), context.currentTime, 0.048);
  }

  function garage(on: boolean): void {
    if (on && !gate) {
      gate = snd("conveyor_loop", 0.23, 0.81);
    } else if (!on) {
      stop(gate);
      gate = null;
    }
  }

  function end(): void {
    if (context && engineBus) {
      engineBus.gain.setTargetAtTime(0.0001, context.currentTime, 0.15);
      try {
        engine?.stop(context.currentTime + 0.66);
        sub?.stop(context.currentTime + 0.66);
      } catch {
        // already stopped
      }
    }
    garage(false);
  }

  function cruise(): void {
    if (context && engineBus) {
      engineBus.gain.setTargetAtTime(0.26, context.currentTime, 0.35);
    }
    garage(false);
  }

  preload();

  return {
    unlock,
    preload,
    hose,
    garage,
    rev,
    end,
    cruise,
    snd: (id, volume, rate) => snd(id, volume, rate),
    setMuted(next) {
      muted = next;
      if (context && main) {
        main.gain.setTargetAtTime(next ? 0 : 0.76, context.currentTime, 0.04);
      }
    },
    suspend() {
      void context?.suspend().catch(() => {});
    },
    resume() {
      void context?.resume().catch(() => {});
    },
    ready: () => context?.state ?? "none",
    dispose() {
      stop(jet);
      stop(gate);
      stop(engine);
      stop(sub);
      jet = gate = engine = sub = null;
      engineBus = null;
      main = null;
      void context?.close().catch(() => {});
      context = null;
    },
  };
}
