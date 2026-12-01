import * as T from 'three';
import {t,onLanguage} from '../core/text.js';
import {makeCar,box,mesh,material} from './car.js';
import './hud.css';

const PIC=[['M5 25l9-11h33l8 11v8H5Z M10 28h40','M4 29l9-14h34l9 14-4 5H8Z M16 26h28 M9 35h42','M3 24l12-11h30l12 11-6 10H9Z M14 23h32 M16 29h28'],['M30 7a14 14 0 1 0 .01 28 14 14 0 0 0 0-28Z M30 21l9-8m-9 8 10 7m-10-7-5 12m5-12-12-2m12 2-2-12','M30 7a14 14 0 1 0 .01 28 14 14 0 0 0 0-28Z M30 12l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1Z','M30 7a14 14 0 1 0 .01 28 14 14 0 0 0 0-28Z M30 15a6 6 0 1 0 .01 12 6 6 0 0 0 0-12Z M30 8v7m0 12v7m-12-13h6m12 0h6'],['M8 32h44l-4-8-18 4-18-4Z','M6 14h48l-4 6H10Z M19 20l-4 13m26-13 4 13m-34 1h38','M5 10h50l-5 6H10Z M9 22h42 M18 16l-4 17m28-17 4 17 M10 34h40']];
const svg=(d)=>`<svg aria-hidden="true" viewBox="0 0 60 42"><path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" d="${d}"/></svg>`;
const spray=svg('M11 15h18l9 6-4 6h-7l-6 10-7-4 4-9h-7Z M38 20l11-6m-9 9h14m-16 3 11 6');
export function createGame({scene,camera,renderer,lighting,ui,tuning,flow,state}){
 const values=(id,f)=>tuning.get(id)??f;
 lighting.setEnvironment({sky:false,sun:false,fog:false,environment:null,exposure:1,background:new T.Color('#132434')});
 scene.add(new T.HemisphereLight('#d5edff','#273149',2.15));
 const key=new T.DirectionalLight('#ffd5ad',3.2);key.position.set(-3,7,-6);scene.add(key);
 const fill=new T.DirectionalLight('#4cdaff',2.85);fill.position.set(4,4,3);scene.add(fill);
 box(scene,material('#192637',.82),40,.12,40,0,-.11,0);
 const deck=material('#263a4c',.76);box(scene,deck,4.65,.13,6.26,0,-.068,0,.06);
 const lines=new T.MeshBasicMaterial({color:'#3b7286'});
 for(const s of [-1,1])for(let i=0;i<6;i++)box(scene,lines,.047,.008,.60,s*2.12,.006,i-2.5);
 const shadow=new T.MeshBasicMaterial({color:'#060d19',transparent:true,opacity:.67,depthWrite:false});
 const oval=mesh(scene,new T.CircleGeometry(1,40),shadow,0,.009,0);oval.rotation.x=-Math.PI/2;oval.scale.set(1.53,2.35,1);
 const {car,spots,washed,install,reset}=makeCar(scene);
 const root=document.createElement('div');root.className='garage-hud';root.innerHTML=`<header><p class="garage-kicker"></p><h1 class="garage-title"></h1><span class="garage-small"></span><div class="garage-track" aria-hidden="true"><i></i><i></i><i></i><i></i></div></header><div></div><section class="garage-bottom"><h2 class="garage-phase" aria-live="polite"></h2><p class="garage-help"></p><div class="garage-count"><b></b><span></span><b></b></div><div class="garage-options"></div><button class="garage-retry hit" hidden></button></section><div class="garage-blast"></div>`;ui.append(root);
 const $=sel=>root.querySelector(sel), flash=$('.garage-blast'), cards=$('.garage-options'), retry=$('.garage-retry');
 const beacons=spots.map(()=>{const a=document.createElement('i');a.className='garage-beacon';a.innerHTML=spray;root.append(a);return a;});
 let clean=[...(state?.clean??[])], picks=[...(state?.picks??[])], clock=0, fx=0, anim=null, down=null, last=null, washDelay=0, age=0, ordinal=-1;
 const washMin=()=>values('wash.zones',7);
 const isWashing=()=>clean.length<washMin()&&picks.length===0;
 washed(isWashing()?clean:spots.map((_,i)=>i));picks.forEach((v,s)=>install(s,v));
 function sync(){
  const washing=isWashing(), done=picks.length===3&&!anim, stage=anim?.stage??picks.length;
  $('.garage-kicker').textContent=t('game.tag');$('.garage-title').textContent=t('game.title');$('.garage-small').textContent=t('game.proto');
  $('.garage-phase').textContent=t(washing?'game.wash':done?'game.done':anim?'game.install':['game.kit','game.wheels','game.wing'][stage]);
  $('.garage-help').textContent=washing?`${t('game.drag')} · ${t('game.space')}`:t(done?'game.end':'game.pick');
  const count=Math.round(Math.min(1,clean.length/washMin())*100);
  $('.garage-count').hidden=!washing;$('.garage-count span').textContent=`${count}%`;
  root.querySelectorAll('.garage-track i').forEach((e,i)=>e.style.setProperty('--amount',`${i===0?(washing?count:100):picks.length>=i?100:0}%`));
  retry.hidden=!done;retry.textContent=t('game.retry');cards.hidden=washing||done;cards.replaceChildren();
  if(!washing&&!done)PIC[stage].forEach((d,v)=>{const b=document.createElement('button');b.className=`hit${anim?.v===v?' chosen':''}`;b.type='button';b.disabled=!!anim;b.innerHTML=svg(d);const text=document.createElement('span');text.textContent=t(`game.${['k','w','s'][stage]}${v+1}`);b.append(text);b.onclick=()=>pick(v);cards.append(b);});
 }
 function pick(v){if(flow.state!=='playing'||isWashing()||anim||picks.length>=3)return;const stage=picks.length;picks.push(v);const item=install(stage,v);item.position.y=values('part.height',1.8);anim={stage,v,item,start:performance.now()};sync();}
 function again(){reset();clean=[];picks=[];anim=null;fx=0;down=null;last=null;ordinal=-1;sync();}
 retry.onclick=()=>flow.restart();const off=flow.on('restart',again), lang=onLanguage(sync);
 let pausedAt=0;
 const offPause=flow.on('paused',()=>{pausedAt=performance.now();});
 const offResume=flow.on('playing',()=>{if(anim&&pausedAt)anim.start+=performance.now()-pausedAt;pausedAt=0;});
 if(flow.state==='ready')flow.start();sync();
 const canvas=renderer.domElement, tmp=new T.Vector3();
 const drops=[];const dg=new T.SphereGeometry(.04,6,4),dm=new T.MeshBasicMaterial({color:'#74e5fc'});
 for(let i=0;i<65;i++){const o=mesh(scene,dg,dm);o.visible=false;drops.push({o,v:new T.Vector3(),life:0});}
 function burst(target){for(let i=0;i<11;i++){const d=drops.find(d=>!d.o.visible);if(!d)break;d.life=.22+Math.random()*.27;d.o.visible=true;d.o.position.copy(target);d.o.scale.setScalar(.5+Math.random());d.v.set((Math.random()-.5)*3.8,.7+Math.random()*2.5,(Math.random()-.5)*3.8);}}
 const screen=(v,r)=>{tmp.copy(v).project(camera);return [(tmp.x*.5+.5)*r.width,(-tmp.y*.5+.5)*r.height];};
 function hit(x,y,keyboard=false){
  if(!isWashing()||flow.state!=='playing')return;
  const r=canvas.getBoundingClientRect();let best=-1,dist=Infinity;
  for(let i=0;i<spots.length;i++){if(clean.includes(i))continue;const [sx,sy]=screen(spots[i],r),d=Math.hypot(sx-(x-r.left),sy-(y-r.top));if(d<dist){best=i;dist=d;}}
  if(best<0||(!keyboard&&dist>Math.max(28,r.width*values('wash.radius',.105))))return;
  burst(spots[best]);clean.push(best);washed(isWashing()?clean:spots.map((_,i)=>i));if(!isWashing())fx=.34;sync();
 }
 const abort=new AbortController(), signal=abort.signal;
 canvas.addEventListener('pointerdown',e=>{if(!isWashing()||e.button!==0)return;down=e.pointerId;last=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);},{signal});
 canvas.addEventListener('pointermove',e=>{if(down!==e.pointerId||!last)return;const [x,y]=last,d=Math.hypot(e.clientX-x,e.clientY-y);if(d<8)return;for(let i=1,n=Math.min(13,Math.ceil(d/16));i<=n;i++)hit(T.MathUtils.lerp(x,e.clientX,i/n),T.MathUtils.lerp(y,e.clientY,i/n));last=[e.clientX,e.clientY];},{signal});
 for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{if(down===e.pointerId){down=null;last=null;}},{signal});
 window.addEventListener('keydown',e=>{if(e.code==='Space'&&isWashing()&&e.target===document.body){e.preventDefault();if(washDelay<=0){hit(0,0,true);washDelay=.105;}}if(!e.repeat&&['Digit1','Digit2','Digit3'].includes(e.code))pick(Number(e.code.slice(-1))-1);},{signal});
 function update(dt){
  age+=dt;clock+=dt*values('camera.speed',.65);washDelay-=dt;
  const a=.67+Math.sin(clock)*.17, dist=Math.max(6.65,5.65/Math.min(camera.aspect,1.0));camera.fov=44;camera.updateProjectionMatrix();
  camera.position.set(Math.sin(a)*dist,2.5+dist*.22,-Math.cos(a)*dist);camera.lookAt(0,.98,0);camera.updateMatrixWorld();
  fill.intensity=2.5+Math.sin(age*1.45)*.36;
  const rect=canvas.getBoundingClientRect();
  let n=0;for(let i=0;i<beacons.length;i++){const b=beacons[i];b.hidden=!isWashing()||clean.includes(i)||n>=3;if(b.hidden)continue;n++;const [x,y]=screen(spots[i],rect);b.style.transform=`translate(${x}px,${y-24+Math.sin(age*4+i)*4}px) scale(${1+Math.sin(age*4+i)*.05})`;}
  if(anim){const d=values('part.duration',.72), u=Math.min(1,(performance.now()-anim.start)/1000/d);anim.item.position.y=values('part.height',1.8)*(1-u*u*u);if(u>=1){fx=.42;anim=null;sync();}}
  fx=Math.max(0,fx-dt);flash.style.opacity=String(fx*2.1*values('part.flash',.75));
  for(const d of drops)if(d.o.visible){d.life-=dt;if(d.life<=0){d.o.visible=false;continue;}d.v.y-=9*dt;d.o.position.addScaledVector(d.v,dt);}
  const progress=isWashing()?`${clean.length}/${washMin()}`:`${picks.length}/3`;if(ordinal!==progress){ordinal=progress;tuning.report('progress',progress);}
 }
 update(0);
 return {update,save:()=>({clean,picks}),dispose(){abort.abort();off();offPause();offResume();lang?.();root.remove();}};
}
