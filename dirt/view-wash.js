import * as T from 'three';

// Score projected *visible* body pixels. Fixed camera during each stage makes coverage stable.
// The same depth pass is used to clear only visible atlas pixels at the first checkpoint.
export function createViewWash(renderer,body,car,dirt){
 const n=144, view=new T.WebGLRenderTarget(n,n,{minFilter:T.NearestFilter,magFilter:T.NearestFilter,generateMipmaps:false,depthBuffer:true});
 view.depthTexture=new T.DepthTexture(n,n,T.UnsignedIntType);view.depthTexture.minFilter=view.depthTexture.magFilter=T.NearestFilter;
 const scene=new T.Scene(),clear=new T.Color(),rgba=new Uint8Array(n*n*4);
 const encode=new T.ShaderMaterial({uniforms:{mask:{value:dirt.texture}},side:T.DoubleSide,forceSinglePass:true,toneMapped:false,
  vertexShader:`attribute vec2 dirtAtlasUV;varying vec2 atlasUV; void main(){atlasUV=dirtAtlasUV;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform sampler2D mask;varying vec2 atlasUV;void main(){gl_FragColor=vec4(texture2D(mask,atlasUV).r,1.,0.,1.);}`});
 const block=new T.MeshBasicMaterial({color:0x000000,toneMapped:false}), blockDouble=block.clone();blockDouble.side=T.DoubleSide;
 car.updateWorldMatrix(true,true);
 car.traverse(o=>{if(!o.isMesh||!o.visible)return;const proxy=new T.Mesh(o.geometry,o===body?encode:o.material.side===T.DoubleSide?blockDouble:block);
  proxy.matrixAutoUpdate=false;proxy.matrix.copy(o.matrixWorld);scene.add(proxy);});
 const viewPass=new T.Scene(),uvCamera=new T.OrthographicCamera(-1,1,1,-1,0,2);
 const auto=new T.ShaderMaterial({uniforms:{clipFromLocal:{value:new T.Matrix4()},nearFar:{value:new T.Vector2()},viewMask:{value:view.texture},viewDepth:{value:view.depthTexture}},
  vertexShader:`uniform mat4 clipFromLocal;varying vec4 inView;void main(){inView=clipFromLocal*vec4(position,1.);gl_Position=vec4(uv*2.-1.,0.,1.);}`,
  fragmentShader:`uniform sampler2D viewMask,viewDepth;uniform vec2 nearFar;varying vec4 inView;
   float viewDistance(float d){return nearFar.x*nearFar.y/(nearFar.y-(nearFar.y-nearFar.x)*d);}
   void main(){vec3 p=(inView.xyz/inView.w)*.5+.5;if(inView.w<=0.||any(lessThan(p.xy,vec2(0.)))||any(greaterThan(p.xy,vec2(1.)))) discard;
    bool visible=false;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 q=clamp(p.xy+vec2(float(i),float(j))/${n}.,vec2(0.),vec2(1.));
      float depth=viewDistance(texture2D(viewDepth,q).x); if(texture2D(viewMask,q).g>.5&&abs(depth-inView.w)<.115)visible=true;}
    if(!visible)discard;gl_FragColor=vec4(0.,0.,0.,1.);}`,
  side:T.DoubleSide,forceSinglePass:true,depthTest:false,depthWrite:false,transparent:true,blending:T.CustomBlending,blendEquation:T.MinEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor,toneMapped:false});
 const unwrap=new T.Mesh(dirt.atlas.unwrap,auto);unwrap.frustumCulled=false;viewPass.add(unwrap);
 function pass(rt,fn){const prev=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel(),ac=renderer.autoClear;
  renderer.autoClear=false;renderer.setRenderTarget(rt);try{return fn();}finally{renderer.setRenderTarget(prev,face,mip);renderer.autoClear=ac;}}
 function capture(camera){const a=renderer.getClearAlpha();renderer.getClearColor(clear);pass(view,()=>{try{renderer.setClearColor(0,1);renderer.clear(true,true,false);renderer.render(scene,camera);}finally{renderer.setClearColor(clear,a);}});}
 function measure(camera){capture(camera);renderer.readRenderTargetPixels(view,0,0,n,n,rgba);let count=0,dirty=0;
  for(let i=0;i<rgba.length;i+=4)if(rgba[i+1]>127){count++;dirty+=rgba[i];}
  return count?1-dirty/(255*count):0;}
 function sweep(camera){capture(camera);auto.uniforms.clipFromLocal.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(body.matrixWorld);
  auto.uniforms.nearFar.value.set(camera.near,camera.far);pass(dirt.target,()=>renderer.render(viewPass,uvCamera));}
 return {measure,sweep};
}
