import * as T from 'three';
import {buildAtlas} from './atlas.js';
const BATCH=16, SMALL=64;
const screenVert='void main(){gl_Position=vec4(position.xy,0.,1.);}';
const rt=(n,format,filter=T.NearestFilter)=>new T.WebGLRenderTarget(n,n,{format,type:T.UnsignedByteType,minFilter:filter,magFilter:filter,generateMipmaps:false,depthBuffer:false,stencilBuffer:false,colorSpace:T.NoColorSpace});
const glslPack=`vec2 pack16(float x){float q=floor(clamp(x,0.,1.)*65535.+.5);return vec2(floor(q/256.),mod(q,256.))/255.;} float unpack16(vec2 x){return dot(x,vec2(65280.,255.))/65535.;}`;

export function makeDirtTextures(){
 const n=128, rgb=new Uint8Array(n*n*4), mask=new Uint8Array(n*n);
 const h=(x,y,s)=>{let q=Math.imul(x+61,197159)^Math.imul(y+31,165761)^Math.imul(s+11,11777);q=Math.imul(q^(q>>>15),0x2c1b3c6d);q=Math.imul(q^(q>>>12),0x297a2d39);return ((q^(q>>>15))>>>0)/4294967295;};
 function noise(x,y,c,s){const X=x*c/n,Y=y*c/n, ix=Math.floor(X),iy=Math.floor(Y),u=X%1,v=Y%1, a=u*u*(3-2*u),b=v*v*(3-2*v);const get=(i,j)=>h(i%c,j%c,s);return T.MathUtils.lerp(T.MathUtils.lerp(get(ix,iy),get(ix+1,iy),a),T.MathUtils.lerp(get(ix,iy+1),get(ix+1,iy+1),a),b);}
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=y*n+x,v=.47*noise(x,y,4,0)+.24*noise(x,y,12,1)+.18*noise(x,y,28,2)+.11*h(x,y,3),u=.66*noise(x,y,8,8)+.25*noise(x,y,24,6)+.09*h(x,y,4);
  rgb.set([Math.round(48+143*v),Math.round(27+94*v),Math.round(17+54*v),255],i*4);mask[i]=Math.round(18+u*229);
 }
 const d=new T.DataTexture(rgb,n,n,T.RGBAFormat),g=new T.DataTexture(mask,n,n,T.RedFormat);d.colorSpace=T.SRGBColorSpace;
 for(const a of [d,g]){a.wrapS=a.wrapT=T.RepeatWrapping;a.minFilter=T.LinearMipmapLinearFilter;a.magFilter=T.LinearFilter;a.generateMipmaps=true;a.needsUpdate=true;}
 return {dirtMap:d,grungeMap:g,dispose(){d.dispose();g.dispose();}};
}

