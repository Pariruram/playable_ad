import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export const material=(color,roughness=.7,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
export const mesh=(p,g,m,x=0,y=0,z=0)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o;};
export const box=(p,m,w,h,d,x,y,z,r=0)=>mesh(p,r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),m,x,y,z);
export const group=(p,x=0,y=0,z=0)=>{const o=new T.Group();o.position.set(x,y,z);p.add(o);return o;};
const tire=material('#161821'), dark=material('#141d28'), glass=material('#14364e',.19,.3), trim=material('#354a5d',.33,.42);
const glow=(color)=>new T.MeshBasicMaterial({color});
const cyan=glow('#87dbf1'), red=glow('#ff492e');
export const orange=new T.MeshPhysicalMaterial({color:'#ff570c',roughness:.29,metalness:.15,clearcoat:1,clearcoatRoughness:.19});
const shape=[[-2.18,.95,.86],[-1.97,1.14,1.12],[-1.44,1.19,1.25],[-.78,1.13,1.18],[.22,1.09,1.15],[1.22,1.18,1.21],[1.8,1.14,1.15],[2.14,.91,.98]];
function loft(p,m,rings){const a=[],idx=[];for(const r of rings)for(const v of r)a.push(...v);const w=rings[0].length;for(let k=0;k<rings.length-1;k++)for(let j=0;j<w;j++){const i=k*w+j,n=k*w+(j+1)%w;idx.push(i,n,i+w,n,n+w,i+w);}for(let j=1;j<w-1;j++){idx.push(0,j+1,j);const i=(rings.length-1)*w;idx.push(i,i+j,i+j+1);}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(a,3));g.setIndex(idx);g.computeVertexNormals();return mesh(p,g,m);}
function panel(p,m,points){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();m.side=T.DoubleSide;return mesh(p,g,m);}
const alloy=['#62d4e8','#eac784','#e1e9ff'].map(c=>material(c,.35,.48));
export function makeCar(scene){
 const car=group(scene), paint=orange.clone(); paint.side=T.DoubleSide;
 const shell=loft(car,paint,shape.map(([z,w,h])=>[[-w*.87,.49,z],[-w,.69,z],[-w,h-.16,z],[-w*.81,h-.03,z],[-w*.46,h,z],[w*.46,h,z],[w*.81,h-.03,z],[w,h-.16,z],[w,.69,z],[w*.87,.49,z]]));
 const cabin=[[-.99,.9,1.16],[-.51,.78,1.69],[-.26,.72,1.84],[.56,.69,1.83],[.8,.73,1.70],[1.45,.88,1.15]];
 const roof=loft(car,paint,cabin.map(([z,w,h])=>[[-w,1.11,z],[-w*.97,h-.13,z],[-w*.8,h,z],[w*.8,h,z],[w*.97,h-.13,z],[w,1.11,z]]));
 panel(car,glass,[[-.67,1.218,-.961],[.67,1.218,-.961],[.607,1.711,-.515],[-.607,1.711,-.515]]);
 panel(car,glass,[[-.607,1.711,-.515],[.607,1.711,-.515],[.546,1.822,-.350],[-.546,1.822,-.350]]);
 for(const s of [-1,1]){
  panel(car,glass,[[s*.887,1.229,-.83],[s*.715,1.699,-.29],[s*.713,1.70,.27],[s*.853,1.237,.36]]);
  panel(car,glass,[[s*.827,1.24,.44],[s*.714,1.69,.393],[s*.74,1.665,.78],[s*.868,1.20,1.24]]);
  box(car,trim,.17,.083,.34,s*1.097,1.06,.27,.034);
  box(car,dark,.25,.15,.24,s*.99,1.28,-.53,.075);
  box(car,paint,.29,.13,.24,s*1.077,1.34,-.56,.062);
  const h=box(car,cyan,.63,.145,.12,s*.64,.943,-2.01,.06);h.rotation.y=s*.25;h.rotation.z=s*.18;
  const tail=box(car,red,.47,.12,.12,s*.64,.91,2.04,.04);tail.rotation.y=-s*.2;
 }
 box(car,dark,1.23,.25,.14,0,.68,-2.153,.06);
 for(let i=0;i<3;i++) box(car,trim,1.0,.018,.04,0,.602+i*.064,-2.233,.008);
 const wheels=[];
 for(const s of [-1,1]) for(const z of [-1.40,1.32]){
  const w=group(car,s*1.06,.49,z);w.sideSign=s;wheels.push(w);
  const cyl=(m,r,d,x)=>{const o=mesh(w,new T.CylinderGeometry(r,r,d,24),m,x,0,0);o.rotation.z=Math.PI/2;return o;};
  cyl(tire,.49,.39,0);cyl(dark,.39,.421,0);cyl(trim,.29,.436,0);
  const ring=mesh(w,new T.TorusGeometry(.355,.032,10,30),trim,s*.229);ring.rotation.y=Math.PI/2;
  for(let i=0;i<6;i++){const a=i*Math.PI/3;const o=box(w,trim,.05,.29,.044,s*.239,Math.cos(a)*.19,Math.sin(a)*.19,.014);o.rotation.x=a;}
 }
 const marks=[];
 const rng=(i)=>{const n=Math.sin(i*86.24+9.8)*43758.545;return n-Math.floor(n);};
 for(let i=0;i<126;i++){
  const top=i<78, x=(rng(i*3)-.5)*1.77, z=(rng(i*3+1)-.5)*4.03;
  if(top && z>-.9 && z<1.46) continue;
  const s=i%2?1:-1;
  let h=.84;
  for(let j=1;j<shape.length;j++)if(z<=shape[j][0]) {const a=shape[j-1],b=shape[j];h=T.MathUtils.lerp(a[2],b[2],(z-a[0])/(b[0]-a[0]));break;}
  const pal=['#391e14','#733917','#a65b2c','#c87942'];
  const g=new T.CircleGeometry(.04+rng(i*3+2)*.21,7);const attr=g.attributes.position;for(let j=1;j<attr.count;j++){const f=.72+rng(i+j*33)*.48;attr.setXY(j,attr.getX(j)*f,attr.getY(j)*f);}
  const d=mesh(car,g,material(pal[i%4]),top?x:s*(Math.abs(z)>1.93?1.055:1.182),top?h+.019:.77+rng(i*3)*.17,z);
  d.material.side=T.DoubleSide;d.rotation.set(top?-Math.PI/2:0,top?0:Math.PI/2,0);d.userData.partition=i%9;marks.push(d);
 }
 const spots=[[-.65,1.25,-1.54],[.62,1.27,-1.46],[0,1.21,-1.91],[.7,1.21,-.94],[.99,.98,-.68],[1.16,.96,.28],[.4,1.23,1.79],[.9,1.2,1.64],[0,1.85,.18]].map(v=>new T.Vector3(...v));
 for(const d of marks){let distance=Infinity;spots.forEach((p,i)=>{const a=d.position.distanceToSquared(p);if(a<distance){d.userData.partition=i;distance=a;}});}
 const washed=(list)=>{const f=list.length/9;paint.color.set('#805331').lerp(new T.Color('#ff570c'),f);paint.roughness=.93-.66*f;paint.clearcoat=f;for(const d of marks)d.visible=!list.includes(d.userData.partition);};
 const upgrades=[];
 function install(stage,v){
  if(upgrades[stage])car.remove(upgrades[stage]);const g=group(car);upgrades[stage]=g;
  if(stage===0){const c=[orange,trim,alloy[0]][v];box(g,c,2.14+v*.10,.18,.37,0,.46,-2.08,.078);box(g,dark,2.19+v*.12,.09,.43,0,.358,-2.10,.037);for(const s of [-1,1]){box(g,c,.20,.16,1.61,s*1.09,.48,.04,.06);if(v>0)box(g,alloy[v-1],.08,.06,.28,s*.72,.605,-2.238,.02);}}
  if(stage===1)for(const w of wheels){const {x,y,z}=w.position,s=w.sideSign,x0=x+s*.26;const disk=mesh(g,new T.CylinderGeometry(.339,.339,.065,26),dark,x0,y,z);disk.rotation.z=Math.PI/2;const rim=mesh(g,new T.TorusGeometry(.328,.029,8,24),alloy[v],x0+s*.045,y,z);rim.rotation.y=Math.PI/2;const n=[9,5,7][v];for(let i=0;i<n;i++){const a=i*Math.PI*2/n;const sp=box(g,alloy[v],.051,.23,v===2?.072:.039,x0+s*.055,y+Math.cos(a)*.143,z+Math.sin(a)*.143,.012);sp.rotation.x=a+(v===0?.36:0);}const hub=mesh(g,new T.CylinderGeometry(.089,.089,.06,16),alloy[v],x0+s*.083,y,z);hub.rotation.z=Math.PI/2;}
  if(stage===2){const y=[1.30,1.65,1.77][v];for(const s of [-1,1]){if(v>0)box(g,trim,.11,y-1.13,.19,s*.61,(y+1.11)/2,1.72,.035);box(g,orange,.12,.19,.43,s*(.91+v*.03),y+.025,1.79,.05).rotation.x=-.18;}box(g,v===1?trim:orange,1.91+v*.06,.12,.43,0,y,1.79,.048).rotation.x=-.14;if(v===2)box(g,dark,1.89,.10,.31,0,y-.20,1.74,.039);}
  return g;
 }
 const reset=()=>{washed([]);for(const g of upgrades)if(g)car.remove(g);upgrades.length=0;};
 washed([]);return {car,shell,roof,spots,washed,install,reset};
}
