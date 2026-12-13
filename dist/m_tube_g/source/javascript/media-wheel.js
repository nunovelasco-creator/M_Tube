'use strict';
// A known media-button press may be followed by a missing/unknown release
// notification. Dispatch exactly once, with a fresh check of the owned session.
function createWheel(o){
 let pressed=null,lastDirection=0,lastAt=0,lastUnknown=null,lastUnknownAt=0,generation=0,pending=false,tapTimer=null,held=null;
 const now=o.clock||Date.now;
 function trace(c,l){if(o.log)try{o.log(c,l||'INFO');}catch(e){}}
 function clearTimer(){clearTimeout(tapTimer);tapTimer=null;}
 function reset(){generation++;pending=false;clearTimer();held=null;pressed=null;lastDirection=0;lastAt=0;lastUnknown=null;lastUnknownAt=0;}
 function owns(){try{return o.owns()===true;}catch(e){return false;}}
 function dispatchTap(tap,fallback){
  if(!tap)return;
  trace(fallback?'WHEEL_PRESS_FALLBACK':'WHEEL_RELEASE');
  if(now()-tap.at>2000){trace('WHEEL_LONG_PRESS');return;}
  if(lastDirection===tap.dir&&now()-lastAt<200)return;
  function dispatch(){
   lastAt=now();lastDirection=tap.dir;
   trace(tap.dir===1?'WHEEL_NEXT':'WHEEL_PREVIOUS');
   try{Promise.resolve(o.step(tap.dir)).then(ok=>trace(ok===false?'WHEEL_STEP_UNAVAILABLE':'WHEEL_STEP_OK'),()=>trace('WHEEL_STEP_UNAVAILABLE','ERROR'));}catch(e){trace('WHEEL_STEP_UNAVAILABLE','ERROR');}
  }
  if(typeof o.verify!=='function'||typeof o.identity!=='function'){
   if(!tap.owned||!owns()){trace('WHEEL_NO_FOCUS','ERROR');return;}
   dispatch();return;
  }
  if(pending||tap.identity===null||tap.identity!==o.identity()){trace('WHEEL_NO_FOCUS','INFO');return;}
  const epoch=generation;pending=true;trace('WHEEL_FOCUS_VERIFY');
  Promise.resolve().then(()=>o.verify()).then(ok=>{
   if(epoch!==generation)return;
   pending=false;
   if(ok!==true||tap.identity!==o.identity()||!owns()){trace('WHEEL_NO_FOCUS','ERROR');return;}
   dispatch();
  },()=>{if(epoch===generation){pending=false;trace('WHEEL_NO_FOCUS','ERROR');}});
 }
 function event(v){
  const raw=v&&typeof v==='object'?v.operationPushButtonAudioAutomaticTuningSteeringWheel:v;
  const n=typeof raw==='string'?raw.trim():raw;
  if(n===3||n==='3'||n==='SIGNAL_UNBEFUELLT')return;
  const dir=n===1||n==='1'||n==='SUCHLAUF_ABWAERTS_MENUE_SKIP_LINKS'?-1:n===2||n==='2'||n==='SUCHLAUF_AUFWAERTS_MENUE_SKIP_RECHTS'?1:0;
  if(n===0||n==='0'||n==='NICHT_BETAETIGT'||n==='NICHT_GEDRUECKT'||n==='KEINE_BETAETIGUNG'){
   clearTimer();held=null;const tap=pressed;pressed=null;dispatchTap(tap,false);return;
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
   if(!o.pressFallbackMs)pressed=null;return;
  }
  if(pressed&&pressed.dir===dir){if(o.pressFallbackMs)clearTimer();return;}
  if(held&&held.dir===dir&&now()-held.at<1200){held.at=now();return;}
  clearTimer();held=null;
  pressed={dir,at:now(),owned:owns(),identity:typeof o.identity==='function'?o.identity():null};
  trace(dir===1?'WHEEL_SIGNAL_NEXT':'WHEEL_SIGNAL_PREVIOUS');
  if(!pressed.owned)trace(typeof o.verify==='function'?'WHEEL_FOCUS_CHECK_PENDING':'WHEEL_NO_FOCUS','INFO');
  if(Number.isFinite(o.pressFallbackMs)&&o.pressFallbackMs>=250&&typeof o.verify==='function'&&typeof o.identity==='function'){
   const tap=pressed;tapTimer=setTimeout(()=>{tapTimer=null;if(pressed!==tap)return;pressed=null;held={dir:tap.dir,at:now()};dispatchTap(tap,true);},o.pressFallbackMs);
  }
 }
 return {event,reset};
}
module.exports={createWheel};
