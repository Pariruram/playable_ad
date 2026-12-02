import {
  Color,
  CustomBlending,
  DataTexture,
  DoubleSide,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Material,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  MinEquation,
  NearestFilter,
  NoBlending,
  NoColorSpace,
  OneFactor,
  OrthographicCamera,
  PlaneGeometry,
  RedFormat,
  RepeatWrapping,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  SkinnedMesh,
  SRGBColorSpace,
  UnsignedByteType,
  Vector2,
  Vector3,
  WebGLRenderTarget,
} from "three";
import type {
  MagnificationTextureFilter,
  MinificationTextureFilter,
  PixelFormat,
  Texture,
  TextureFilter,
} from "three";
import type { WebGLRenderer } from "three";
import { buildAtlas } from "./atlas";
import type { Atlas } from "./atlas";
import screenVert from "./shaders/screen.vert.glsl?raw";
import packSource from "./shaders/pack.glsl?raw";
import brushVert from "./shaders/brush.vert.glsl?raw";
import brushFrag from "./shaders/brush.frag.glsl?raw";
import reduceFrag from "./shaders/reduce.frag.glsl?raw";
import probeFrag from "./shaders/probe.frag.glsl?raw";
import dirtVertexPrefix from "./shaders/dirt/vertex_prefix.glsl?raw";
import dirtBeginVertex from "./shaders/dirt/begin_vertex.glsl?raw";
import dirtFragmentPrefix from "./shaders/dirt/fragment_prefix.glsl?raw";
import dirtColorFragment from "./shaders/dirt/color_fragment.glsl?raw";
import dirtRoughnessFragment from "./shaders/dirt/roughness_fragment.glsl?raw";
import dirtMetalnessFragment from "./shaders/dirt/metalness_fragment.glsl?raw";
import dirtClearcoatFragment from "./shaders/dirt/clearcoat_fragment.glsl?raw";

const BATCH = 16;
const SMALL = 64;

function target(
  size: number,
  format: PixelFormat,
  filter: TextureFilter = NearestFilter,
): WebGLRenderTarget {
  return new WebGLRenderTarget(size, size, {
    format,
    type: UnsignedByteType,
    minFilter: filter as MinificationTextureFilter,
    magFilter: filter as MagnificationTextureFilter,
    generateMipmaps: false,
    depthBuffer: false,
    stencilBuffer: false,
    colorSpace: NoColorSpace,
  });
}

export interface DirtTextures {
  dirtMap: DataTexture;
  grungeMap: DataTexture;
  dispose(): void;
}

export function makeDirtTextures(): DirtTextures {
  const size = 128;
  const rgb = new Uint8Array(size * size * 4);
  const mask = new Uint8Array(size * size);
  const hash = (x: number, y: number, seed: number): number => {
    let value = Math.imul(x + 61, 197159) ^ Math.imul(y + 31, 165761) ^ Math.imul(seed + 11, 11777);
    value = Math.imul(value ^ (value >>> 15), 0x2c1b3c6d);
    value = Math.imul(value ^ (value >>> 12), 0x297a2d39);
    return ((value ^ (value >>> 15)) >>> 0) / 4294967295;
  };
  const noise = (x: number, y: number, cells: number, seed: number): number => {
    const nx = (x * cells) / size;
    const ny = (y * cells) / size;
    const ix = Math.floor(nx);
    const iy = Math.floor(ny);
    const u = nx % 1;
    const v = ny % 1;
    const a = u * u * (3 - 2 * u);
    const b = v * v * (3 - 2 * v);
    const get = (i: number, j: number) => hash(i % cells, j % cells, seed);
    return MathUtils.lerp(
      MathUtils.lerp(get(ix, iy), get(ix + 1, iy), a),
      MathUtils.lerp(get(ix, iy + 1), get(ix + 1, iy + 1), a),
      b,
    );
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = y * size + x;
      const v =
        0.47 * noise(x, y, 4, 0) +
        0.24 * noise(x, y, 12, 1) +
        0.18 * noise(x, y, 28, 2) +
        0.11 * hash(x, y, 3);
      const u = 0.66 * noise(x, y, 8, 8) + 0.25 * noise(x, y, 24, 6) + 0.09 * hash(x, y, 4);
      rgb.set(
        [Math.round(48 + 143 * v), Math.round(27 + 94 * v), Math.round(17 + 54 * v), 255],
        index * 4,
      );
      mask[index] = Math.round(18 + u * 229);
    }
  }

  const dirtMap = new DataTexture(rgb, size, size, RGBAFormat);
  const grungeMap = new DataTexture(mask, size, size, RedFormat);
  dirtMap.colorSpace = SRGBColorSpace;
  for (const texture of [dirtMap, grungeMap]) {
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.magFilter = LinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
  }
  return {
    dirtMap,
    grungeMap,
    dispose() {
      dirtMap.dispose();
      grungeMap.dispose();
    },
  };
}

