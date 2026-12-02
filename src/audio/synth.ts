// Game sound effects made in code, from measured presets (presets.json).
//
// A preset is { seconds, loop?, layers: [...] }. A layer is one of
//   tone  { wave: sine|square|saw|triangle, f: [from, to] | notes: [[hz, seconds], ...], duty? }
//   fm    { f: [from, to], ratio, index: [from, to] }            a bell or a metallic ring
//   noise { color: white|pink|brown, filter?: [lp|hp|bp, fromHz, toHz, q] }
// with, on any layer: at (start, s), dur (s), amp, env: [attack s, decay s, hold s?] ("flat" for a
// loop), vib: [hz, semitones], am: [hz, depth 0..1], repeat: [count, every s].

export interface Layer {
  kind?: "tone" | "noise" | "fm";
  wave?: "sine" | "square" | "saw" | "triangle";
  f?: [number, number];
  notes?: Array<[number, number]>;
  duty?: number;
  ratio?: number;
  index?: [number, number];
  color?: "white" | "pink" | "brown";
  filter?: ["lp" | "hp" | "bp", number, number, number?];
  at?: number;
  dur?: number;
  amp?: number;
  env?: "flat" | [number, number, number?];
  vib?: [number, number];
  am?: [number, number];
  repeat?: [number, number];
}

export interface Preset {
  seconds: number;
  loop?: boolean;
  layers: Layer[];
}

const TAU = Math.PI * 2;

function noiseSource(color: "white" | "pink" | "brown", seed: number): () => number {
  let state = seed >>> 0;
  let brown = 0;
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  const white = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2147483648 - 1;
  };
  if (color === "brown") {
    return () => {
      brown = (brown + 0.02 * white()) / 1.02;
      return brown * 3.5;
    };
  }
  if (color === "pink") {
    return () => {
      const value = white();
      b0 = 0.99765 * b0 + value * 0.099046;
      b1 = 0.963 * b1 + value * 0.2965164;
      b2 = 0.57 * b2 + value * 1.0526913;
      return (b0 + b1 + b2 + value * 0.1848) * 0.25;
    };
  }
  return white;
}

function wave(kind: string, phase: number, duty?: number): number {
  const p = phase - Math.floor(phase);
  if (kind === "square") {
    return p < (duty ?? 0.5) ? 1 : -1;
  }
  if (kind === "saw") {
    return 2 * p - 1;
  }
  if (kind === "triangle") {
    return 1 - 4 * Math.abs(p - 0.5);
  }
  return Math.sin(TAU * p);
}

function renderLayer(
  layer: Layer,
  out: Float32Array,
  rate: number,
  start: number,
  seed: number,
): void {
  const total = out.length / rate;
  const duration = Math.min(layer.dur ?? total - start, total - start);
  const count = Math.max(0, Math.floor(duration * rate));
  const offset = Math.floor(start * rate);
  const amp = layer.amp ?? 1;
  const flat = layer.env === "flat";
  const envelope = Array.isArray(layer.env) ? layer.env : undefined;
  const [attack, decay, hold] =
    flat || !envelope
      ? [0, 0, 0]
      : [envelope[0] ?? 0.002, envelope[1] ?? duration, envelope[2] ?? 0];
  const noise = layer.kind === "noise" ? noiseSource(layer.color ?? "white", seed) : null;
  let phase = 0;
  let mod = 0;
  let low = 0;
  let band = 0;
  let steps: Array<[number, number]> | null = null;
  if (layer.notes) {
    steps = [];
    let time = 0;
    for (const [hz, length] of layer.notes) {
      steps.push([time, hz]);
      time += length;
    }
  }

  for (let index = 0; index < count && offset + index < out.length; index++) {
    const time = index / rate;
    const u = count > 1 ? index / (count - 1) : 0;
    let hz = 0;
    if (steps) {
      let step = 0;
      while (step + 1 < steps.length && steps[step + 1][0] <= time) {
        step++;
      }
      hz = steps[step][1];
    } else if (layer.f) {
      hz = layer.f[0] * Math.pow(layer.f[1] / layer.f[0], u);
    }
    if (layer.vib) {
      hz *= Math.pow(2, (layer.vib[1] * Math.sin(TAU * layer.vib[0] * time)) / 12);
    }

    let value: number;
    if (layer.kind === "noise") {
      value = noise ? noise() : 0;
      if (layer.filter) {
        const [type, from, to, q = 0.8] = layer.filter;
        const cutoff = Math.min(from * Math.pow(to / from, u), rate / 6.5);
        const f = 2 * Math.sin((Math.PI * cutoff) / rate);
        const damp = 1 / q;
        low += f * band;
        const high = value - low - damp * band;
        band += f * high;
        if (type === "lp") {
          value = low;
        } else if (type === "hp") {
          value = high;
        } else {
          value = band;
        }
      }
    } else if (layer.kind === "fm") {
      const index =
        (layer.index?.[0] ?? 0) + ((layer.index?.[1] ?? 0) - (layer.index?.[0] ?? 0)) * u;
      mod += (hz * (layer.ratio ?? 1)) / rate;
      phase += hz / rate;
      value = Math.sin(TAU * phase + index * Math.sin(TAU * mod));
    } else {
      phase += hz / rate;
      value = wave(layer.wave ?? "sine", phase, layer.duty);
    }

    let envelope = 1;
    if (!flat) {
      if (time < attack) {
        envelope = time / attack;
      } else if (time >= attack + hold) {
        envelope = Math.exp(-(time - attack - hold) / (decay / 4));
      }
      const tail = duration - time;
      if (tail < 0.004) {
        envelope *= tail / 0.004;
      }
    }
    if (layer.am) {
      envelope *= 1 - layer.am[1] * (0.5 + 0.5 * Math.sin(TAU * layer.am[0] * time));
    }
    out[offset + index] += value * envelope * amp;
  }
}

