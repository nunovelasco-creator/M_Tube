'use strict';
// A qualified platform may supply an owned PCM engine. No source guessing,
// privileged device access or retry of provider refusals.
const native=require('./bube-native-clock'),continuous=require('./bube-session');
const transient=new Set(['media-network-interrupted','media-http-408','media-http-500','media-http-502','media-http-503','media-http-504']);
const localUnavailable=new Set(['bube-audio-route-unavailable','bube-runtime-unavailable','PCM audio route not advertised','PCM audio authorization unavailable','bube-audio-output-failed']);
function qualified(e){try{return !!(e&&e.verified===true&&e.audioMode==='pcm'&&typeof e.open==='function'&&typeof e.available==='function'&&e.available()===true);}catch(e){return false;}}
function start(o){
 const spec=o.spec;let active=null,stopped=false,why='stopped',phase='source',lastPos=Number.isFinite(spec.position)?spec.position:0,finish,retired=false;
 const cancel=new Promise(r=>{finish=r;});
 const wait=ms=>Promise.race([new Promise(r=>setTimeout(r,ms)),cancel]);
 const audioAllowed=()=>!stopped&&spec.audioAllowed()===true;
 const visible=()=>audioAllowed()&&spec.allowed()===true&&!retired;
 function trace(c,l){if(spec.log)try{spec.log('ENGINE',c,l||'INFO');}catch(e){}}
 function redraw(){if(spec.redraw)try{spec.redraw();}catch(e){}}
 function stop(r){if(stopped)return;stopped=true;why=r||'stopped';if(active)active.stop(why);finish();redraw();}
 function position(){try{const p=active&&active.position();if(Number.isFinite(p)&&p>=0)lastPos=p;return p==null?null:p;}catch(e){return null;}}
 function launch(engine,mode,quality,retry=false){
  const cfg=Object.assign({},spec,{engine,quality,position:lastPos,preparedSource:retry?undefined:spec.preparedSource,audioAllowed,allowed:visible,onPictureRetired:()=>{retired=true;if(spec.onPictureRetired)spec.onPictureRetired();}});
  active=(mode==='pcm'?continuous:native).start(cfg);return active.done;
 }
 function oapTransient(reason){return /^(?:video-|audio-)?media-(?:network-interrupted|http-(?:408|500|502|503|504))$/.test(String(reason||''));}
 async function runOap(){
  let quality=spec.quality;
  for(let attempt=0;attempt<=2;attempt++){
   if(!visible())return {reason:stopped?why:'bube-display-revoked'};
   const result=await launch(o.fallback,'oap',quality,attempt>0);active=null;
   if(stopped)return {reason:why};
   if(result&&Number.isFinite(result.position)&&result.position>=0)lastPos=result.position;
   if(!result||!oapTransient(result.reason)||attempt===2||!visible())return result||{reason:'bube-session-failed'};
   phase='recovering';trace('OAP_NETWORK_RETRY');
   const q=Number(quality);quality=q===360||q===480?360:480;if(q!==quality)trace('OAP_NETWORK_QUALITY_DOWN');
   redraw();await wait((attempt+1)*1000);
  }
  return {reason:'bube-session-failed'};
 }
 const done=(async()=>{
  try{
   if(spec.preferMuxed===true){trace('MUXED_MODE_OAP');return await runOap();}
   if(!qualified(o.progressive)){trace('PROGRESSIVE_UNAVAILABLE');trace('OAP_FALLBACK');return await runOap();}
   trace('PROGRESSIVE_SELECTED');
   let quality=spec.quality,retries=0;
   while(audioAllowed()&&visible()){
    let r=await launch(o.progressive,'pcm',quality);active=null;
    if(stopped)return {reason:why};
    if(r&&Number.isFinite(r.position)&&r.position>=0)lastPos=r.position;
    if(r&&localUnavailable.has(r.reason)&&!r.started&&visible()){trace('OAP_FALLBACK');return await runOap();}
    if(!r||!transient.has(r.reason)||retries>=2||!visible())return r||{reason:'bube-session-failed'};
    retries++;phase='recovering';trace('PROGRESSIVE_RETRY');
    const q=Number(quality);const lower=q===360?360:q===480?360:480;if(lower!==q){quality=lower;trace('PROGRESSIVE_QUALITY_DOWN');}
    redraw();await wait(retries*1000);
   }
   return {reason:stopped?why:'bube-display-revoked'};
  }catch(e){return {reason:stopped?why:'bube-session-failed'};}
  finally{active=null;redraw();}
 })();
 return {done,stop,seekRelative:delta=>!!(visible()&&active&&typeof active.seekRelative==='function'&&active.seekRelative(delta)),canPrefetch:()=>!!(audioAllowed()&&active&&active.canPrefetch&&active.canPrefetch()),phase:()=>active&&active.phase?active.phase():phase,progress:()=>active&&active.progress?active.progress():phase==='recovering'?{stage:'recovering'}:null,
 position,clusterPosition:()=>audioAllowed()&&active?(typeof active.clusterPosition==='function'?active.clusterPosition():position()):null,duration:()=>active&&active.duration?active.duration():null,verifyAudioFocus:()=>audioAllowed()&&active?(active.verifyAudioFocus?active.verifyAudioFocus():!!(active.ownsAudioFocus&&active.ownsAudioFocus())):false,ownsAudioFocus:()=>!!(active&&active.ownsAudioFocus&&active.ownsAudioFocus()),
 retainAudio:()=>!!(active&&active.retainAudio&&active.retainAudio()),resumeVideo:()=>{if(!active||!active.resumeVideo)return false;retired=false;const ok=active.resumeVideo();if(!ok)retired=true;return ok;},
 unpresent:()=>{if(active&&active.unpresent)active.unpresent();},draw:(cv,r)=>!!(active&&active.draw&&active.draw(cv,r))};
}
module.exports={start,qualified,transient};
