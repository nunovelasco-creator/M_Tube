'use strict';
// Optional media input only. Never used to authorize playback or to control another source.
function createWheel(o){
 let pressed=null,armed=false;
 function trace(c,l){if(o.log)try{o.log(c,l||'INFO');}catch(e){}}
 function reset(){pressed=null;armed=false;}
 function event(v){
  const n=v&&typeof v==='object'?v.operationPushButtonAudioAutomaticTuningSteeringWheel:v;
  if(n===3||n==='SIGNAL_UNBEFUELLT')return;
  const dir=n===1||n==='SUCHLAUF_ABWAERTS_MENUE_SKIP_LINKS'?-1:n===2||n==='SUCHLAUF_AUFWAERTS_MENUE_SKIP_RECHTS'?1:0;
  // A fresh release is needed before accepting a press, including after connecting.
  if(n===0||n==='NICHT_BETAETIGT'||n==='NICHT_GEDRUECKT'||n==='KEINE_BETAETIGUNG'){
   const d=pressed;pressed=null;armed=true;if(!d)return;trace('WHEEL_RELEASE');
   if(o.owns()===true)Promise.resolve(o.step(d)).then(ok=>trace(ok===false?'WHEEL_STEP_UNAVAILABLE':'WHEEL_STEP_OK'),()=>trace('WHEEL_STEP_UNAVAILABLE','ERROR'));else trace('WHEEL_NO_FOCUS','ERROR');
   return;
  }
  if(!dir){trace('WHEEL_UNKNOWN','ERROR');reset();return;}
  if(!armed){trace('WHEEL_NOT_ARMED');pressed=null;return;}
  if(o.owns()!==true){trace('WHEEL_NO_FOCUS','ERROR');pressed=null;return;}
  if(!pressed){pressed=dir;trace(dir===1?'WHEEL_NEXT':'WHEEL_PREVIOUS');}
 }
 return {event:event,reset:reset};
}
module.exports={createWheel:createWheel};
