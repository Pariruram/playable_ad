import {play} from './sfx_synth.js';
import presets from './synth_presets.json';
export function createDriveAudio(){
 let context=null,main=null,jet=null,gate=null,engine=null,sub=null;
 const bus=volume=>{const a=context.createGain();a.gain.value=volume;a.connect(main);return a;};
 let engineBus;
 function unlock(){if(!context){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
  try{context=new AC();main=context.createGain();main.gain.value=.76;main.connect(context.destination);engineBus=bus(.68);}catch{context=null;return;}}
  if(context.state==='suspended')context.resume().catch(()=>{});}
 function snd(id,volume=.42,rate=1,to=main){if(!context||context.state!=='running')return null;return play(context,to,presets[id],{gain:volume,rate});}
 function stop(source){try{source?.stop();}catch{}}
 function hose(on){if(on){if(!jet){snd('spray',.39,1.21);jet=snd('rain_loop',.19,1.77);}}else{stop(jet);jet=null;}}
 function rev(t,v){if(!engine){engine=snd('engine_small_loop',.88,.69,engineBus);sub=snd('engine_small_loop',.37,.47,engineBus);}
  if(!engine)return;const up=t<1.08?.64+.57*Math.pow(Math.sin(t/1.08*Math.PI),2):.90+Math.min(.94,v/25),shift=t>1.9?.075*Math.sin(t*7):0;
  engine.playbackRate.setTargetAtTime(up+shift,context.currentTime,.045);sub?.playbackRate.setTargetAtTime(.64*(up+shift),context.currentTime,.048);}
 function garage(on){if(on&&!gate)gate=snd('conveyor_loop',.23,.81);else if(!on){stop(gate);gate=null;}}
 function end(){if(context&&engine){engineBus.gain.setTargetAtTime(.0001,context.currentTime,.15);try{engine.stop(context.currentTime+.66);sub?.stop(context.currentTime+.66);}catch{}}garage(false);}
 function cruise(){if(context&&engineBus)engineBus.gain.setTargetAtTime(.26,context.currentTime,.35);garage(false);}
 return {unlock,hose,garage,rev,end,cruise,snd,ready:()=>context?.state??'none'};
}
