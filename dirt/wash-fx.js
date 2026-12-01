import * as T from 'three';
import { createWasher } from './washer.js';
const id=name=>document.getElementById(name);
export function createWashFx(scene,camera){
 const washer=createWasher(scene.environment),jet=id('jet'),water=id('water'),spray=id('spray'),core=id('core'),flow=id('flow'),sparkHost=id('sparks'),shine=id('shine');
 const COUNT=84, drops=Array.from({length:COUNT},()=>({p:new T.Vector3(),v:new T.Vector3(),life:0,max:0,scale:0})),temp=new T.Object3D(),up=new T.Vector3(0,1,0);
 const pool=new T.InstancedMesh(new T.SphereGeometry(1,7,5),new T.MeshBasicMaterial({color:'#a6efff',transparent:true,opacity:.83,depthWrite:false}),COUNT);
 pool.instanceMatrix.setUsage(T.DynamicDrawUsage);pool.count=0;pool.renderOrder=4;pool.frustumCulled=false;scene.add(pool);
 const point=new T.Vector3(),fly=new T.Vector3(),idleAim=new T.Vector3(0,1.05,0);let iDrop=0,last=0,emit=0,vis=false,shown=0,hx=0,hy=0,angle=0,pitch=.46;
 const project=(p)=>{point.copy(p).project(camera);return [(point.x*.5+.5)*innerWidth,(.5-point.y*.5)*innerHeight];};
 function burst(at,toward,density){for(let i=0;i<density;i++){
  const q=drops[(iDrop++)%COUNT];q.max=q.life=.20+Math.random()*.33;q.scale=.013+Math.random()*.026;
  q.p.copy(at).addScaledVector(toward,.045);
  q.v.copy(toward).multiplyScalar(.38+Math.random()*1.25).add(fly.set((Math.random()-.5)*2.7,.48+Math.random()*1.93,(Math.random()-.5)*2.5));}}
 function frame(now,canWash,impact,active,screen,idle=false){
  const w=innerWidth,h=innerHeight,dt=Math.min(.045,Math.max(0,(now-(last||now))/1000));last=now;
  if(canWash){const width=Math.min(126,Math.max(72,w*.20),h*.242),s=2*width/112;
   const aim=impact?project(impact):active&&screen?screen:project(idleAim),[tx,ty]=aim;
   const sway=idle?Math.sin(now*.0024):0,bob=idle?Math.cos(now*.0038):0;
   const baseX=active?w*(.824+(tx/w-.5)*.21):w*(.85+.024*sway),baseY=h*(active?.929:.944+.009*bob);
   const targetAngle=Math.atan2(tx-baseX,baseY-ty);
   if(!vis){hx=baseX;hy=baseY;angle=targetAngle;pitch=.50;}
   const k=1-Math.exp(-26*Math.max(dt,.011));hx+=(baseX-hx)*k;hy+=(baseY-hy)*k;angle+=(targetAngle-angle)*k;
   const maxBarrel=(Math.hypot(tx-hx,ty-hy)-28)/(152*s),wantPitch=Math.acos(T.MathUtils.clamp(maxBarrel,.27,idle?.77:.87));
   // Foreshorten when aiming low so the larger foreground prop cannot pass the target.
   pitch+=(wantPitch-pitch)*k;
   const [tipX,tipY]=washer.place(w,h,hx,hy,angle,s,pitch);vis=true;washer.drip(now,idle);
   const target=active?aim:null;
   if(active&&target){const [x,y]=target,dx=x-tipX,dy=y-tipY,L=Math.hypot(dx,dy);
    if(L>7){const px=-dy/L,py=dx/L,spread=Math.min(17,3.5+L*.047),spreadMid=spread*.35,bend=Math.sin(now*.023)*2.1;
     const mx=tipX+dx*.54,my=tipY+dy*.54,center=`M ${tipX} ${tipY} Q ${mx+px*bend} ${my+py*bend} ${x} ${y}`;
     jet.setAttribute('viewBox',`0 0 ${w} ${h}`);for(const [attr,value] of [['x1',tipX],['x2',x],['y1',tipY],['y2',y]])water.setAttribute(attr,value);
     core.setAttribute('d',center);flow.setAttribute('d',center);
     spray.setAttribute('d',`M ${tipX} ${tipY} Q ${mx+px*spreadMid} ${my+py*spreadMid} ${x+px*spread} ${y+py*spread} L ${x-px*spread} ${y-py*spread} Q ${mx-px*spreadMid} ${my-py*spreadMid} ${tipX} ${tipY} Z`);
     jet.removeAttribute('hidden');
    }else jet.setAttribute('hidden','');
   }else jet.setAttribute('hidden','');
   if(impact&&active){emit+=dt;if(emit>.022||!shown){emit=0;const toward=camera.position.clone().sub(impact).normalize();burst(impact,toward,7);}shown=1;}else shown=0;
  }else{washer.hide();jet.setAttribute('hidden','');vis=false;shown=0;}
  let n=0;for(const p of drops){if(p.life<=0)continue;p.life-=dt;if(p.life<=0)continue;p.p.addScaledVector(p.v,dt);p.v.y-=dt*6;
   const size=p.scale*Math.min(1,p.life/p.max*2.7);temp.position.copy(p.p);temp.scale.set(size,size*1.48,size);temp.quaternion.setFromUnitVectors(up,fly.copy(p.v).normalize());temp.updateMatrix();pool.setMatrixAt(n++,temp.matrix);}
  pool.count=n;if(n)pool.instanceMatrix.needsUpdate=true;
 }
 function celebration(){shine.hidden=false;
  const places=[[-.8,1.24,1.57],[.62,1.35,1.74],[-.48,1.89,.13],[-1.12,.87,.53],[.56,1.81,.5],[-.76,1.11,-1.37],[.36,1.09,1.96],[-.68,1.75,.62]];
  places.forEach((p,i)=>{const el=document.createElementNS('http://www.w3.org/2000/svg','svg');el.setAttribute('viewBox','0 0 30 30');el.classList.add('glint');
   el.innerHTML='<path fill="currentColor" d="M15 0Q17 12 30 15Q17 17 15 30Q12 17 0 15Q12 12 15 0Z"/>';
   const [x,y]=project(new T.Vector3(...p));el.style.left=`${x}px`;el.style.top=`${y}px`;el.style.setProperty('--s',`${i%3===0?56:i%3===1?30:39}px`);el.style.setProperty('--d',`${.06+i*.11}s`);sparkHost.append(el);});
 }
 return {frame,celebration,render:washer.render,state:washer.state};
}