export interface SurfaceDirtOptions {
  renderer: WebGLRenderer;
  mesh: Mesh;
  uvChannel?: "uv" | "uv1";
  coverage: Texture;
  dirtMap: DataTexture;
  grungeMap: DataTexture;
  onProgress?: (value: number) => void;
  onComplete?: () => void;
  size?: number;
  atlasPad?: number;
  allowSubtexel?: boolean;
}

export interface SurfaceDirt {
  readonly texture: Texture;
  readonly target: WebGLRenderTarget;
  readonly atlas: Atlas;
  readonly complete: boolean;
  dab(points: Vector3[], radius?: number, hardness?: number): void;
  measure(): number;
  /** Compile brush/reduce/probe shaders before the first wash frame. */
  warmup(renderer: WebGLRenderer): Promise<void>;
  sampleUV(uv: number[]): number;
  reset(): void;
  finish(): void;
  dispose(): void;
}

/** Static, non-instanced THREE.Mesh with a unique, padded UV layout. Brush coordinates are mesh-local. */
export function createSurfaceDirt({
  renderer,
  mesh,
  uvChannel = "uv",
  coverage,
  dirtMap,
  grungeMap,
  onProgress = () => {},
  onComplete = () => {},
  size = 512,
  atlasPad = 2,
  allowSubtexel = false,
}: SurfaceDirtOptions): SurfaceDirt {
  if (
    mesh instanceof SkinnedMesh ||
    mesh instanceof InstancedMesh ||
    mesh.morphTargetInfluences?.length
  ) {
    throw new Error("Surface dirt requires a static WebGL mesh.");
  }
  if (
    !["uv", "uv1"].includes(uvChannel) ||
    !Number.isInteger(size) ||
    size < SMALL ||
    size % SMALL !== 0
  ) {
    throw new Error("Expected uv/uv1 and a positive atlas size divisible by 64.");
  }
  const source = mesh.material;
  if (
    Array.isArray(source) ||
    !(source instanceof MeshStandardMaterial) ||
    !mesh.geometry.getAttribute("normal")
  ) {
    throw new Error("Expected a single PBR material and mesh normals.");
  }
  if (source.onBeforeCompile !== Material.prototype.onBeforeCompile) {
    throw new Error("Pass an unpatched PBR material.");
  }

  const atlas = buildAtlas(mesh.geometry, uvChannel, size, coverage, atlasPad, allowSubtexel);
  const targetMask = target(size, RedFormat, LinearFilter);
  const small = target(SMALL, RGBAFormat);
  const pixel = target(1, RGBAFormat);
  const uvName = "dirtAtlasUV";
  const previousAttribute = mesh.geometry.getAttribute(uvName);
  const sourceUV = mesh.geometry.getAttribute(uvChannel);
  if (!sourceUV) {
    throw new Error(`Missing ${uvChannel} attribute.`);
  }
  mesh.geometry.setAttribute(uvName, sourceUV);

  const points = Array.from({ length: BATCH }, () => new Vector3());
  const brush = new ShaderMaterial({
    uniforms: {
      uHitPoint: { value: points },
      uBrushCount: { value: 0 },
      uBrushRadius: { value: 0.42 },
      uBrushHardness: { value: 0.63 },
    },
    defines: { BATCH: 16 },
    vertexShader: brushVert,
    fragmentShader: brushFrag,
    side: DoubleSide,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    forceSinglePass: true,
    blending: CustomBlending,
    blendEquation: MinEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
    toneMapped: false,
  });

  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 2);
  const unwrapScene = new Scene();
  const unwrapMesh = new Mesh(atlas.unwrap, brush);
  unwrapMesh.frustumCulled = false;
  unwrapScene.add(unwrapMesh);

  const sampleMaterial = new MeshBasicMaterial();
  const sampleMesh = new Mesh<PlaneGeometry, Material>(new PlaneGeometry(2, 2), sampleMaterial);
  sampleMesh.frustumCulled = false;
  sampleMaterial.dispose();
  const sampleScene = new Scene();
  sampleScene.add(sampleMesh);

  const reduce = new ShaderMaterial({
    uniforms: { mask: { value: targetMask.texture }, coverage: { value: atlas.coverage } },
    defines: { FACTOR: size / SMALL, SIZE: size },
    vertexShader: screenVert,
    fragmentShader: packSource + reduceFrag,
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const probe = new ShaderMaterial({
    uniforms: { mask: { value: targetMask.texture }, point: { value: new Vector2() } },
    vertexShader: screenVert,
    fragmentShader: probeFrag,
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  const params = {
    uDirtMap: { value: dirtMap },
    uGrungeMap: { value: grungeMap },
    uMaskMap: { value: targetMask.texture },
    uDirtRoughness: { value: 0.94 },
  };
  const material = source.clone();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, params);
    shader.vertexShader =
      dirtVertexPrefix + shader.vertexShader.replace("#include <begin_vertex>", dirtBeginVertex);
    shader.fragmentShader =
      dirtFragmentPrefix +
      shader.fragmentShader
        .replace("#include <color_fragment>", dirtColorFragment)
        .replace("#include <roughnessmap_fragment>", dirtRoughnessFragment)
        .replace("#include <metalnessmap_fragment>", dirtMetalnessFragment)
        .replace("#include <lights_physical_fragment>", dirtClearcoatFragment);
  };
  material.customProgramCacheKey = () => "surface-dirt-webgl-v1";
  mesh.material = material;

  const bytes = new Uint8Array(SMALL * SMALL * 4);
  const one = new Uint8Array(4);
  const saved = new Color();
  let finished = false;
  let value = 0;
  let changed = false;

  function pass<T>(destination: WebGLRenderTarget, run: () => T): T {
    const previousTarget = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace();
    const mip = renderer.getActiveMipmapLevel();
    const clear = renderer.autoClear;
    renderer.setRenderTarget(destination);
    renderer.autoClear = false;
    try {
      return run();
    } finally {
      renderer.setRenderTarget(previousTarget, face, mip);
      renderer.autoClear = clear;
    }
  }

  function fill(white: boolean): void {
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(saved);
    pass(targetMask, () => {
      try {
        renderer.setClearColor(white ? 0xffffff : 0x000000, 1);
        renderer.clear(true, false, false);
      } finally {
        renderer.setClearColor(saved, alpha);
      }
    });
  }

  function finish(): void {
    if (finished) {
      return;
    }
    finished = true;
    changed = false;
    fill(false);
    value = 1;
    onProgress(value);
    onComplete();
  }

  function measure(): number {
    if (!changed || finished) {
      return value;
    }
    changed = false;
    sampleMesh.material = reduce;
    pass(small, () => renderer.render(sampleScene, camera));
    renderer.readRenderTargetPixels(small, 0, 0, SMALL, SMALL, bytes);
    let total = 0;
    let dirty = 0;
    for (let index = 0; index < bytes.length; index += 4) {
      total += bytes[index] * 256 + bytes[index + 1];
      dirty += bytes[index + 2] * 256 + bytes[index + 3];
    }
    value = total ? MathUtils.clamp(1 - dirty / total, 0, 1) : 0;
    if (value >= 0.96) {
      finish();
    } else {
      onProgress(value);
    }
    return value;
  }

  function dab(list: Vector3[], radius = 0.42, hardness = 0.63): void {
    if (finished || !list.length) {
      return;
    }
    if (!(radius > 0)) {
      throw new Error("Brush radius must be positive.");
    }
    brush.uniforms.uBrushRadius.value = radius;
    brush.uniforms.uBrushHardness.value = MathUtils.clamp(hardness, 0, 0.995);
    pass(targetMask, () => {
      for (let index = 0; index < list.length; index += BATCH) {
        const count = Math.min(BATCH, list.length - index);
        brush.uniforms.uBrushCount.value = count;
        for (let k = 0; k < count; k++) {
          points[k].copy(list[index + k]);
        }
        renderer.render(unwrapScene, camera);
      }
    });
    changed = true;
  }

  function warmup(renderer: WebGLRenderer): Promise<void> {
    return (async () => {
      await renderer.compileAsync(unwrapScene, camera);
      sampleMesh.material = reduce;
      await renderer.compileAsync(sampleScene, camera);
      sampleMesh.material = probe;
      await renderer.compileAsync(sampleScene, camera);
      // Allocate the offscreen targets during loading, not on the first brush/readback.
      pass(targetMask, () => renderer.render(unwrapScene, camera));
      sampleMesh.material = reduce;
      pass(small, () => renderer.render(sampleScene, camera));
      sampleMesh.material = probe;
      pass(pixel, () => renderer.render(sampleScene, camera));
    })();
  }

  function sampleUV(uv: number[]): number {
    sampleMesh.material = probe;
    probe.uniforms.point.value.fromArray(uv);
    pass(pixel, () => renderer.render(sampleScene, camera));
    renderer.readRenderTargetPixels(pixel, 0, 0, 1, 1, one);
    return one[0] / 255;
  }

  function reset(): void {
    finished = false;
    changed = false;
    value = 0;
    fill(true);
    onProgress(0);
  }

  function dispose(): void {
    mesh.material = source;
    if (previousAttribute) {
      mesh.geometry.setAttribute(uvName, previousAttribute);
    } else {
      mesh.geometry.deleteAttribute(uvName);
    }
    const resources: Array<{ dispose(): void }> = [
      targetMask,
      small,
      pixel,
      atlas.unwrap,
      atlas.coverage,
      brush,
      sampleMesh.geometry,
      reduce,
      probe,
      material,
    ];
    for (const resource of resources) {
      resource.dispose();
    }
  }

  reset();
  return {
    texture: targetMask.texture,
    target: targetMask,
    atlas,
    get complete() {
      return finished;
    },
    dab,
    measure,
    warmup,
    sampleUV,
    reset,
    finish,
    dispose,
  };
}
