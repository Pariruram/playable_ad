import {
  Mesh,
  NormalBlending,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
} from "three";
import type { WebGLRenderer } from "three";
import "./wash-meter.css";
import meterVert from "../stages/wash/shaders/meter.vert.glsl?raw";
import meterFrag from "../stages/wash/shaders/meter.frag.glsl?raw";

export interface WashMeter {
  /** Set the target value and optionally tween to it. */
  set(value: number, motion?: boolean): void;
  /** Advance the tween; the ring is rendered separately by `render`. */
  update(now: number): void;
  /** Draw the WebGL ring over the current framebuffer. */
  render(renderer: WebGLRenderer): void;
  dispose(): void;
}

const TWEEN_MS = 420;
const TEXT_MS = 100;

export function createWashMeter(root: HTMLElement): WashMeter {
  root.innerHTML =
    '<output aria-hidden="true"><span id="percent">0</span><small>%</small></output>';
  const percent = root.querySelector<HTMLElement>("#percent");
  if (!percent) {
    throw new Error("Wash meter markup is incomplete.");
  }

  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const material = new ShaderMaterial({
    uniforms: {
      uSize: { value: [1, 1] },
      uCenter: { value: [0, 0] },
      uRadius: { value: 1 },
      uProgress: { value: 0 },
      uVisible: { value: 0 },
    },
    vertexShader: meterVert,
    fragmentShader: meterFrag,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: NormalBlending,
    toneMapped: false,
  });
  const mesh = new Mesh(new PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  scene.add(mesh);

  let value = 0;
  let shown = 0;
  let tween: { from: number; to: number; start: number } | null = null;
  let rect: { x: number; y: number; radius: number } | null = null;
  let rectDirty = true;
  let wasHidden = true;
  let lastTextAt = 0;
  let disposed = false;

  const markDirty = () => {
    rectDirty = true;
  };
  globalThis.addEventListener("resize", markDirty);

  function writeText(): void {
    const text = String(Math.round(shown));
    if (percent!.textContent !== text) {
      percent!.textContent = text;
    }
  }

  function measure(): void {
    const bounds = root.getBoundingClientRect();
    rect = {
      x: bounds.left + bounds.width / 2,
      y: bounds.top + bounds.height / 2,
      radius: bounds.width / 2,
    };
    rectDirty = false;
  }

  return {
    set(next, motion = true) {
      if (next === value) {
        return;
      }
      value = next;
      root.setAttribute("aria-valuenow", String(next));
      root.dataset.full = String(next === 100);
      root.dataset.three = String(next >= 100);
      tween = null;
      if (!motion) {
        shown = next;
        writeText();
        return;
      }
      tween = { from: shown, to: next, start: performance.now() };
    },

    update(now) {
      void now;
      if (!tween) {
        return;
      }
      const current = performance.now();
      const t = Math.min(1, Math.max(0, (current - tween.start) / TWEEN_MS));
      shown = tween.from + (tween.to - tween.from) * (1 - (1 - t) ** 3);
      if (t >= 1) {
        shown = tween.to;
        tween = null;
      }
    },

    render(renderer) {
      if (disposed || root.hidden) {
        wasHidden = true;
        return;
      }
      if (wasHidden) {
        wasHidden = false;
        rectDirty = true;
      }
      if (rectDirty) {
        measure();
      }
      if (!rect) {
        return;
      }
      material.uniforms.uSize.value = [globalThis.innerWidth, globalThis.innerHeight];
      material.uniforms.uCenter.value = [rect.x, rect.y];
      material.uniforms.uRadius.value = rect.radius;
      material.uniforms.uProgress.value = shown;
      material.uniforms.uVisible.value = 1;

      const now = performance.now();
      if (now - lastTextAt >= TEXT_MS || !tween) {
        lastTextAt = now;
        writeText();
      }

      const autoClear = renderer.autoClear;
      renderer.autoClear = false;
      try {
        renderer.render(scene, camera);
      } finally {
        renderer.autoClear = autoClear;
      }
    },

    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      globalThis.removeEventListener("resize", markDirty);
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
