import * as T from 'three';
import {box,group,mesh,material} from '../src/entities/primitives';
import './finale.css';

const clamp=x=>T.MathUtils.clamp(x,0,1),smooth=x=>{const t=clamp(x);return t*t*(3-2*t);};
export const STORE_URL='#';

const CHUNK=234;
function nightRoad(scene){
 const road=group(scene),ground=material('#0b1830',.82),asphalt=material('#141e32',.55,.1),metal=material('#33445d',.58,.19),dark=material('#0b152a',.98);
 const neon=c=>new T.MeshBasicMaterial({color:c});const silver=neon('#63929f'),lane=neon('#9bbacb'),side=neon('#69c8ee'),star=neon('#a8dff7'),rose=neon('#d6729e');
 const startZ=-13.1,mid=startZ-CHUNK/2;
 box(road,ground,182,.18,CHUNK,0,-.16,mid);box(road,asphalt,9.6,.126,CHUNK,0,-.070,mid);
 for(const s of [-1,1]){box(road,silver,.068,.01,CHUNK,s*3.73,-.001,mid);box(road,metal,.09,.12,CHUNK,s*4.77,.59,mid);}
 function many(geometry,mat,placements){const batch=new T.InstancedMesh(geometry,mat,placements.length),o=new T.Object3D();placements.forEach((v,i)=>{o.position.set(v[0],v[1],v[2]);o.scale.set(v[3]??1,v[4]??1,v[5]??1);o.updateMatrix();batch.setMatrixAt(i,o.matrix);});road.add(batch);return batch;}
 many(new T.BoxGeometry(.105,.012,1.47),lane,Array.from({length:65},(_,i)=>[0,.002,startZ-1.8-i*3.6]));
 const posts=[],lamps=[],bars=[],rays=[];
 for(const s of [-1,1]){
  for(let i=0;i<50;i++)posts.push([s*4.75,.285,startZ-(i+.5)*CHUNK/50]);
  for(let i=0;i<18;i++){const x=s*5.36,z=startZ-6-i*13+(s>0?-.8:1.3);lamps.push([x,2.62,z]);bars.push([s*4.74,5.13,z]);rays.push([s*4.22,5.058,z]);}
 }
 many(new T.BoxGeometry(.07,.60,.10),metal,posts);many(new T.BoxGeometry(.092,5.24,.10),metal,lamps);many(new T.BoxGeometry(1.3,.085,.14),metal,bars);many(new T.BoxGeometry(.38,.042,.16),star,rays);
 const gen=i=>{const x=Math.sin(i*126.712+37.18)*43758.5453;return x-Math.floor(x);};
 const buildings=[],windows=[],pinks=[];
 for(let i=0;i<88;i++){const s=i%2?1:-1,x=s*(10+gen(i*5)*43),z=-32-gen(i*5+1)*168,w=2+gen(i*5+2)*6,h=2+gen(i*5+3)*14,d=2+gen(i*5+4)*5;
  buildings.push([x,h*.5-.1,z,w,h,d]);if(i%2)for(let k=0;k<Math.min(6,h*.5);k++)if(gen(i+80+k)>.39){const a=gen(i+k+300)>.78?pinks:windows;a.push([x+.13*w,h-.65-k*.85,z+d*.5+.012,.62,1,1]);}}
 many(new T.BoxGeometry(1,1,1),dark,buildings);many(new T.BoxGeometry(1,.09,.034),side,windows);many(new T.BoxGeometry(1,.09,.034),rose,pinks);
 const sky=[];for(let i=0;i<120;i++)sky.push((gen(i*4+500)-.5)*180,5+gen(i*4+501)*68,-160-gen(i*4+502)*37);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(sky,3));const stars=new T.Points(g,new T.PointsMaterial({color:'#86add0',size:.18,transparent:true,opacity:.75}));scene.add(stars);
 const glowCanvas=document.createElement('canvas');glowCanvas.width=glowCanvas.height=64;const gc=glowCanvas.getContext('2d'),gg=gc.createRadialGradient(32,32,1,32,32,31);gg.addColorStop(0,'#ffffffaa');gg.addColorStop(.34,'#ffffff44');gg.addColorStop(1,'#ffffff00');gc.fillStyle=gg;gc.fillRect(0,0,64,64);
 const t=new T.CanvasTexture(glowCanvas),m=new T.MeshBasicMaterial({map:t,color:'#368af4',transparent:true,opacity:.33,blending:T.AdditiveBlending,depthWrite:false});
 const plane=new T.PlaneGeometry(4.2,7.7);plane.rotateX(-Math.PI/2);many(plane,m,rays.map(v=>[v[0],.008,v[2]]));
 const ahead=road.clone(),behind=road.clone();ahead.position.z=-CHUNK;behind.position.z=CHUNK;behind.visible=false;scene.add(ahead,behind);
 const light=new T.PointLight('#41a8ff',34,11,2);scene.add(light);
 return {advance(distance,z){behind.visible=distance>=CHUNK;stars.position.z=z;light.position.set(-4.2,4.5,z-3);light.intensity=distance<10?0:34+20*Math.cos(distance*2*Math.PI/13);}};
}

