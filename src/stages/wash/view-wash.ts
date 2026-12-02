import {
  Color,
  CustomBlending,
  DepthTexture,
  DoubleSide,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MinEquation,
  NearestFilter,
  OneFactor,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  UnsignedIntType,
  Vector2,
  WebGLRenderTarget,
} from "three";
import type { Object3D, PerspectiveCamera, WebGLRenderer } from "three";
import type { SurfaceDirt } from "./surface-dirt";
import encodeVert from "./shaders/encode.vert.glsl?raw";
import encodeFrag from "./shaders/encode.frag.glsl?raw";
import autoVert from "./shaders/auto.vert.glsl?raw";
import autoFrag from "./shaders/auto.frag.glsl?raw";

// Score projected *visible* body pixels. Fixed camera during each stage makes coverage stable.
// The same depth pass is used to clear only visible atlas pixels at the first checkpoint.
export function createViewWash(
  renderer: WebGLRenderer,
  body: Mesh,
  car: Object3D,
  dirt: SurfaceDirt,
  options: { size?: number } = {},
): {
  measure(camera: PerspectiveCamera): number;
  measureAsync(camera: PerspectiveCamera): Promise<number>;
  warmup(camera: PerspectiveCamera): Promise<void>;
  sweep(camera: PerspectiveCamera): void;
} {
  const n = options.size ?? 144;
  const view = new WebGLRenderTarget(n, n, {
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    generateMipmaps: false,
    depthBuffer: true,
  });
  const depth = new DepthTexture(n, n, UnsignedIntType);
  depth.minFilter = depth.magFilter = NearestFilter;
  view.depthTexture = depth;

  const scene = new Scene();
  const clear = new Color();
  const rgba = new Uint8Array(n * n * 4);

  const encode = new ShaderMaterial({
    uniforms: { mask: { value: dirt.texture } },
    side: DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
    vertexShader: encodeVert,
    fragmentShader: encodeFrag,
  });

  const block = new MeshBasicMaterial({ color: 0x000000, toneMapped: false });
  const blockDouble = block.clone();
  blockDouble.side = DoubleSide;

  car.updateWorldMatrix(true, true);
  car.traverse((object) => {
    if (!(object instanceof Mesh) || !object.visible) {
      return;
    }
    if (Array.isArray(object.material)) {
      return;
    }
    const material =
      object === body ? encode : object.material.side === DoubleSide ? blockDouble : block;
    const proxy = new Mesh(object.geometry, material);
    proxy.matrixAutoUpdate = false;
    proxy.matrix.copy(object.matrixWorld);
    scene.add(proxy);
  });

  const viewPass = new Scene();
  const uvCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 2);
  const auto = new ShaderMaterial({
    uniforms: {
      clipFromLocal: { value: new Matrix4() },
      nearFar: { value: new Vector2() },
      viewMask: { value: view.texture },
      viewDepth: { value: view.depthTexture },
    },
    defines: { N: n },
    vertexShader: autoVert,
    fragmentShader: autoFrag,
    side: DoubleSide,
    forceSinglePass: true,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: CustomBlending,
    blendEquation: MinEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
    toneMapped: false,
  });

  const unwrap = new Mesh(dirt.atlas.unwrap, auto);
  unwrap.frustumCulled = false;
  viewPass.add(unwrap);

  function pass<T>(destination: WebGLRenderTarget, run: () => T): T {
    const previous = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace();
    const mip = renderer.getActiveMipmapLevel();
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(destination);
    try {
      return run();
    } finally {
      renderer.setRenderTarget(previous, face, mip);
      renderer.autoClear = autoClear;
    }
  }

  function capture(camera: PerspectiveCamera): void {
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    pass(view, () => {
      try {
        renderer.setClearColor(0, 1);
        renderer.clear(true, true, false);
        renderer.render(scene, camera);
      } finally {
        renderer.setClearColor(clear, alpha);
      }
    });
  }

  function measure(camera: PerspectiveCamera): number {
    capture(camera);
    renderer.readRenderTargetPixels(view, 0, 0, n, n, rgba);
    return score(rgba);
  }

  async function measureAsync(camera: PerspectiveCamera): Promise<number> {
    capture(camera);
    const data = await renderer.readRenderTargetPixelsAsync(view, 0, 0, n, n, rgba);
    return score(data instanceof Uint8Array ? data : rgba);
  }

  function score(pixels: Uint8Array): number {
    let count = 0;
    let dirty = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index + 1] > 127) {
        count++;
        dirty += pixels[index];
      }
    }
    return count ? 1 - dirty / (255 * count) : 0;
  }

  async function warmup(camera: PerspectiveCamera): Promise<void> {
    await renderer.compileAsync(scene, camera);
    await renderer.compileAsync(viewPass, uvCamera);
    // Allocate targets and warm the async readback path during loading.
    await measureAsync(camera);
  }

  function sweep(camera: PerspectiveCamera): void {
    capture(camera);
    auto.uniforms.clipFromLocal.value
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      .multiply(body.matrixWorld);
    auto.uniforms.nearFar.value.set(camera.near, camera.far);
    pass(dirt.target, () => renderer.render(viewPass, uvCamera));
  }

  return { measure, measureAsync, warmup, sweep };
}
