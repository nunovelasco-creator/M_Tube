'use strict';
// Accept only documented media switch values and only while our session owns audio.
// A neutral event arms the switch; the press edge changes track once, not release.
function createWheel(o){
 let pressed=null,armed=false,lastAt=0,lastDir=0;
 const now=o.clock||Date.now;
 function trace(c,l){if(o.log)try{o.log(c,l||'INFO');}catch(e){}}
 function reset(){pressed=null;armed=false;lastAt=0;lastDir=0;}
 function event(v){
  const n=v&&typeof v==='object'?v.operationPushButtonAudioAutomaticTuningSteeringWheel:v;
  if(n===3||n==='SIGNAL_UNBEFUELLT')return;
  const dir=n===1||n==='SUCHLAUF_ABWAERTS_MENUE_SKIP_LINKS'?-1:n===2||n==='SUCHLAUF_AUFWAERTS_MENUE_SKIP_RECHTS'?1:0;
  if(n===0||n==='NICHT_BETAETIGT'||n==='NICHT_GEDRUECKT'||n==='KEINE_BETAETIGUNG'){
   if(pressed)trace('WHEEL_RELEASE');pressed=null;armed=true;return;
  }
  if(!dir){trace('WHEEL_UNKNOWN','ERROR');reset();return;}
  if(!armed){trace('WHEEL_NOT_ARMED');return;}
  if(pressed!==null)return;
  pressed=dir;
  if(o.owns()!==true){trace('WHEEL_NO_FOCUS','ERROR');return;}
  const t=now();if(lastDir===dir&&t-lastAt<250)return;lastAt=t;lastDir=dir;
  trace(dir===1?'WHEEL_NEXT':'WHEEL_PREVIOUS');
  try{Promise.resolve(o.step(dir)).then(ok=>trace(ok===false?'WHEEL_STEP_UNAVAILABLE':'WHEEL_STEP_OK'),()=>trace('WHEEL_STEP_UNAVAILABLE','ERROR'));}catch(e){trace('WHEEL_STEP_UNAVAILABLE','ERROR');}
 }
 return {event,reset};
}
module.exports={createWheel};