export function render(preset: Preset, rate = 44100): Float32Array {
  const out = new Float32Array(Math.round(preset.seconds * rate));
  preset.layers.forEach((layer, index) => {
    const [count, every] = layer.repeat ?? [1, 0];
    for (let k = 0; k < count; k++) {
      renderLayer(layer, out, rate, (layer.at ?? 0) + k * every, 12345 + index * 977 + k * 131);
    }
  });
  if (preset.loop) {
    const fade = Math.min(Math.floor(0.03 * rate), out.length >> 2);
    const body = out.length - fade;
    for (let index = 0; index < fade; index++) {
      const weight = index / fade;
      out[index] = out[index] * weight + out[body + index] * (1 - weight);
    }
    return level(out.slice(0, body));
  }
  return level(out);
}

// One loudness for every preset: the sounding part at -20 dBFS RMS, peaks under -1 dBFS.
function level(input: Float32Array): Float32Array {
  let peak = 0;
  for (const value of input) {
    peak = Math.max(peak, Math.abs(value));
  }
  if (!peak) {
    return input;
  }
  let sum = 0;
  let count = 0;
  const floor = peak * 0.0032;
  for (const value of input) {
    if (Math.abs(value) > floor) {
      sum += value * value;
      count++;
    }
  }
  const rms = Math.sqrt(sum / Math.max(1, count));
  const gain = Math.min(0.1 / rms, 0.891 / peak);
  const output = new Float32Array(input.length);
  for (let index = 0; index < input.length; index++) {
    output[index] = input[index] * gain;
  }
  return output;
}

const cache = new WeakMap<Preset, { sampleRate: number; buffer: AudioBuffer }>();
const precomputed = new WeakMap<Preset, Float32Array>();
const PRECOMPUTE_RATE = 48000;

/** Render a preset ahead of time (no AudioContext required); `buffer()` reuses the samples. */
export function prerender(preset: Preset, rate = PRECOMPUTE_RATE): Float32Array {
  const existing = precomputed.get(preset);
  if (existing) {
    return existing;
  }
  const data = render(preset, rate);
  precomputed.set(preset, data);
  return data;
}

export function buffer(context: AudioContext, preset: Preset): AudioBuffer {
  const existing = cache.get(preset);
  if (existing && existing.sampleRate === context.sampleRate) {
    return existing.buffer;
  }
  const ready = precomputed.get(preset);
  const data = ready ?? render(preset, context.sampleRate);
  const created = context.createBuffer(
    1,
    data.length,
    ready ? PRECOMPUTE_RATE : context.sampleRate,
  );
  created.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
  cache.set(preset, { sampleRate: context.sampleRate, buffer: created });
  return created;
}

export function play(
  context: AudioContext,
  destination: AudioNode,
  preset: Preset,
  options: { rate?: number; gain?: number; when?: number } = {},
): AudioBufferSourceNode {
  const source = context.createBufferSource();
  const volume = context.createGain();
  source.buffer = buffer(context, preset);
  source.loop = Boolean(preset.loop);
  source.playbackRate.value = options.rate ?? 1;
  volume.gain.value = options.gain ?? 1;
  source.connect(volume).connect(destination);
  source.start(options.when ?? 0);
  return source;
}
