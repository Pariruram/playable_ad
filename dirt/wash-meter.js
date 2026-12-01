import './wash-meter.css';

const point=(r,a)=>[60+r*Math.sin(a),60-r*Math.cos(a)];
const arc=(r,a,len)=>{const p=point(r,a),q=point(r,a+len);return `M${p.join(' ')}A${r} ${r} 0 ${len>Math.PI?1:0} 1 ${q.join(' ')}`;};
const rand=i=>{const a=Math.sin(i*93.719+21.4)*41815.43;return a-Math.floor(a);};
const sparkle=(x,y,s,o=1)=>`<use href="#wm-star" x="${x}" y="${y}" transform="translate(${x} ${y}) scale(${s}) translate(${-x} ${-y})" opacity="${o}"/>`;

export function createWashMeter(root){
 const marks=Array.from({length:52},(_,i)=>{const a=i*Math.PI/26,p=point(34.6,a),q=point(i%4===0?32.1:33.6,a);return `M${p.join(' ')}L${q.join(' ')}`;}).join('');
 const traces=Array.from({length:13},(_,i)=>`<path d="${arc(24+(i%4)*3.05,i*.89,.29+rand(i)*1.14)}" stroke-width="${i%3===0?1.35:.44}" opacity="${.31+rand(i+120)*.62}"/>`).join('');
 const bubbles=Array.from({length:55},(_,i)=>{const a=(i+.33)*Math.PI*2/55,p=point(41.7+rand(i)*8,a),r=.32+rand(i+31)**2*1.24;return `<circle cx="${p[0]}" cy="${p[1]}" r="${r}" opacity="${.18+rand(i+50)*.69}"/>`;}).join('');
 function bubble(i,x,y,r,crest=false){const life=(crest?1.07:.87)+rand(i+34)*.65;
  return `<g transform="translate(${x} ${y})"><g class="wm-bubble${crest?' wm-crest-bubble':''}" style="--drift:${(rand(i+45)-.48)*(crest?9:7)}px;--life:${life}s;--wait:${-rand(i+54)*life}s"><circle r="${r}"/><circle cx="${-r*.25}" cy="${-r*.30}" r="${r*.28}" fill="#f2ffff" stroke="none"/></g></g>`;}
 const swimmers=Array.from({length:27},(_,i)=>{const a=(i+.51)*Math.PI*2/27,[x,y]=point(43+rand(i+92)*5.2,a);return bubble(i,x,y,1.08+rand(i+212)*1.22);}).join('');
 const crest=Array.from({length:7},(_,i)=>{const a=-.54+i*.176,[x,y]=point(47.1+rand(i+425)*2.6,a);return bubble(i+90,x,y,1.28+rand(i+260)*1.40,true);}).join('');
 const droplets=Array.from({length:8},(_,i)=>`<g class="wm-drop" opacity="0"><path d="M0-3.05C.7-1.9 1.54-.94 1.54.18A1.54 1.54 0 0 1-1.54.18C-1.54-.94-.66-1.9 0-3.05Z" fill="url(#wm-drops)" stroke="#b8fcff" stroke-width=".22"/><circle cx="-.44" cy="-.36" r=".35" fill="#e6ffff"/></g>`).join('');
 const mist=Array.from({length:23},(_,i)=>{const p=point(52+rand(i+44)*6,rand(i+78)*Math.PI*2);return `<circle cx="${p[0]}" cy="${p[1]}" r="${.19+rand(i+101)**3*.69}" opacity="${.13+rand(i+360)*.55}"/>`;}).join('');
 root.innerHTML=`<svg viewBox="0 0 120 120" aria-hidden="true"><defs>
  <radialGradient id="wm-face" cx="30%" cy="22%" r="83%"><stop stop-color="#42677d"/><stop offset=".47" stop-color="#243e50"/><stop offset=".79" stop-color="#142738"/><stop offset="1" stop-color="#0e1c2d"/></radialGradient>
  <linearGradient id="wm-edge" x1="0%" y1="0%" x2="90%" y2="100%"><stop stop-color="#e0fbff"/><stop offset=".21" stop-color="#53798b"/><stop offset=".52" stop-color="#142d45"/><stop offset=".78" stop-color="#83bcca"/><stop offset="1" stop-color="#24394e"/></linearGradient>
  <linearGradient id="wm-glass" x2="16%" y2="100%"><stop stop-color="#bafaff" stop-opacity=".69"/><stop offset=".19" stop-color="#4ee1f6" stop-opacity=".3"/><stop offset=".45" stop-color="#113b50" stop-opacity=".86"/><stop offset=".74" stop-color="#29d8ef" stop-opacity=".34"/><stop offset="1" stop-color="#7dffff" stop-opacity=".71"/></linearGradient>
  <radialGradient id="wm-blue"><stop offset=".57" stop-color="#0079ac"/><stop offset=".73" stop-color="#3eedff"/><stop offset=".84" stop-color="#12bacf"/><stop offset=".94" stop-color="#7df4ff"/><stop offset="1" stop-color="#e5ffff"/></radialGradient>
  <linearGradient id="wm-wave" x2="0%" y2="100%"><stop stop-color="#f1ffff"/><stop offset=".39" stop-color="#87faff"/><stop offset="1" stop-color="#00aad3" stop-opacity=".2"/></linearGradient>
  <linearGradient id="wm-reflection" x2="95%" y2="100%"><stop stop-color="#cffaff" stop-opacity=".38"/><stop offset=".74" stop-color="#8ffaff" stop-opacity=".03"/><stop offset="1" stop-color="#8ffaff" stop-opacity="0"/></linearGradient>
  <radialGradient id="wm-drops" cx="32%" cy="27%" r="77%"><stop stop-color="#e7ffff" stop-opacity=".65"/><stop offset=".45" stop-color="#64eeff" stop-opacity=".09"/><stop offset=".82" stop-color="#27ccef" stop-opacity=".38"/><stop offset="1" stop-color="#c0ffff" stop-opacity=".85"/></radialGradient>
  <radialGradient id="wm-lively" cx="31%" cy="25%" r="76%"><stop stop-color="#eaffff" stop-opacity=".92"/><stop offset=".43" stop-color="#61e7ff" stop-opacity=".4"/><stop offset=".81" stop-color="#06c9e8" stop-opacity=".52"/><stop offset="1" stop-color="#b8ffff" stop-opacity=".96"/></radialGradient>
  <clipPath id="wm-water-track"><path fill-rule="evenodd" clip-rule="evenodd" d="M60 10a50 50 0 1 1 0 100a50 50 0 1 1 0-100ZM60 20a40 40 0 1 1 0 80a40 40 0 1 1 0-80Z"/></clipPath>
  <path id="wm-star" d="M0-5Q.9-.85 4.6 0Q.85.73 0 5Q-.85.8-4.6 0Q-.8-.75 0-5Z" fill="#e7ffff"/>
 </defs>
 <circle cx="60" cy="61.5" r="49.7" fill="#071993" fill-opacity=".1" class="wm-shadow"/>
 <circle cx="60" cy="60" r="54.25" fill="none" stroke="#60f1ff" opacity=".45" stroke-width=".66" class="wm-halo"/>
 <circle cx="60" cy="60" r="49.45" fill="#13374a" stroke="#95faff" stroke-opacity=".7" stroke-width=".88"/>
 <circle cx="60" cy="60" r="45.2" fill="none" stroke="url(#wm-glass)" stroke-width="8.2"/>
 <circle cx="60" cy="60" r="47.9" fill="none" stroke="#59ddeb" opacity=".52" stroke-width=".46"/>
 <path d="${arc(48.6,4.76,1.25)}" stroke="#c9ffff" opacity=".84" stroke-width=".75" fill="none" stroke-linecap="round"/><path d="${arc(48.7,1.61,2.25)}" stroke="#37f1ff" opacity=".44" stroke-width=".79" fill="none"/>
 <g class="wm-fill" id="wm-fill" fill="none" stroke-linecap="butt" transform="rotate(-90 60 60)">
 <circle cx="60" cy="60" r="45.15" stroke="#1df1ff" stroke-width="8.7" opacity=".78" pathLength="100" class="wm-dash wm-aura"/>
 <circle cx="60" cy="60" r="45.15" stroke="url(#wm-blue)" stroke-width="8.5" pathLength="100" class="wm-dash"/>
 <circle cx="60" cy="60" r="47.9" stroke="#d2ffff" stroke-width=".68" opacity=".91" pathLength="100" class="wm-dash"/>
 <circle cx="60" cy="60" r="43" stroke="#69f8ff" stroke-width=".63" opacity=".78" pathLength="100" class="wm-dash"/></g>
 <g fill="url(#wm-drops)" stroke="#a4f7ff" stroke-width=".22">${bubbles}</g>
 <g clip-path="url(#wm-water-track)" fill="url(#wm-lively)" stroke="#bafaff" stroke-width=".43">${swimmers}</g>
 <g class="wm-crest" fill="url(#wm-lively)" stroke="#c9ffff" stroke-width=".49">${crest}</g>
 <g fill="#b2ffff" class="wm-mist">${mist}${sparkle(10,51,.65,.86)}${sparkle(113,81,.72,.92)}${sparkle(89,104,.48,.68)}${sparkle(28,19,.45,.78)}</g>
 <circle cx="60" cy="60" r="40.05" fill="#0a222e" stroke="#8cefff" stroke-opacity=".68" stroke-width=".9"/>
 <circle cx="60" cy="60" r="37.85" fill="url(#wm-face)" stroke="url(#wm-edge)" stroke-width="1.35"/>
 <circle cx="60" cy="60" r="35.4" fill="none" stroke="#536e83" stroke-width=".33" opacity=".88"/>
 <path d="${marks}" stroke="#78a3b4" opacity=".3" stroke-width=".49"/>
 <g fill="none" stroke="#7f9fae" opacity=".53">${traces}</g>
 <path d="M26.5 43.4A37.2 37.2 0 0 1 85.2 32.5L46 80.5Z" fill="url(#wm-reflection)" opacity=".63"/>
 <g id="wm-splash" visibility="hidden"><g fill="url(#wm-wave)" class="wm-wave">
 <path d="M50 14C54 13 53 10 55 9C58 5.6 59 11.7 61 12.1C63 12.6 62.7 8.4 65 9.2C68 9.5 67.6 13.4 66.2 15.7C64.9 18 63.2 19 61 19.7L55 17.2Z" stroke="#c1ffff" stroke-width=".48"/>
 <path d="M65 8.6Q69.7 3.3 70.4 4.5Q70.6 5.5 65 8.6ZM60 7Q61.5 .3 62.6 .9Q63.6 1.6 60 7ZM70 12.5Q76.1 10.6 76.1 11.7Q76 12.9 70 12.5Z"/>
 <circle cx="55" cy="5.8" r="1.13" stroke="#bfffff" stroke-width=".23" fill="url(#wm-drops)"/><circle cx="72.4" cy="7.9" r=".76"/><circle cx="58.7" cy="14.2" r="1" fill="url(#wm-drops)"/><circle cx="64.6" cy="14" r=".75" fill="url(#wm-drops)"/>
 </g></g><g id="wm-droplets">${droplets}</g></svg>
 <output aria-hidden="true"><span id="percent">0</span><small>%</small></output>`;
 const fill=root.querySelector('#wm-fill'),dashes=fill.querySelectorAll('.wm-dash'),splash=root.querySelector('#wm-splash'),text=root.querySelector('#percent');
 const dropPool=[...root.querySelectorAll('.wm-drop')];let shown=0,value=0,frame=0,pop,dropSlot=0;
 function splashDrops(progress,gain){const a=progress*Math.PI*2/100,[x,y]=point(47.3,a),count=gain>12?5:3;
  for(let i=0;i<count;i++){const el=dropPool[(dropSlot++)%dropPool.length];el.getAnimations().forEach(v=>v.cancel());
   const scatter=(i/(count-1)-.43)*1.46+(Math.random()-.5)*.38,heading=a+scatter,dx=Math.sin(heading)*(8+Math.random()*11),dy=-Math.cos(heading)*(8+Math.random()*11),s=.48+Math.random()*.49;
   const pose=(k,fall,rot,scale)=>`translate(${x+dx*k}px,${y+dy*k+fall}px) rotate(${rot}rad) scale(${scale})`;
   el.animate([{transform:pose(0,0,heading,.36*s),opacity:0},{transform:pose(.38,0,heading,s),opacity:1,offset:.23},{transform:pose(.77,1,heading+.16,s),opacity:.81,offset:.53},{transform:pose(1,8,heading+.82,s*.61),opacity:0}],{duration:400+Math.random()*210,delay:i*19,easing:'cubic-bezier(.16,.62,.38,1)'});}}

 function render(v){shown=v;fill.style.visibility=v>0?'visible':'hidden';for(const dash of dashes)dash.setAttribute('stroke-dasharray',`${Math.min(v,100)} 100`);
  splash.setAttribute('visibility',v>.15&&v<99.7?'visible':'hidden');splash.setAttribute('transform',`rotate(${v*3.6} 60 60)`);}
 function set(v,motion=true){if(v===value)return;const gain=v-value;value=v;text.textContent=v;root.setAttribute('aria-valuenow',v);root.dataset.full=String(v===100);root.dataset.three=String(v>=100);cancelAnimationFrame(frame);
  if(!motion){pop?.cancel();render(v);return;}
  const from=shown,start=performance.now();let burst=false;function step(now){const t=Math.min(1,Math.max(0,(now-start)/290));render(from+(v-from)*(1-(1-t)**3));if(!burst&&gain>0&&t>=.53){burst=true;splashDrops(shown,gain);}if(t<1)frame=requestAnimationFrame(step);}frame=requestAnimationFrame(step);
  if(gain>0){pop?.cancel();pop=root.animate([{scale:1},{scale:1+Math.min(.104,.043+gain*.004),offset:.25},{scale:.991,offset:.69},{scale:1}],{duration:350,easing:'cubic-bezier(.22,.72,.4,1)'});}}
 render(0);return {set};
}
