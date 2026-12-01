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

// Score projected *visible* body pixels. Fixed camera during each stage makes coverage stable.
// The same depth pass is used to clear only visible atlas pixels at the first checkpoint.
export function createViewWash(
  renderer: WebGLRenderer,
  body: Mesh,
  car: Object3D,
  dirt: SurfaceDirt,
): { measure(camera: PerspectiveCamera): number; sweep(camera: PerspectiveCamera): void } {
  const n = 144;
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
    vertexShader: `attribute vec2 dirtAtlasUV;varying vec2 atlasUV; void main(){atlasUV=dirtAtlasUV;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform sampler2D mask;varying vec2 atlasUV;void main(){gl_FragColor=vec4(texture2D(mask,atlasUV).r,1.,0.,1.);}`,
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
    vertexShader: `uniform mat4 clipFromLocal;varying vec4 inView;void main(){inView=clipFromLocal*vec4(position,1.);gl_Position=vec4(uv*2.-1.,0.,1.);}`,
    fragmentShader: `uniform sampler2D viewMask,viewDepth;uniform vec2 nearFar;varying vec4 inView;
     float viewDistance(float d){return nearFar.x*nearFar.y/(nearFar.y-(nearFar.y-nearFar.x)*d);}
     void main(){vec3 p=(inView.xyz/inView.w)*.5+.5;if(inView.w<=0.||any(lessThan(p.xy,vec2(0.)))||any(greaterThan(p.xy,vec2(1.)))) discard;
      bool visible=false;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 q=clamp(p.xy+vec2(float(i),float(j))/${n}.,vec2(0.),vec2(1.));
        float depth=viewDistance(texture2D(viewDepth,q).x); if(texture2D(viewMask,q).g>.5&&abs(depth-inView.w)<.115)visible=true;}
      if(!visible)discard;gl_FragColor=vec4(0.,0.,0.,1.);}`,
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
    let count = 0;
    let dirty = 0;
    for (let index = 0; index < rgba.length; index += 4) {
      if (rgba[index + 1] > 127) {
        count++;
        dirty += rgba[index];
      }
    }
    return count ? 1 - dirty / (255 * count) : 0;
  }

  function sweep(camera: PerspectiveCamera): void {
    capture(camera);
    auto.uniforms.clipFromLocal.value
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      .multiply(body.matrixWorld);
    auto.uniforms.nearFar.value.set(camera.near, camera.far);
    pass(dirt.target, () => renderer.render(viewPass, uvCamera));
  }

  return { measure, sweep };
}
