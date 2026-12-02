import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Mesh,
  DoubleSide,
  NormalBlending,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
} from "three";
import type { WebGLRenderer } from "three";
import jetVert from "./shaders/jet.vert.glsl?raw";
import jetFrag from "./shaders/jet.frag.glsl?raw";

export interface JetFrame {
  width: number;
  height: number;
  tipX: number;
  tipY: number;
  x: number;
  y: number;
  now: number;
}

export interface WashJet {
  /** Draw one screen-space jet frame over the current framebuffer. */
  draw(renderer: WebGLRenderer, frame: JetFrame | null): void;
  dispose(): void;
}

const SEGMENTS = 20;

interface Ribbon {
  mesh: Mesh;
  positions: Float32Array;
  material: ShaderMaterial;
}

function ribbon(colorA: string, colorB: string, alpha: number, dash: number): Ribbon {
  const vertices = (SEGMENTS + 1) * 2;
  const positions = new Float32Array(vertices * 3);
  const uvs = new Float32Array(vertices * 2);
  const indices: number[] = [];
  for (let index = 0; index <= SEGMENTS; index++) {
    const t = index / SEGMENTS;
    uvs[index * 4] = t;
    uvs[index * 4 + 1] = 0;
    uvs[index * 4 + 2] = t;
    uvs[index * 4 + 3] = 1;
    if (index < SEGMENTS) {
      const base = index * 2;
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  const geometry = new BufferGeometry();
  const positionAttribute = new BufferAttribute(positions, 3);
  positionAttribute.setUsage(DynamicDrawUsage);
  geometry.setAttribute("position", positionAttribute);
  geometry.setAttribute("uv", new BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  const material = new ShaderMaterial({
    uniforms: {
      uColorA: { value: new Color(colorA) },
      uColorB: { value: new Color(colorB) },
      uAlpha: { value: alpha },
      uTime: { value: 0 },
      uDash: { value: dash },
    },
    vertexShader: jetVert,
    fragmentShader: jetFrag,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: DoubleSide,
    toneMapped: false,
    blending: NormalBlending,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return { mesh, positions, material };
}

function updateRibbon(
  ribbon: Ribbon,
  frame: JetFrame,
  tipX: number,
  tipY: number,
  controlX: number,
  controlY: number,
  widthAt: (t: number) => number,
): void {
  const { positions } = ribbon;
  for (let index = 0; index <= SEGMENTS; index++) {
    const t = index / SEGMENTS;
    const omt = 1 - t;
    const x = omt * omt * tipX + 2 * omt * t * controlX + t * t * frame.x;
    const y = omt * omt * tipY + 2 * omt * t * controlY + t * t * frame.y;
    const dx = 2 * omt * (controlX - tipX) + 2 * t * (frame.x - controlX);
    const dy = 2 * omt * (controlY - tipY) + 2 * t * (frame.y - controlY);
    const length = Math.hypot(dx, dy) || 1;
    const nx = -dy / length;
    const ny = dx / length;
    const half = widthAt(t) * 0.5;
    for (let side = 0; side < 2; side++) {
      const sign = side === 0 ? 1 : -1;
      const px = x + nx * half * sign;
      const py = y + ny * half * sign;
      const offset = (index * 2 + side) * 3;
      positions[offset] = (px / frame.width) * 2 - 1;
      positions[offset + 1] = 1 - (py / frame.height) * 2;
      positions[offset + 2] = 0;
    }
  }
  ribbon.mesh.geometry.getAttribute("position").needsUpdate = true;
}

/** Screen-space WebGL jet/spray/flow ribbons; replaces the per-frame SVG path writes. */
export function createWashJet(): WashJet {
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const spray = ribbon("#efffff", "#7adbff", 0.44, 0);
  const core = ribbon("#f2ffff", "#c8f7ff", 0.92, 0);
  const flow = ribbon("#e7ffff", "#9defff", 0.8, 1);
  scene.add(spray.mesh, core.mesh, flow.mesh);

  function draw(renderer: WebGLRenderer, frame: JetFrame | null): void {
    if (!frame) {
      return;
    }
    const dx = frame.x - frame.tipX;
    const dy = frame.y - frame.tipY;
    const length = Math.hypot(dx, dy);
    if (length <= 7) {
      return;
    }
    const bend = Math.sin(frame.now * 0.023) * 2.1;
    const nx = -dy / length;
    const ny = dx / length;
    const controlX = frame.tipX + dx * 0.5 + nx * bend;
    const controlY = frame.tipY + dy * 0.5 + ny * bend;
    const spread = Math.min(17, 3.5 + length * 0.047);

    updateRibbon(
      spray,
      frame,
      frame.tipX,
      frame.tipY,
      controlX,
      controlY,
      (t) => 2 + (spread * 1.7 - 2) * t,
    );
    updateRibbon(core, frame, frame.tipX, frame.tipY, controlX, controlY, () => 3.5);
    updateRibbon(flow, frame, frame.tipX, frame.tipY, controlX, controlY, () => 2.4);
    flow.material.uniforms.uTime.value = frame.now * 0.001;

    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    try {
      renderer.render(scene, camera);
    } finally {
      renderer.autoClear = autoClear;
    }
  }

  return {
    draw,
    dispose() {
      for (const item of [spray, core, flow]) {
        item.mesh.geometry.dispose();
        item.material.dispose();
      }
    },
  };
}
