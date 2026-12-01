import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {createHero} from '../src/entities/car';
import {makeDirtTextures,createSurfaceDirt} from '../src/stages/wash/surface-dirt';
import {createViewWash} from '../src/stages/wash/view-wash';
import {createWashFx} from '../src/stages/wash/wash-fx';
import {createWashMeter} from '../src/ui/wash-meter';
import {makeGarage} from '../src/entities/garage';
import {createTunePanel} from '../src/stages/tune/tune-panel';
import {createAudio} from '../src/audio/audio';
import {createFinale} from '../src/stages/finale/finale';
const get=id=>document.getElementById(id);
const ENOUGH=.90;
async function start(){
 const r=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
 r.setPixelRatio(Math.min(devicePixelRatio,1.65));r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.06;
 document.body.prepend(r.domElement);const canvas=r.domElement;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(40,1,.08,80);scene.background=new T.Color('#263747');
 const pmrem=new T.PMREMGenerator(r),room=new RoomEnvironment(),env=pmrem.fromScene(room,.04);room.dispose();pmrem.dispose();scene.environment=env.texture;scene.environmentIntensity=.78;
 const hemi=new T.HemisphereLight('#daefff','#283442',1.35);scene.add(hemi);
 const key=new T.DirectionalLight('#ffdaab',3.0),rim=new T.DirectionalLight('#5edcff',2.6);key.position.set(-3,7,-6);rim.position.set(4,2,4);scene.add(key,rim);
 const garage=makeGarage(scene);
 const {car,body,install,onMount,restore,roll}=await createHero(scene);
 const paint=makeDirtTextures(),dirt=createSurfaceDirt({renderer:r,mesh:body,uvChannel:'uv1',atlasPad:1.4,allowSubtexel:true,...paint});
 const wash=createViewWash(r,body,car,dirt),fx=createWashFx(scene,camera,{jet:get('jet'),water:get('water'),spray:get('spray'),core:get('core'),flow:get('flow'),sparks:get('sparks'),shine:get('shine')});
 const target=new T.Vector3(0,.86,0),look=new T.Vector3().copy(target),startArm=new T.Vector3(4.3,4,-5.8).sub(target).normalize(),up=new T.Vector3(0,1,0);
 const tracker=get('tracker'),turn=get('turn'),meter=createWashMeter(tracker);
 const idleStart=performance.now();
 let phase='idle',side=0,angle=0,zoom=1,turnAt=0,baseline=0,display=0,lastRead=0,needsRead=false,edited=false,lastScore=0,cleanAt=0,intro=null,firstTap=null;
 let tunePose=null;
 const host=document.querySelector('main'),sound=createAudio();
 window.addEventListener('pointerdown',sound.unlock,{passive:true,capture:true});window.addEventListener('keydown',sound.unlock,{passive:true});
 const finale=createFinale({scene,camera,car,roll,garage,key,rim,hemi,audio:sound,host,onEnd:()=>{phase='cta';}});
 const tune=createTunePanel(host,{install,onMount:i=>{onMount(i);sound.snd('drop_place',.62,.95+i*.038);},onChoose:()=>sound.snd('ui_click',.44),onStage:i=>{const az=Math.atan2(startArm.x,-startArm.z),pose=[{a:az-.23,z:.84,y:.64,f:-.48},{a:az+Math.PI/2,z:1.015,y:.80,f:0},{a:Math.PI,z:1,y:.86,f:0}][i];
   tunePose={from:angle,to:pose.a,d:T.MathUtils.euclideanModulo(pose.a-angle+Math.PI,2*Math.PI)-Math.PI,zoom,look:look.clone(),pose,start:performance.now()};},onFinished:()=>{phase='launch';finale.start(performance.now(),look);}});
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 function view(){const d=Math.max(7.2,6.75/Math.min(camera.aspect,1))*zoom;camera.position.copy(startArm).applyAxisAngle(up,angle).multiplyScalar(d).add(look);camera.lookAt(look);camera.updateMatrixWorld();}
 function resize(){const w=innerWidth,h=innerHeight;r.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();if(phase!=='launch'&&phase!=='cta')view();if(phase==='front'||phase==='back')needsRead=true;}
 resize();addEventListener('resize',resize);
 function setProgress(v){display=v;meter.set(v,!reduced.matches);}
 const canWash=()=>phase==='front'||phase==='back';
 let active=null,prevScreen=null,prevHit=null,queue=[],impact=null;
 const ndc=new T.Vector2(),ray=new T.Raycaster(),radius=.57,hardness=.69;
 function rayHit(x,y){const b=canvas.getBoundingClientRect();ndc.set((x-b.left)/b.width*2-1,1-(y-b.top)/b.height*2);ray.setFromCamera(ndc,camera);return ray.intersectObject(body,false)[0];}
 function stage(x,y){const hit=rayHit(x,y);if(!hit){prevHit=impact=null;return;}
  impact=hit.point;const at=body.worldToLocal(hit.point.clone());
  if(prevHit){const d=prevHit.distanceTo(at);if(d<radius*1.4){const n=Math.max(1,Math.ceil(d/(radius*.23)));for(let i=1;i<n;i++)queue.push(prevHit.clone().lerp(at,i/n));}}
  queue.push(at);prevHit=at;}
 function push(e){const x=e.clientX,y=e.clientY;
  if(phase==='intro'){prevScreen=[x,y];return;}
  if(prevScreen){const dx=x-prevScreen[0],dy=y-prevScreen[1],n=Math.min(64,Math.max(1,Math.ceil(Math.hypot(dx,dy)/7)));for(let i=1;i<=n;i++)stage(prevScreen[0]+dx*i/n,prevScreen[1]+dy*i/n);}
  else stage(x,y);prevScreen=[x,y];}
 function finishStroke(){active=prevScreen=prevHit=impact=null;needsRead=true;sound.hose(false);}
 function activate(){if(phase!=='idle')return;intro={angle,zoom,at:performance.now()};phase='intro';tracker.hidden=false;
  if(!reduced.matches)tracker.animate([{opacity:0,scale:.84},{opacity:1,scale:1.035,offset:.70},{opacity:1,scale:1}],{duration:385,easing:'ease-out'});}
 canvas.addEventListener('pointerdown',e=>{if((!canWash()&&phase!=='idle'&&phase!=='intro')||active!==null||e.button!==0)return;activate();firstTap=null;active=e.pointerId;prevScreen=prevHit=impact=null;canvas.setPointerCapture(active);push(e);});
 window.addEventListener('keydown',e=>{if(phase==='idle'&&!e.repeat&&(e.code==='Space'||e.code==='Enter')){e.preventDefault();activate();}});
 window.addEventListener('pointermove',e=>{if(e.pointerId===active){if(e.pointerType==='mouse'&&!(e.buttons&1)){finishStroke();return;}const samples=e.getCoalescedEvents?.();if(samples?.length)for(const p of samples)push(p);if(!prevScreen||prevScreen[0]!==e.clientX||prevScreen[1]!==e.clientY)push(e);}});
 for(const event of ['pointerup','pointercancel'])window.addEventListener(event,e=>{if(e.pointerId===active){if(event==='pointerup'){if(phase==='intro')firstTap=[e.clientX,e.clientY];else if(prevScreen&&(prevScreen[0]!==e.clientX||prevScreen[1]!==e.clientY))push(e);}else firstTap=null;finishStroke();}});
 window.addEventListener('blur',()=>{if(active!==null)finishStroke();});
 function readScore(){if(!canWash())return lastScore;lastScore=wash.measure(camera);
  if(lastScore>=ENOUGH){finishStroke();queue=[];wash.sweep(camera);if(side===0){phase='turn';setProgress(50);turn.hidden=false;sound.snd('ui_confirm',.48);}else{phase='done';cleanAt=performance.now();dirt.finish();setProgress(100);fx.celebration();sound.snd('sparkle',.66);canvas.dispatchEvent(new CustomEvent('dirtcomplete',{detail:{clean:1},bubbles:true}));}}
  else {const relative=Math.max(0,lastScore-baseline)/Math.max(.001,ENOUGH-baseline);setProgress(Math.max(display,50*side+Math.min(49,Math.floor(relative*50))));}
  return lastScore;
 }
 turn.addEventListener('click',()=>{if(phase!=='turn')return;turn.hidden=true;phase='turning';turnAt=performance.now();sound.snd('whoosh',.52,.88);});
 function frame(time){
  if(phase==='idle'&&!reduced.matches){const t=(time-idleStart)/1000;angle=.51*Math.sin(t*.67);zoom=1+.071*Math.sin(t*.67)**2;view();}
  if(phase==='intro'){
   const t=T.MathUtils.clamp((time-intro.at)/(reduced.matches?1:470),0,1),e=t*t*(3-2*t);
   angle=intro.angle*(1-e);zoom=T.MathUtils.lerp(intro.zoom,1,e);view();
   if(t===1){phase='front';const first=active!==null?prevScreen:firstTap;firstTap=null;prevHit=null;
    if(first){stage(...first);if(active===null)impact=null;}needsRead=true;}
  }
  if(phase==='turning'){
   const t=T.MathUtils.clamp((time-turnAt)/(reduced.matches?460:1140),0,1),e=t*t*(3-2*t);angle=Math.PI*e;
   const pull=t<.78?.255*Math.pow(Math.sin(Math.PI*t/.78),1.24):0;
   const q=T.MathUtils.clamp((t-.75)/.25,0,1),bump=-.088*Math.sin(q*Math.PI*2.15)*(1-q)*(1-q*.27);
   zoom=reduced.matches||t===1?1:1+pull+bump;view();
   if(t===1){side=1;phase='back';baseline=wash.measure(camera);lastScore=baseline;lastRead=time;setProgress(50);if(baseline>=ENOUGH)readScore();}}
  if(phase==='done'){const p=T.MathUtils.clamp((time-cleanAt)/640,0,1);if(p<1||!body.userData.restored){restore(p*p*(3-2*p));body.userData.restored=p===1;}
   if(time-cleanAt>1830){tracker.hidden=true;phase='tune';tune.start();}}
  if(phase==='tune'&&tunePose){const k=T.MathUtils.clamp((time-tunePose.start)/(reduced.matches?180:720),0,1),e=k*k*(3-2*k),p=tunePose.pose;
   angle=k===1?tunePose.to:tunePose.from+tunePose.d*e;zoom=T.MathUtils.lerp(tunePose.zoom,p.z,e);
   look.set(0,T.MathUtils.lerp(tunePose.look.y,p.y,e),T.MathUtils.lerp(tunePose.look.z,p.f,e));view();if(k===1)tunePose=null;}
  tune.update(time);
  if(canWash()&&queue.length){dirt.dab(queue,radius,hardness);queue=[];edited=true;}
  if(canWash()&&(needsRead||(edited&&time-lastRead>330))){needsRead=false;edited=false;lastRead=time;readScore();}
  sound.hose(canWash()&&active!==null);
  const washerVisible=canWash()||phase==='idle'||phase==='intro';
  fx.frame(time,washerVisible,impact,canWash()&&active!==null,prevScreen,washerVisible&&active===null);
  finale.update(time);
  r.render(scene,camera);fx.render(r);requestAnimationFrame(frame);
 }
 fx.frame(performance.now(),true,null,false,null,true);r.render(scene,camera);fx.render(r);requestAnimationFrame(frame);
 // Only attached in the isolated browser test; avoids a debug control in the ad.
 if(new URLSearchParams(location.search).has('verify'))window.washDemo={
  state:()=>({phase,side,angle,zoom,visible:display,raw:lastScore,camera:camera.position.toArray(),button:!turn.hidden,progressVisible:!tracker.hidden,tuneStage:tune.stage,look:look.toArray(),fx:!get('jet').hasAttribute('hidden'),...fx.state()}),
  finale:()=>({...finale.state(),audio:sound.ready()}),score:()=>readScore(),seam:i=>dirt.atlas.seams[i],sample:u=>dirt.sampleUV(u),
  paintView:(stride=34,keep=()=>true)=>{const list=[];for(let y=0;y<innerHeight;y+=stride)for(let x=0;x<innerWidth;x+=stride)if(keep(x,y)){const h=rayHit(x,y);if(h)list.push(body.worldToLocal(h.point));}dirt.dab(list,radius,hardness);return readScore();},
 };
}
start().catch(e=>{const box=get('error');box.textContent='Не удалось открыть мойку: '+e.message;box.hidden=false;console.error(e);});
