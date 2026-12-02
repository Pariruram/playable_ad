const env = import.meta.env;

export const AD = {
  // Compile-time ad network literal (`__AD_NETWORK__`); see src/ad/bridge.ts.
  // `AD.network` is informational; adapter selection does not read it at runtime.
  network: __AD_NETWORK__,
  // `AD.ctaUrl`, `AD.debug` kept; CTA URL + debug remain runtime inputs.
  ctaUrl: env.VITE_CTA_URL ?? "#",
  debug: Boolean(env.DEV) || new URLSearchParams(globalThis.location?.search ?? "").has("debug"),
} as const;

export const CAMERA = {
  fov: 40,
  near: 0.08,
  far: 80,
  target: [0, 0.86, 0] as const,
  startArm: [4.3, 4, -5.8] as const,
  minDistance: 7.2,
  fitDistance: 6.75,
} as const;

export const TIMING = {
  intro: 470,
  turn: 1140,
  shine: 640,
  tuneStage: 720,
  tuneDrop: 690,
  finale: 3860,
} as const;

export const QUALITY = {
  desktop: {
    pixelRatios: [1.65, 1.35, 1.15, 1] as const,
    maxDpr: 1.65,
  },
  touch: {
    pixelRatios: [1.2, 1, 0.85, 0.7] as const,
    maxDpr: 1.2,
  },
  // Faster mobile adaptation: settle within ~0.4 s warmup + 0.7 s windows.
  warmupMs: 400,
  windowMs: 700,
  poorFrameMs: 20,
  stepUpWindows: 8,
} as const;

export const BUDGETS = {
  metaSingleHtml: 1.8 * 1024 * 1024,
  networkSingleHtml: 5 * 1024 * 1024,
  zip: 5 * 1024 * 1024,
  maxFiles: 512,
} as const;
