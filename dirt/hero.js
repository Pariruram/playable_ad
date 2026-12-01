import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {box,group,mesh,material} from '../src/car.js';

export async function createHero(scene){
 const embedded=document.getElementById('ad-car-data')?.textContent.trim();
 const buffer=embedded?Uint8Array.from(atob(embedded),c=>c.charCodeAt(0)).buffer:await (await fetch('../public/models/coupe-game.glb')).arrayBuffer();
 const gltf=await new GLTFLoader().parseAsync(buffer,''),root=gltf.scene,body=root.getObjectByName('body');
 if(!body?.geometry.getAttribute('uv1'))throw Error('The coupe is missing its wash atlas.');
 const car=group(scene);car.add(root);const wheels=[];
 for(const key of ['front_l','rear_l','front_r','rear_r']){
  const tire=root.getObjectByName('tire_'+key),rim=root.getObjectByName('rim_'+key),m=tire.userData,center=new T.Vector3().fromArray(m.center);
  const pivot=group(root,...m.center);for(const o of [tire,rim]){o.geometry.translate(-center.x,-center.y,-center.z);pivot.add(o);}
  wheels.push({pivot,rim,center,radius:m.radius,outerX:m.outerX});
 }
 // Subtle impact damage in the dirty state, restored without changing its topology or UVs.
 const vertices=body.geometry.attributes.position,clean=vertices.array.slice(),damaged=new Float32Array(clean);
 for(let i=0;i<vertices.count;i++){const j=i*3,x=clean[j],y=clean[j+1],z=clean[j+2];
  const hood=Math.exp(-(((x-.43)/.28)**2+((y-.91)/.24)**2+((z+1.44)/.37)**2));
  const fender=Math.exp(-(((x-.95)/.29)**2+((y-.77)/.22)**2+((z+1.27)/.29)**2));
  damaged[j]=x-.168*fender;damaged[j+1]=y-.122*hood+.021*fender;damaged[j+2]=z+.052*hood;
 }
 function restore(t){for(let i=0;i<clean.length;i++)vertices.array[i]=T.MathUtils.lerp(damaged[i],clean[i],t);vertices.needsUpdate=true;}
 restore(0);
 const paint=new T.MeshPhysicalMaterial({color:'#ff5c1a',clearcoat:.97,roughness:.27,metalness:.15});
 const night=material('#192839',.37,.54),gun=material('#2d3c4e',.32,.56),orange=material('#ed7b36',.32,.26),silver=material('#b8ddeb',.26,.70),amber=material('#c38d41',.30,.68),cold=material('#65bbd4',.27,.60),hub=material('#101a26',.51,.41);
 let replacements=[];
 function install(stage,v){const part=group(root);
  if(stage===0){const c=[paint,night,gun][v],w=[2.02,2.18,2.09][v],f=[.21,.34,.28][v];
   box(part,c,w,.128,f,0,.143,-2.018,.061);box(part,night,w+.043,.053,f+.075,0,.082,-2.074,.025);
   for(const s of [-1,1])box(part,night,.13,.102,.31,s*.58,.156,-1.98,.028);
   for(const s of [-1,1]){box(part,c,.145,.115,1.33,s*.968,.156,.0,.044);box(part,v===2?cold:night,.16,.066,1.43,s*.992,.096,.0,.031);
    if(v>0){const winglet=box(part,v===2?silver:gun,.36,.105,.21,s*.70,.205,-2.106,.04);winglet.rotation.z=s*.16;}if(v===2){box(part,paint,.10,.15,.12,s*.93,.195,-1.98,.03);}}
  }
  if(stage===1){replacements=wheels.map(({center,radius,outerX,pivot,rim})=>{const q=group(part,outerX,center.y,center.z),s=Math.sign(outerX),rimR=radius*.705,c=[cold,amber,silver][v],n=[9,5,7][v];
   const cyl=(m,r0,r1,d,x)=>{const o=mesh(q,new T.CylinderGeometry(r0,r1,d,24),m,s*x,0,0);o.rotation.z=Math.PI/2;};
   cyl(hub,rimR,rimR,.042,-.009);const ring=mesh(q,new T.TorusGeometry(rimR-.013,.021,8,36),c,s*.023);ring.rotation.y=Math.PI/2;
   for(let i=0;i<n;i++){const a=(i+.24)*Math.PI*2/n,spoke=box(q,c,.043,rimR*.71,v===0?.037:v===1?.066:.057,s*.031,Math.cos(a)*rimR*.53,Math.sin(a)*rimR*.53,.013);spoke.rotation.x=a+(v===0?.28:0);}
   cyl(c,rimR*.244,rimR*.23,.050,.051);cyl(night,rimR*.12,rimR*.12,.017,.081);return {q,pivot,rim};});}
  if(stage===2){const y=[1.12,1.52,1.65][v],z=1.84,w=[1.62,1.93,2.0][v];
   for(const s of [-1,1]){if(v>0){const arm=box(part,night,.105,y-.96,.18,s*.53,(y+.94)/2,z,.034);arm.rotation.x=-.17;}
    const e=box(part,paint,.106,v===0?.121:.19,.31,s*(w*.5-.031),y+.011,z,.034);e.rotation.x=-.16;}
   const top=box(part,v===1?gun:paint,w,.091,v===0?.18:.36,0,y,z,.036);top.rotation.x=-.145;
   if(v===2)box(part,night,w*.93,.067,.25,0,y-.22,z+.038,.028).rotation.x=-.07;}
  return part;
 }
 function onMount(stage){if(stage!==1)return;root.updateMatrixWorld(true);for(const {q,pivot,rim} of replacements){rim.visible=false;pivot.attach(q);}}
 function roll(distance){for(const o of wheels)o.pivot.rotation.x=-distance/o.radius;}
 return {car,body,wheels,install,onMount,roll,restore};
}
