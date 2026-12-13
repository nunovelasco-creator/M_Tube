'use strict';
// A provider-declared future availability is a wait condition, not a denial
// workaround. No HTTP request, alternate identity or retry occurs here.
const MAX_WAIT_MS=120000;
function mono(){const t=process.hrtime();return t[0]*1000+t[1]/1000000;}
function wait(source,o){
 const c=o.clock||{wall:Date.now,mono:mono,set:setTimeout,clear:clearTimeout};
 let closed=false,timer=null,resolve,reject;
 const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
 function active(){try{return o.allowed()===true;}catch(e){return false;}}
 function trace(code,level){if(o.log)try{o.log(code,level);}catch(e){}}
 function finish(error){if(closed)return;closed=true;if(timer!==null)c.clear(timer);timer=null;if(error)reject(error);else resolve(source);}
 const delay=source&&typeof source.availableAt==='number'&&Number.isFinite(source.availableAt)?Math.max(0,source.availableAt*1000-c.wall()):0;
 const deadline=c.mono()+delay;
 function check(){
  if(!active()){finish(Error('authorization-lost'));return;}
  const remaining=deadline-c.mono();
  if(remaining<=0){if(delay>0)trace('SOURCE_AVAILABLE','INFO');finish();return;}
  timer=c.set(check,Math.min(remaining,100));
 }
 if(!active())finish(Error('authorization-lost'));
 else if(delay>MAX_WAIT_MS){trace('SOURCE_WAIT_LIMIT','ERROR');finish(Object.assign(Error('source-wait-limit'),{code:'SOURCE_WAIT_LIMIT'}));}
 else{if(delay>0)trace('SOURCE_WAIT','INFO');check();}
 return {promise:promise,cancel:()=>finish(Error('cancelled'))};
}
module.exports={wait:wait,MAX_WAIT_MS:MAX_WAIT_MS};