export function createFinale({scene,camera,car,roll,garage,key,rim,hemi,audio,host,onEnd}){
 const road=nightRoad(scene);
 const panel=document.createElement('section');panel.className='end-card';panel.hidden=true;
 panel.innerHTML='<a class="store-cta">За руль!</a>';
 const cta=panel.querySelector('a');cta.href=STORE_URL;host.append(panel);
 const smokeTexture=(()=>{const a=document.createElement('canvas');a.width=a.height=128;const x=a.getContext('2d');for(let j=0;j<12;j++){const ang=j*3.883,rad=j?15+(j%3)*5:0,r=22+j%5*4,px=64+Math.cos(ang)*rad,py=64+Math.sin(ang)*rad;const g=x.createRadialGradient(px,py,1,px,py,r);g.addColorStop(0,'#ffffff60');g.addColorStop(.55,'#ffffff34');g.addColorStop(1,'#ffffff00');x.fillStyle=g;x.fillRect(0,0,128,128);}return new T.CanvasTexture(a);})();
 const count=92,smoke=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({color:'#b9dcf8',map:smokeTexture,transparent:true,opacity:.34,depthWrite:false,side:T.DoubleSide}),count);
 smoke.instanceMatrix.setUsage(T.DynamicDrawUsage);smoke.frustumCulled=false;smoke.count=0;smoke.renderOrder=6;scene.add(smoke);
 const puffs=Array.from({length:count},()=>({p:new T.Vector3(),v:new T.Vector3(),life:0,max:0,scale:1,rot:0}));let cursor=0,emission=0;
 let begin=0,last=0,done=false,screeched=false,distance=0;const from=new T.Vector3(),aimFrom=new T.Vector3(0,.86,0),camTarget=new T.Vector3(),desired=new T.Vector3(),day=new T.Color('#263747'),night=new T.Color('#08182f');
 function start(time,look){if(begin)return;begin=time;last=time;from.copy(camera.position);if(look)aimFrom.copy(look);camera.far=205;camera.updateProjectionMatrix();audio.unlock();audio.garage(true);}
 function update(now){if(!begin)return;const t=(now-begin)/1000,dt=Math.min(.055,(now-last)/1000);last=now;
  const u=Math.max(0,t-1.13),v=Math.min(u,2.8);distance=5.55*v*v+Math.max(0,u-2.8)*25;const z=-(distance%CHUNK),speed=Math.min(v*11.1,30);
  const cameraBlend=smooth(t/.93),speedBlend=smooth(u/1.45),outside=smooth((distance-9)/8),cruise=smooth((t-3.5)/1.2),drift=cruise*Math.sin(distance*.034)*.27;
  garage.open(smooth((t-.18)/1.12));if(t>1.33)audio.garage(false);
  garage.set.visible=distance<66;road.advance(distance,z);car.position.set(drift,0,z);garage.shadow.position.z=z;roll(distance);
  const az=T.MathUtils.lerp(Math.atan2(from.x,from.z),.19-.075*speedBlend,cameraBlend), startDist=Math.hypot(from.x,from.z),dist=T.MathUtils.lerp(startDist,6.45+speedBlend*.75,cameraBlend);
  desired.set(Math.sin(az)*dist+drift*.65,T.MathUtils.lerp(from.y,2.52+.36*speedBlend,cameraBlend)+Math.sin(distance*.26)*cruise*.034,z+Math.cos(az)*dist);camera.position.copy(desired);
  if(t<1.33)camera.position.x+=Math.sin(t*60)*.022*Math.sin(t/1.33*Math.PI);
  camTarget.set(drift*.75,T.MathUtils.lerp(aimFrom.y,1.29,cameraBlend),z+T.MathUtils.lerp(aimFrom.z,-.97,cameraBlend));camera.lookAt(camTarget);camera.updateMatrixWorld();
  scene.background.copy(day).lerp(night,outside);if(outside>.09&&!scene.fog)scene.fog=new T.FogExp2(night,.0145);key.intensity=T.MathUtils.lerp(3,1.05,outside);rim.intensity=T.MathUtils.lerp(2.6,2.1,outside);hemi.intensity=T.MathUtils.lerp(1.35,.44,outside);scene.environmentIntensity=T.MathUtils.lerp(.78,.42,outside);
  audio.rev(t,speed);
  if(t>1.13&&!screeched){screeched=true;audio.snd('tire_screech',.53,1.03);}
  if(t>.96&&t<2.67){emission+=dt;while(emission>.022){emission-=.022;for(const s of [-1,1]){const f=puffs[cursor++%count];f.max=f.life=.72+Math.random()*.54;f.p.set(s*(.93+Math.random()*.13),.19+Math.random()*.16,z+1.25+Math.random()*.26);f.v.set(s*(.30+Math.random()*1.2),.38+Math.random()*.78,1.1+Math.random()*1.4);f.scale=.58+Math.random()*.37;f.rot=Math.random()*6.28;}}}
  let n=0;for(const f of puffs){if(f.life<=0)continue;f.life-=dt;if(f.life<=0)continue;f.p.addScaledVector(f.v,dt);const age=1-f.life/f.max,size=f.scale*(.75+age*1.9)*smooth(f.life/.28);temp.position.copy(f.p);temp.quaternion.copy(camera.quaternion);temp.rotateZ(f.rot+age*.63);temp.scale.set(size,size,1);temp.updateMatrix();smoke.setMatrixAt(n++,temp.matrix);}
  smoke.count=n;if(n)smoke.instanceMatrix.needsUpdate=true;
  if(t>=3.86&&!done){done=true;panel.hidden=false;audio.cruise();audio.snd('win_jingle',.38);host.dispatchEvent(new CustomEvent('store-ready',{detail:{url:STORE_URL},bubbles:true}));onEnd?.();}
 }
 const temp=new T.Object3D();return {start,update,state:()=>({running:!!begin,done,gate:garage.gate.position.y,position:car.position.z,distance,lap:Math.floor(distance/CHUNK),smoke:smoke.count,href:cta.getAttribute('href')})};
}
