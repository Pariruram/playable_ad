import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

// First-person prop. Unit length in this small scene is an authored screen unit;
// the nozzle is a real anchor on the mesh, so the projected jet stays attached.
export function createWasher(environment){
 const scene=new T.Scene(), camera=new T.OrthographicCamera(0,1,1,0,1,2200);camera.position.z=900;
 scene.environment=environment;scene.environmentIntensity=.66;
 const hemi=new T.HemisphereLight('#f5faff','#4a546e',1.7),white=new T.DirectionalLight('#fff1d2',3.15),blue=new T.DirectionalLight('#78dcff',2.15);
 white.position.set(-110,180,150);blue.position.set(120,70,-100);scene.add(hemi,white,blue);
 const root=new T.Group(),tilt=new T.Group(),gun=new T.Group();scene.add(root);root.add(tilt);tilt.add(gun);gun.rotation.y=-.53;
 const mat=(color,roughness,metalness=0)=>new T.MeshPhysicalMaterial({color,roughness,metalness,clearcoat:.23,clearcoatRoughness:.35});
 const plastic=mat('#142136',.45),edge=mat('#40566c',.34,.16),black=mat('#080e19',.72),yellow=mat('#ffa90f',.31),gold=mat('#ffc53a',.31),steel=mat('#b7d2de',.24,.52),rubber=mat('#24354a',.62),fabric=mat('#344d72',.72),finger=mat('#4d6689',.68),pad=mat('#607d9f',.65);
 function mesh(g,m,x=0,y=0,z=0){const o=new T.Mesh(g,m);o.position.set(x,y,z);gun.add(o);return o;}
 function round(m,w,h,d,x,y,z,rad){return mesh(new RoundedBoxGeometry(w,h,d,3,rad),m,x,y,z);}
 function cyl(m,r1,r2,h,x,y,z){return mesh(new T.CylinderGeometry(r1,r2,h,18,1),m,x,y,z);}
 function shape(points,m,depth,z,bevel=2){const s=new T.Shape();s.moveTo(...points[0]);for(const p of points.slice(1))s.lineTo(...p);s.closePath();const g=new T.ExtrudeGeometry(s,{depth,steps:1,curveSegments:8,bevelEnabled:bevel>0,bevelSegments:3,bevelThickness:bevel,bevelSize:bevel});return mesh(g,m,0,0,z-depth/2);}
 // Steel lance, ribbed coupling, fan tip.
 cyl(steel,3.55,4.15,87,0,91,0);cyl(edge,6.0,6.65,14,0,46,0);cyl(plastic,6.65,8.8,14,0,37,0);
 for(let j=0;j<3;j++)cyl(rubber,7.15,7.15,1.9,0,43+j*3,0);
 cyl(black,5.15,6.55,9,0,137.5,0);round(plastic,12.4,13,9.8,0,144,0,2.1);round(edge,11,2.5,8.6,0,149.5,0,1);
 round(black,5.4,1.6,3.7,0,151.1,0,.55);
 const nozzle=new T.Object3D();nozzle.position.y=152;gun.add(nozzle);
 // Moulded housing, side panels, rubber grip and hollow trigger guard.
 shape([[-20,17],[-15,30],[4,35],[14,31],[19,19],[19,10],[10,5],[-19,7]],plastic,17,0,2.1);
 shape([[-15,18],[-11,28],[4,33],[11,28],[15,19],[16,12],[6,10],[-13,11]],yellow,18.8,0,1.9);
 for(const sign of [-1,1]){round(gold,17,4.7,1.2,-.5,23,sign*11,0.55).rotation.z=.2;
  for(let j=0;j<3;j++)round(plastic,1.8,6,1.55,-9+j*3.5,15,sign*11.6,.65).rotation.z=-.25;}
 shape([[3,11],[17,10],[20,4],[14,-27],[9,-32],[-3,-28],[-2,-13]],plastic,11,0,2);
 for(let j=0;j<4;j++)round(rubber,10,1.6,12.2,8-j*.2,-9-j*4,0,.7).rotation.z=-.16;
 function tube(points,rad,m){const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));mesh(new T.TubeGeometry(path,14,rad,7,false),m);}
 tube([[-14,10,0],[-19,2,0],[-17,-9,0],[-10,-16,0],[-3,-17,0],[4,-16,0]],2.2,plastic);
 tube([[-6,9,0],[-8,3,0],[-5,-1,0]],2.4,gold);
 cyl(black,4.5,4.3,8,10,-31,0).rotation.z=.27;tube([[9,-33,0],[7,-44,1],[12,-56,1],[20,-68,-1]],2.5,black);
 // Gloved palm, individually rounded fingers and cuff wrapped around the grip.
 const palm=round(fabric,17,25,15,16,-16,3,6.4);palm.rotation.z=.36;
 const wrist=round(rubber,19,19,18,24,-34,3,6);wrist.rotation.z=.48;
 const cuff=round(fabric,21,15,19,28,-43,3,5.3);cuff.rotation.z=.48;
 round(pad,21.5,2.7,20,27,-40,3,1.2).rotation.z=.48;
 for(let i=0;i<4;i++){
  const joint=round(finger,12-i*.65,5.4,7.2,6+i*.62,-6-i*5.5,7.1,2.55);joint.rotation.z=.39;
  round(pad,4.6,1.25,1.0,5+i*.7,-5.4-i*5.5,10.55,.48).rotation.z=.39;
 }
 const thumb=round(finger,13,6.2,6.9,14,-4,8.9,3.0);thumb.rotation.z=.67;
 const beadGeo=new T.SphereGeometry(1,12,8),beadMat=new T.MeshPhysicalMaterial({color:'#81e0ff',roughness:.18,metalness:.20,clearcoat:1,transparent:true,opacity:.88});
 const beads=Array.from({length:5},()=>{const o=new T.Mesh(beadGeo,beadMat);scene.add(o);o.visible=false;return {o,born:-Infinity,x:0,y:0,z:0,size:0};});
 const p=new T.Vector3();let ww=0,hh=0,nextDrip=0,slot=0,count=0;
 function place(w,h,x,y,angle,scale,pitch){if(w!==ww||h!==hh){ww=w;hh=h;camera.right=w;camera.top=h;camera.updateProjectionMatrix();}
  root.visible=true;root.position.set(x,h-y,0);root.rotation.z=-angle;root.scale.setScalar(scale);
  // Orthographic viewmodel camera is on +Z: the barrel runs away from it, into the car.
  tilt.rotation.x=-pitch;nozzle.getWorldPosition(p);return [p.x,h-p.y];}
 function drip(now,on){if(on&&(!nextDrip||now>=nextDrip)){const d=beads[slot++%beads.length];d.born=now;d.x=p.x;d.y=p.y-2;d.z=p.z;d.size=T.MathUtils.clamp(ww*.005,2.5,4.5);nextDrip=now+470+Math.random()*420;}
  if(!on)nextDrip=0;count=0;
  for(const d of beads){const a=(now-d.born)/1000;d.o.visible=a<.58;if(!d.o.visible)continue;count++;
   const grow=Math.min(1,.16+a*9),r=d.size*grow*Math.min(1,(.58-a)*11);d.o.position.set(d.x-13*a,d.y-32*a-425*a*a,d.z+4);d.o.scale.set(r,r*(1.12+2.1*a),r);}}
 function hide(){root.visible=false;nextDrip=0;count=0;for(const d of beads){d.born=-Infinity;d.o.visible=false;}}
 function render(r){if(!root.visible)return;const c=r.autoClear;r.autoClear=false;try{r.clearDepth();r.render(scene,camera);}finally{r.autoClear=c;}}
 return {place,hide,render,drip,state:()=>({drops:count,nozzleZ:p.z})};
}
