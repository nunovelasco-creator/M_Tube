'use strict';
// A source request belongs to the same cancellable session as native playback.
function start(o){
 if(!o||typeof o.allowed!=='function'||typeof o.open!=='function'||typeof o.resolve!=='function'||o.allowed()!==true)throw Error('audio-route-unavailable');
 let stopped=false,reason='stopped',request=null,handle=null,wake;
 const cancelled=new Promise(r=>{wake=r;});
 const allowed=()=>{try{return !stopped&&o.allowed()===true;}catch(e){return false;}};
 function stop(r){
  if(stopped)return;
  stopped=true;reason=r||'stopped';wake(null);
  if(request&&typeof request.cancel==='function')try{request.cancel();}catch(e){}
  if(handle)try{handle.stop(reason);}catch(e){}
 }
 async function resolve(factory){
  if(!allowed())return null;
  const h=factory(allowed);
  if(!h||!h.promise||typeof h.promise.then!=='function'||typeof h.cancel!=='function')throw Error('Invalid audio source request');
  request=h;
  try{return await Promise.race([h.promise,cancelled]);}
  finally{if(request===h)request=null;}
 }
 const done=(async()=>{
  try{
   let source;
   try{source=await resolve(o.resolve);}
   catch(e){
    // A provider denial, network error or unknown failure is not permission to retry via a different route.
    if(!allowed()||typeof o.fallback!=='function'||!e||e.message!=='No compatible unprotected AAC audio stream')throw e;
    source=await resolve(o.fallback);
   }
   if(!source||!allowed())return {reason:stopped?reason:'audio-lifecycle'};
   handle=o.open(source,allowed);
   if(!handle||typeof handle.stop!=='function'||!handle.done||typeof handle.done.then!=='function')throw Error('Invalid audio handle');
   if(stopped)handle.stop(reason);
   return await handle.done;
  }catch(e){return {reason:stopped?reason:!allowed()?'audio-lifecycle':e&&e.mediaResponse===true?String(e.message).slice(0,120):e&&e.code==='HTTP_403'?'audio-http-403':'audio-source-unavailable'};}
 })();
 return {done:done,stop:stop,canPrefetch:()=>!!(allowed()&&handle&&handle.canPrefetch&&handle.canPrefetch()),verifyAudioFocus:()=>allowed()&&handle?(handle.verifyAudioFocus?handle.verifyAudioFocus():!!(handle.ownsAudioFocus&&handle.ownsAudioFocus())):false,phase:()=>handle?(typeof handle.phase==='function'?handle.phase():handle.ownsAudioFocus&&handle.ownsAudioFocus()?'playing':'audio'):'source',progress:()=>handle&&typeof handle.progress==='function'?handle.progress():null,position:()=>handle&&typeof handle.position==='function'?handle.position():null,duration:()=>handle&&typeof handle.duration==='function'?handle.duration():null,ownsAudioFocus:()=>!!(allowed()&&handle&&handle.ownsAudioFocus&&handle.ownsAudioFocus())};
}
module.exports={start:start};
