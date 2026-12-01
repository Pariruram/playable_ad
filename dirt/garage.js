import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {box,group,mesh,material} from '../src/car.js';

export function makeGarage(scene){
 const set=group(scene),fixed=group(set),gate=group(set,0,0,-13.2),front=group(set);
 const concrete=material('#101b2b',.49,.14),wall=material('#102635',.87),rib=material('#203b52',.55,.26),edge=material('#163757',.44,.29),metal=material('#37566b',.52,.28),black=material('#111925',.72),gold=material('#e8a82d',.58),red=material('#af302a',.36,.11),steel=material('#91b0c4',.36,.68);
 const lit=(c)=>new T.MeshBasicMaterial({color:c});const ice=lit('#9cefff'),warm=lit('#ffd29a');
 function slab(w,h,d,x,y,z,m=concrete){return box(fixed,m,w,h,d,x,y,z);}
 slab(30,.17,29.5,0,-.097,.25);
 // Overhead steel, siding and shallow floor seams. The bay contains the full camera orbit.
 for(const x of [-14.55,14.55]){slab(.2,7.5,29,x,3.75,.4,wall);for(let z=-13;z<15;z+=2.55)slab(.14,7.5,.075,x*.986,3.75,z,rib);}
 slab(29.2,7.5,.23,0,3.75,14.72,wall);slab(29.2,.19,29.5,0,7.55,.2,wall);
 for(let x=-13.7;x<14;x+=2.1)slab(.095,7.5,.11,x,3.75,14.55,rib);
 for(let z=-12;z<15;z+=4.7){slab(29.3,.38,.32,0,7.23,z,rib);for(const x of [-11.2,11.2])slab(.22,7.5,.22,x,3.6,z,rib);}
 const seam=material('#162532',.92);for(let k=-13;k<=14;k+=2.6){slab(.024,.003,28.6,k,.002,.18,seam);slab(28.4,.003,.024,0,.003,k,seam);}
 const line=material('#9fac95',.78);for(const x of [-2.8,2.8])for(let z=-3.3;z<3.2;z+=1.05)slab(.085,.005,.63,x,.006,z,line);
 // The only moving piece of architecture is the garage shutter. Its door and surround stay separate.
 box(front,wall,11.8,7.5,.30,-9.0,3.75,-13.45);box(front,wall,11.8,7.5,.30,9.0,3.75,-13.45);box(front,wall,6.3,3.3,.30,0,5.83,-13.45);
 for(const x of [-3.15,3.15]){box(front,edge,.24,4.35,.56,x,2.13,-13.13);for(let i=0;i<6;i++){const a=box(front,gold,.18,.11,.02,x,.22+i*.23,-12.842);a.rotation.z=Math.PI/5;}}
 box(front,edge,6.57,.3,.51,0,4.22,-13.16);box(front,ice,3.6,.086,.06,0,4.49,-12.96,.03);
 for(let i=0;i<19;i++){box(gate,i%3===0?metal:rib,6.02,.201,.168,0,.13+i*.214,0,.024);}
 box(gate,black,6.12,.16,.22,0,.08,.02,.04);
 // Fixed workshop furniture seen from both wash views.
 function cabinet(x,z,turn){const g=group(fixed,x,0,z);g.rotation.y=turn;box(g,red,1.85,1.02,.65,0,.62,0,.05);box(g,black,1.93,.105,.76,0,1.16,0,.035);
  for(let i=0;i<5;i++){box(g,i%2?red:edge,1.63,.132,.035,0,.30+.168*i,.337,.023);box(g,steel,1.14,.027,.04,0,.335+.168*i,.376,.011);}
  for(const a of [-.67,.67])for(const b of [-.21,.21]){const t=mesh(g,new T.CylinderGeometry(.094,.094,.077,10),black,a,.111,b);t.rotation.z=Math.PI/2;}
  box(g,metal,1.8,1.10,.08,0,1.79,-.30);for(let i=0;i<6;i++){const x=-.6+i*.24,y=1.74+Math.sin(i)*.075;
   const a=box(g,steel,.048,.45,.033,x,y,-.244,.011);a.rotation.z=i%2?.11:-.09;mesh(g,new T.TorusGeometry(.065,.014,6,12),steel,x-.013,y+.21,-.217);}}
 function shelf(x,z,turn){const g=group(fixed,x,0,z);g.rotation.y=turn;for(const a of [-1.18,1.18])for(const b of [-.35,.35])box(g,edge,.09,2.67,.09,a,1.334,b);
  for(const h of [.21,.93,1.68,2.44])box(g,metal,2.46,.08,.8,0,h,0);
  for(let i=0;i<4;i++){const a=-.87+i*.58;box(g,i%2?edge:gold,.44,.34,.47,a,.42,.05,.04);for(let j=0;j<3;j++){const t=mesh(g,new T.TorusGeometry(.214,.07,8,19),black,a,1.014+.137*j,0);t.rotation.x=Math.PI/2;}
   mesh(g,new T.TorusGeometry(.212,.039,8,20),steel,a,2.0,.08);box(g,steel,.038,.365,.026,a,2.0,.085,.01);box(g,steel,.36,.038,.026,a,2.0,.085,.01);}}
 cabinet(-5.5,5.85,.77);shelf(-7.21,7.8,.80);cabinet(5.55,-5.25,-2.15);shelf(7.3,-7.0,-2.3);
 for(const s of [-1,1]){slab(4.4,.16,.12,s*6,2.62,s*14.41,edge);slab(4.13,.085,.13,s*6,2.62,s*14.33,ice);
  slab(.1,.13,4.1,s*14.38,2.80,s*5.55,edge);slab(.12,.072,3.9,s*14.32,2.80,s*5.55,ice);}
 for(const [x,z] of [[-6.55,4.15],[6.55,-4.15]]){slab(.44,3.8,.49,x,1.9,z,edge);slab(.79,.16,.79,x,.08,z,metal);for(let i=0;i<7;i++){const bar=box(fixed,gold,.33,.093,.017,x,.23+i*.18,z+.25);bar.rotation.z=.45;}}
 // Strong cyan work lamps and a warm light by each toolbox, from the approved garage palette.
 function fixture(x,y,z,c,rot=0){const a=group(fixed,x,y,z);a.rotation.y=rot;box(a,edge,2.82,.18,.44,0,0,0,.07);box(a,c,2.54,.105,.29,0,-.092,0,.047);}
 for(const z of [-8.9,-1.4,8.1])for(const x of [-5.9,5.9])fixture(x,6.96,z,ice,.06*z);
 fixture(-5.5,2.47,5.90,warm,.7);fixture(5.55,2.47,-5.26,warm,-2.15);
 const canvas=document.createElement('canvas');canvas.width=canvas.height=128;const c=canvas.getContext('2d'),grad=c.createRadialGradient(64,64,1,64,64,64);grad.addColorStop(0,'rgba(255,255,255,.70)');grad.addColorStop(.30,'rgba(255,255,255,.27)');grad.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=grad;c.fillRect(0,0,128,128);
 const glowMap=new T.CanvasTexture(canvas),glow=new T.PlaneGeometry(1,1);function pool(x,z,col,w,d,alpha){const o=mesh(set,glow,new T.MeshBasicMaterial({color:col,map:glowMap,transparent:true,opacity:alpha,blending:T.AdditiveBlending,toneMapped:false,depthWrite:false}),x,.013,z);o.rotation.x=-Math.PI/2;o.scale.set(w,d,1);}
 pool(-3.1,.87,'#0e83b7',4.3,9,.70);pool(3.45,-.4,'#1697c0',3.5,10,.71);pool(-5.50,5.3,'#dc5717',3,4,.53);pool(5.55,-5,'#d45419',3,4,.52);
 const shadow=new T.Mesh(new T.PlaneGeometry(4.9,6.3),new T.MeshBasicMaterial({color:0x030812,map:glowMap,transparent:true,opacity:1,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.017;set.add(shadow);
 const environment=[[-5.2,2.64,4.5,'#ff9a57',31],[5,2.4,-4.4,'#ff9350',28],[4.7,4.2,5,'#2bcaff',64],[-4.75,4.1,-4.8,'#46dcff',55]];
 for(const [x,y,z,c,i] of environment){const light=new T.PointLight(c,i,11,2);light.position.set(x,y,z);set.add(light);}
 // Merge static meshes by material to keep short draw lists; preserve the animated gate.
 fixed.updateMatrixWorld(true);const bags=new Map();fixed.traverse(o=>{if(!o.isMesh)return;const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(o.matrixWorld);if(!bags.has(o.material))bags.set(o.material,[]);bags.get(o.material).push(g);});
 set.remove(fixed);for(const [m,list] of bags){const a=mergeGeometries(list,false);if(a)mesh(set,a,m);for(const g of list)g.dispose();}
 return {set,gate,shadow,open(t){gate.position.y=4.15*T.MathUtils.clamp(t,0,1);}};
}
