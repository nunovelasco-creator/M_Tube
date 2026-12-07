'use strict';
// Confirm a media-button tap on release; accept the first tap without
// a preceding neutral notification. Only the currently owned audio can skip.
function createWheel(o){
 let pressed=null,lastDirection=0,lastAt=0,lastUnknown=null,lastUnknownAt=0;
 const now=o.clock||Date.now;
 function trace(c,l){if(o.log)try{o.log(c,l||'INFO');}catch(e){}}
 function reset(){pressed=null;lastDirection=0;lastAt=0;lastUnknown=null;lastUnknownAt=0;}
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
  if(!dir){
   let code='WHEEL_INPUT_OTHER';
   if(v===null||v===undefined)code='WHEEL_INPUT_EMPTY';
   else if(typeof v==='object'&&n===undefined)code=Array.isArray(v)?'WHEEL_INPUT_ARRAY':'WHEEL_INPUT_STRUCT_NO_FIELD';
   else if(typeof n==='number'&&Number.isInteger(n)&&n>=0&&n<=255)code='WHEEL_INPUT_ENUM_'+n;
   else if(typeof n==='string'&&/^\d{1,3}$/.test(n)&&Number(n)<=255)code='WHEEL_INPUT_ENUM_'+Number(n);
   else if(typeof n==='string')code='WHEEL_INPUT_TEXT';
   else if(n&&typeof n==='object')code='WHEEL_INPUT_NESTED';
   if(code!==lastUnknown||now()-lastUnknownAt>=10000){trace(code,'INFO');lastUnknown=code;lastUnknownAt=now();}
   pressed=null;return;
  }
  if(pressed&&pressed.dir===dir)return;
  // A change directly to the other direction cancels the prior press.
  pressed={dir,at:now(),owned:owns()};
  trace(dir===1?'WHEEL_SIGNAL_NEXT':'WHEEL_SIGNAL_PREVIOUS');
  if(!pressed.owned)trace('WHEEL_NO_FOCUS','INFO');
 }
 return {event,reset};
}
module.exports={createWheel};
