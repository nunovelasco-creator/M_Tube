'use strict';
// A session survives UI navigation only if it is audio-only and the platform still permits it.
// No native audio adapter is supplied by this module; ports must release their own resources.
function createMediaSession(onChange){
 let current=null,shown=false,awake=false,focused=false,panic=false,shutdown=false,serial=0;
 function notify(){if(onChange)onChange(state());}
 function state(){return {kind:current?current.kind:null,visible:shown,awake:awake,focused:focused,shutdown:shutdown};}
 function allowed(kind){return !shutdown&&!panic&&awake&&focused&&(kind==='audio'||(kind==='video'&&shown));}
 function stop(reason){const old=current;current=null;serial++;if(old){try{old.stop(reason);}catch(e){notify();throw e;}}notify();}
 function reconcile(reason){if(current&&!allowed(current.kind))stop(reason);else notify();}
 function visibility(on){shown=on===true;reconcile('hidden');}
 function power(on){awake=on===true;reconcile('power');}
 function audioFocus(on){focused=on===true;reconcile('focus-lost');}
 function globalStop(on){panic=on!==false;reconcile('global-stop');}
 function close(){shutdown=true;stop('shutdown');}
 function reopen(){shutdown=false;notify();}
 function start(kind,open){
  if((kind!=='audio'&&kind!=='video')||typeof open!=='function'||!allowed(kind)||!shown)throw Error('Playback not permitted');
  stop('replaced');
  const id=++serial;
  const entry={kind:kind,stop:()=>{}};
  current=entry;
  const permit=()=>current===entry&&serial===id&&allowed(kind);
  try{
   const handle=open(permit);
   if(!handle||typeof handle.stop!=='function')throw Error('Synchronous cancellation handle required');
   entry.stop=reason=>handle.stop(reason);
   if(!permit()){entry.stop('invalidated');return false;}
   if(handle.done&&typeof handle.done.then==='function')Promise.resolve(handle.done).then(()=>{if(current===entry){current=null;notify();}},()=>{if(current===entry)stop('error');}).catch(()=>{});
   notify();return true;
  }catch(e){if(current===entry)stop('start-error');throw e;}
 }
 return {state:state,visibility:visibility,power:power,audioFocus:audioFocus,globalStop:globalStop,close:close,reopen:reopen,start:start,stop:stop,allowed:allowed};
}
module.exports={createMediaSession:createMediaSession};
