'use strict';
// A music-only focus lease belongs to the app lifetime, not a track or screen.
// A qualified platform port must arbitrate Android Auto/media with BMW. No
// guessed SOME/IP instances, foreign connection disconnects or mute commands.
function create(o){
 const p=o&&o.port,valid=!!(p&&p.verified===true&&typeof p.acquire==='function');
 let wanted=false,lease=null,serial=Promise.resolve();
 function trace(code,level){if(o&&typeof o.log==='function')try{o.log('MUSIC_FOCUS',code,level);}catch(e){}}
 function queue(fn){const next=serial.then(fn,fn);serial=next.catch(()=>{});return next;}
 function activate(){
  if(wanted)return serial;wanted=true;
  return queue(async()=>{
   if(!wanted||lease)return !!lease;
   if(!valid){trace('FOCUS_PORT_UNVERIFIED','ERROR');return false;}
   trace('FOCUS_REQUESTED','INFO');
   try{
    const h=await p.acquire({usage:'music',duration:'application',preserveSafetyAudio:true});
    if(!h||typeof h.release!=='function')throw Error('invalid focus lease');
    lease=h;trace('FOCUS_HELD','INFO');return true;
   }catch(e){trace('FOCUS_DENIED','ERROR');return false;}
  });
 }
 function release(){
  wanted=false;
  return queue(async()=>{
   if(!lease)return true;
   const h=lease;
   try{await h.release();lease=null;trace('FOCUS_RELEASED','INFO');return true;}
   catch(e){trace('FOCUS_RELEASE_FAILED','ERROR');return false;}
  });
 }
 return {activate:activate,release:release};
}
module.exports={create:create};
