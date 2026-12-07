'use strict';
// Confirm a media-button tap on release; accept the first tap without
// a preceding neutral notification. Only the currently owned audio can skip.
function createWheel(o){
 let pressed=null,lastDirection=0,lastAt=0;
 const now=o.clock||Date.now;
 function trace(c,l){if(o.log)try{o.log(c,l||'INFO');}catch(e){}}
 function reset(){pressed=null;lastDirection=0;lastAt=0;}
 function owns(){try{return o.owns()===true;}catch(e){return false;}}
 function event(v){
  const n=v&&typeof v==='object'?v.operationPushButtonAudioAutomaticTuningSteeringWheel:v;
  if(n===3||n==='3'||n==='SIGNAL_UNBEFUELLT')return;
  const dir=n===1||n==='1'||n==='SUCHLAUF_ABWAERTS_MENUE_SKIP_LINKS'?-1:n===2||n==='2'||n==='SUCHLAUF_AUFWAERTS_MENUE_SKIP_RECHTS'?1:0;
  if(n===0||n==='0'||n==='NICHT_BETAETIGT'||n==='NICHT_GEDRUECKT'||n==='KEINE_BETAETIGUNG'){
   const tap=pressed;pressed=null;
   if(!tap)return;
   trace('WHEEL_RELEASE');
   if(!tap.owned||!owns()){trace('WHEEL_NO_FOCUS','ERROR');return;}
   if(now()-tap.at>2000){trace('WHEEL_LONG_PRESS');return;}
   if(lastDirection===tap.dir&&now()-lastAt<200)return;
   lastAt=now();lastDirection=tap.dir;
   trace(tap.dir===1?'WHEEL_NEXT':'WHEEL_PREVIOUS');
   try{Promise.resolve(o.step(tap.dir)).then(ok=>trace(ok===false?'WHEEL_STEP_UNAVAILABLE':'WHEEL_STEP_OK'),()=>trace('WHEEL_STEP_UNAVAILABLE','ERROR'));}catch(e){trace('WHEEL_STEP_UNAVAILABLE','ERROR');}
   return;
  }
  if(!dir){trace('WHEEL_UNKNOWN','ERROR');pressed=null;return;}
  if(pressed&&pressed.dir===dir)return;
  // A change directly to the other direction cancels the prior press.
  pressed={dir,at:now(),owned:owns()};
  trace(dir===1?'WHEEL_SIGNAL_NEXT':'WHEEL_SIGNAL_PREVIOUS');
  if(!pressed.owned)trace('WHEEL_NO_FOCUS','INFO');
 }
 return {event,reset};
}
module.exports={createWheel};
