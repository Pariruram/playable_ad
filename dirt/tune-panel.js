import './tune-panel.css';
import {partArt} from './part-art.js';

const choices=[['Обвес',['Уличный','Трековый','Ралли']],['Диски',['Турбина','Звезда','Классика']],['Спойлер',['Утиный хвост','GT-крыло','Двойное крыло']]];
export function createTunePanel(host,{install,onFinished,onMount=()=>{},onStage=()=>{},onChoose=()=>{}}){
 let stage=0,anim=null,enabled=false,done=false;
 const section=document.createElement('section');section.className='ad-tune';section.hidden=true;
 section.innerHTML='<div class="ad-tune-counter" aria-hidden="true"></div><h2 class="ad-tune-title"></h2><div class="ad-tune-choices"></div>';
 const title=section.querySelector('.ad-tune-title'),cards=section.querySelector('.ad-tune-choices'),counter=section.querySelector('.ad-tune-counter');
 counter.innerHTML=[0,1,2].map((s)=>`<i class="ad-step">${partArt(s,1)}</i>`).join('<b></b>');
 const flash=document.createElement('i');flash.className='ad-tune-flash';flash.setAttribute('aria-hidden','true');host.append(section,flash);
 function redraw(chosen=-1){const [name,labels]=choices[stage];title.textContent=name;
  counter.querySelectorAll('i').forEach((e,i)=>{e.classList.toggle('active',i<=stage);e.classList.toggle('current',i===stage);});
  counter.querySelectorAll('b').forEach((e,i)=>e.classList.toggle('active',i<stage));cards.replaceChildren();
  labels.forEach((label,i)=>{const b=document.createElement('button');b.type='button';b.disabled=!!anim;b.dataset.variant=i;b.innerHTML=partArt(stage,i);const name=document.createElement('span');name.textContent=label;b.append(name);if(chosen===i)b.classList.add('chosen');b.onclick=()=>pick(i);cards.append(b);});}
 function pick(i){if(!enabled||done||anim||i<0||i>2)return;const part=install(stage,i);if(!part)return;onChoose(stage,i);
  const lift=1.55;part.position.y+=lift;anim={part,original:part.position.y-lift,start:performance.now(),lift,index:i};redraw(i);}
 function start(){if(enabled||done)return;enabled=true;section.hidden=false;onStage(stage);redraw();}
 function update(now){if(!anim)return;const t=Math.min(1,(now-anim.start)/690),spring=t<.77?1-(t/.77)**2.3:-.10*Math.sin(Math.PI*(t-.77)/.23);
  anim.part.position.y=anim.original+anim.lift*spring;
  if(t===1){anim.part.position.y=anim.original;anim=null;onMount(stage);flash.animate([{opacity:.6},{opacity:0}],{duration:390,easing:'ease-out'});
   if(++stage===choices.length){done=true;enabled=false;section.hidden=true;onFinished();}else{onStage(stage);redraw();}}}
 window.addEventListener('keydown',e=>{if(!e.repeat&&/^Digit[123]$/.test(e.code))pick(Number(e.code.slice(-1))-1);});
 return {start,update,get stage(){return stage;},get active(){return enabled;}};
}