/** Static, non-instanced THREE.Mesh with a unique, padded UV layout. Brush coordinates are mesh-local. */
export function createSurfaceDirt({renderer,mesh,uvChannel='uv',dirtMap,grungeMap,onProgress=()=>{},onComplete=()=>{},size=512,atlasPad=2,allowSubtexel=false}){
 if(!renderer.isWebGLRenderer||!mesh?.isMesh||mesh.isSkinnedMesh||mesh.isInstancedMesh||mesh.morphTargetInfluences?.length)throw Error('Surface dirt requires a static WebGL mesh.');
 if(!['uv','uv1'].includes(uvChannel)||!Number.isInteger(size)||size<SMALL||size%SMALL!==0)throw Error('Expected uv/uv1 and a positive atlas size divisible by 64.');
 const source=mesh.material;if(Array.isArray(source)||!source?.isMeshStandardMaterial||!mesh.geometry.getAttribute('normal'))throw Error('Expected a single PBR material and mesh normals.');
 if(source.onBeforeCompile!==T.Material.prototype.onBeforeCompile)throw Error('Pass an unpatched PBR material.');
 const atlas=buildAtlas(mesh.geometry,uvChannel,size,atlasPad,allowSubtexel),target=rt(size,T.RedFormat,T.LinearFilter),small=rt(SMALL,T.RGBAFormat),pixel=rt(1,T.RGBAFormat);
 const uvName='dirtAtlasUV',previousAttribute=mesh.geometry.getAttribute(uvName);mesh.geometry.setAttribute(uvName,mesh.geometry.getAttribute(uvChannel));
 const points=Array.from({length:BATCH},()=>new T.Vector3()), brush=new T.ShaderMaterial({
  uniforms:{uHitPoint:{value:points},uBrushCount:{value:0},uBrushRadius:{value:.42},uBrushHardness:{value:.63}},
  vertexShader:`varying vec3 vLocalPos; void main(){vLocalPos=position;gl_Position=vec4(uv*2.-1.,0.,1.);}`,
  fragmentShader:`uniform vec3 uHitPoint[${BATCH}];uniform int uBrushCount;uniform float uBrushRadius,uBrushHardness;varying vec3 vLocalPos;
  void main(){float d=1.e5;for(int i=0;i<${BATCH};i++){if(i>=uBrushCount)break;d=min(d,distance(vLocalPos,uHitPoint[i]));}if(d>=uBrushRadius)discard;
  float m=smoothstep(uBrushRadius*uBrushHardness,uBrushRadius,d);gl_FragColor=vec4(m,0.,0.,1.);}`,
  side:T.DoubleSide,depthTest:false,depthWrite:false,transparent:true,forceSinglePass:true,blending:T.CustomBlending,blendEquation:T.MinEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor,toneMapped:false
 });
 const camera=new T.OrthographicCamera(-1,1,1,-1,0,2);const unScene=new T.Scene(),uMesh=new T.Mesh(atlas.unwrap,brush);uMesh.frustumCulled=false;unScene.add(uMesh);
 const sampleMesh=new T.Mesh(new T.PlaneGeometry(2,2));sampleMesh.frustumCulled=false;sampleMesh.material.dispose();const sampleScene=new T.Scene();sampleScene.add(sampleMesh);
 const factor=size/SMALL;
 const reduce=new T.ShaderMaterial({ uniforms:{mask:{value:target.texture},coverage:{value:atlas.coverage}},vertexShader:screenVert,
  fragmentShader:`uniform sampler2D mask,coverage;${glslPack}
  void main(){vec2 origin=floor(gl_FragCoord.xy)*${factor}.;float total=0.,dirty=0.;
  for(int j=0;j<${factor};j++)for(int i=0;i<${factor};i++){vec2 uv=(origin+vec2(float(i),float(j))+.5)/${size}.;float w=unpack16(texture2D(coverage,uv).rg);total+=w;dirty+=w*texture2D(mask,uv).r;}
  gl_FragColor=vec4(pack16(total/${factor*factor}.),pack16(dirty/${factor*factor}.));}`,
  blending:T.NoBlending,depthTest:false,depthWrite:false,toneMapped:false});
 const probe=new T.ShaderMaterial({uniforms:{mask:{value:target.texture},point:{value:new T.Vector2()}},vertexShader:screenVert,fragmentShader:'uniform sampler2D mask;uniform vec2 point;void main(){gl_FragColor=vec4(texture2D(mask,point).rrr,1.);}',blending:T.NoBlending,depthTest:false,depthWrite:false,toneMapped:false});
 const params={uDirtMap:{value:dirtMap},uGrungeMap:{value:grungeMap},uMaskMap:{value:target.texture},uDirtRoughness:{value:.94}};
 const material=source.clone();material.onBeforeCompile=(s)=>{
  Object.assign(s.uniforms,params);
  s.vertexShader=`attribute vec2 ${uvName};varying vec3 vDirtLocal,vDirtNormal;varying vec2 vDirtUV;\n`+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\n vDirtLocal=position;vDirtNormal=normal;vDirtUV=${uvName};`);
  s.fragmentShader=`uniform sampler2D uDirtMap,uGrungeMap,uMaskMap;uniform float uDirtRoughness;varying vec3 vDirtLocal,vDirtNormal;varying vec2 vDirtUV;
   vec3 triplanar(sampler2D map,vec3 p,vec3 w){return texture2D(map,p.zy).rgb*w.x+texture2D(map,p.xz).rgb*w.y+texture2D(map,p.xy).rgb*w.z;}
  `+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   vec3 dw=pow(abs(normalize(vDirtNormal)),vec3(5.));dw/=max(dot(dw,vec3(1.)),1.e-6);
   float wet=texture2D(uMaskMap,vDirtUV).r;
   float grain=triplanar(uGrungeMap,vDirtLocal*1.43,dw).r;
   float dirt=smoothstep(.10,.49,wet*mix(.46,1.0,grain));
   vec3 dirtColor=triplanar(uDirtMap,vDirtLocal*.9,dw)*mix(.75,1.35,grain);
   diffuseColor.rgb=mix(diffuseColor.rgb,dirtColor,dirt);`)
  .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,uDirtRoughness,dirt);')
  .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\n metalnessFactor*=1.-dirt;')
  .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\n #ifdef USE_CLEARCOAT\n material.clearcoat*=1.-dirt;\n #endif');
 };material.customProgramCacheKey=()=> 'surface-dirt-webgl-v1';mesh.material=material;
 const bytes=new Uint8Array(SMALL*SMALL*4),one=new Uint8Array(4),saved=new T.Color();let finished=false,value=0,changed=false;
 function pass(destination,fn){const previous=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel(),clear=renderer.autoClear;renderer.setRenderTarget(destination);renderer.autoClear=false;
  try{return fn();}finally{renderer.setRenderTarget(previous,face,mip);renderer.autoClear=clear;}}
 function fill(v){const alpha=renderer.getClearAlpha();renderer.getClearColor(saved);pass(target,()=>{try{renderer.setClearColor(v?0xffffff:0x000000,1);renderer.clear(true,false,false);}finally{renderer.setClearColor(saved,alpha);}});}
 function dab(list,radius=.42,hardness=.63){if(finished||!list.length)return;if(!(radius>0))throw Error('Brush radius must be positive.');
  brush.uniforms.uBrushRadius.value=radius;brush.uniforms.uBrushHardness.value=T.MathUtils.clamp(hardness,0,.995);
  pass(target,()=>{for(let i=0;i<list.length;i+=BATCH){const count=Math.min(BATCH,list.length-i);brush.uniforms.uBrushCount.value=count;
   for(let k=0;k<count;k++)points[k].copy(list[i+k]);renderer.render(unScene,camera);}});changed=true;}
 function measure(){if(!changed||finished)return value;changed=false;sampleMesh.material=reduce;pass(small,()=>renderer.render(sampleScene,camera));renderer.readRenderTargetPixels(small,0,0,SMALL,SMALL,bytes);
  let total=0,dirty=0;for(let i=0;i<bytes.length;i+=4){total+=bytes[i]*256+bytes[i+1];dirty+=bytes[i+2]*256+bytes[i+3];}
  value=total?T.MathUtils.clamp(1-dirty/total,0,1):0;
  if(value>=.96)finish();else onProgress(value);return value;}
 function finish(){if(finished)return;finished=true;changed=false;fill(0);value=1;onProgress(value);onComplete();}
 function sampleUV(uv){sampleMesh.material=probe;probe.uniforms.point.value.fromArray(uv);pass(pixel,()=>renderer.render(sampleScene,camera));renderer.readRenderTargetPixels(pixel,0,0,1,1,one);return one[0]/255;}
 function reset(){finished=false;changed=false;value=0;fill(1);onProgress(0);}
 function dispose(){mesh.material=source;if(previousAttribute)mesh.geometry.setAttribute(uvName,previousAttribute);else mesh.geometry.deleteAttribute(uvName);for(const x of [target,small,pixel,atlas.unwrap,atlas.coverage,brush,sampleMesh.geometry,reduce,probe,material])x.dispose();}
 reset();return {texture:target.texture,target,dab,measure,sampleUV,reset,finish,dispose,atlas,get complete(){return finished;}};
}
