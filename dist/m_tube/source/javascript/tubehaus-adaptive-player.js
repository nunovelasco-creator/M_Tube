'use strict';
// Dedicated TubeHaus playback controller. Shared decoder/OAP primitives only;
// never route to the Bube acquisition engine after a provider refusal.
const native=require('./bube-native-clock');
const LEVELS=[360,480,720],RETRY=/^(?:video-|audio-)?media-(?:network-interrupted|http-(?:408|500|502|503|504))$/;
function cap(q){return Number(q)===360?360:Number(q)===480?480:720;}
function lower(q){return LEVELS[Math.max(0,LEVELS.indexOf(cap(q))-1)];}
function policy(q,initial){
 const ceiling=cap(q);let level=initial?Math.min(ceiling,cap(initial)):ceiling,lowAt=null,highAt=null,lastSwitch=-Infinity;
 return {quality:()=>level,observe(s,now){
  if(!s||!Number.isFinite(s.position)||!Number.isFinite(s.duration)||s.duration-s.position<12||!s.focus||!s.visible||s.seeking||!s.cache||!Number.isFinite(s.cache.loaded)||!Number.isFinite(s.cache.capacity)||s.cache.capacity<=0){lowAt=highAt=null;return null;}
  const ratio=s.cache.loaded/s.cache.capacity;
  if(['buffering','stalled'].includes(s.state)&&ratio<=.2){highAt=null;if(lowAt===null)lowAt=now;if(now-lowAt>=8000&&now-lastSwitch>=30000&&level>360)return lower(level);return null;}
  lowAt=null;
  if(s.state==='playing'&&ratio>=.85&&level<ceiling&&s.duration-s.position>=30){if(highAt===null)highAt=now;if(now-highAt>=45000&&now-lastSwitch>=60000)return LEVELS[LEVELS.indexOf(level)+1];}else highAt=null;
  return null;
 },commit(q,now){level=Math.min(ceiling,cap(q));lowAt=highAt=null;lastSwitch=now;}};
}
function start(o){
 const spec=o.spec,engine=o.engine,launch=o.startNative||native.start,now=o.now||Date.now;
 if(!spec||!engine||engine.audioMode!=='oap-file'||!spec.allowed()||!spec.audioAllowed())throw Error('tubehaus-player-unavailable');
 const prefs=engine.preferences||{},ceiling=prefs.tubehausMaxQuality&&prefs.tubehausMaxQuality!=='auto'?Math.min(cap(spec.quality),cap(prefs.tubehausMaxQuality)):cap(spec.quality),initial=prefs.tubehausStartupQuality&&prefs.tubehausStartupQuality!=='auto'?Number(prefs.tubehausStartupQuality):ceiling;
 const abr=policy(ceiling,initial),schedule=o.schedule||setInterval,unschedule=o.unschedule||clearInterval;
 let active=null,closed=false,why='stopped',phase='source',last=Number.isFinite(spec.position)?spec.position:0,retired=false,target=null,timer=null,seekAt=-Infinity,attempts=0;
 const audioAllowed=()=>!closed&&spec.audioAllowed()===true,visible=()=>audioAllowed()&&!retired&&spec.allowed()===true;
 const trace=(code,level)=>{if(spec.log)try{spec.log('TUBEHAUS_PLAYER',code,level||'INFO');}catch(e){}};
 const call=(name,...args)=>{try{return active&&typeof active[name]==='function'?active[name](...args):null;}catch(e){return null;}};
 const redraw=()=>{if(spec.redraw)try{spec.redraw();}catch(e){}};
 function stop(reason){if(closed)return;closed=true;why=reason||'stopped';unschedule(timer);if(active)active.stop(why);redraw();}
 function position(){const p=call('position');if(Number.isFinite(p)&&p>=0)last=p;return p;}
 function monitor(){
  if(!active||!visible()||target!==null||attempts>=2||prefs.tubehausAdaptive==='off')return;
  const p=position(),d=call('duration'),transport=call('transportState');
  if(!transport)return;
  const next=abr.observe({position:p,duration:d,focus:call('ownsAudioFocus')===true,visible:true,seeking:now()-seekAt<10000,state:transport.state,cache:transport.cache},now());
  if(next!==null){const h=active;if(typeof h.switchQuality!=='function')return;target=next;trace('TUBEHAUS_PICTURE_PREPARE_'+next);Promise.resolve().then(()=>h.switchQuality(next)).then(ok=>{if(active!==h||closed)return;if(ok){abr.commit(next,now());trace('TUBEHAUS_PICTURE_SWITCH_'+next);}else{abr.commit(abr.quality(),now());trace('TUBEHAUS_PICTURE_SWITCH_DEFERRED');}target=null;redraw();},()=>{if(active===h&&!closed){abr.commit(abr.quality(),now());target=null;redraw();}});}
 }
 const done=(async()=>{
  try{
   trace('TUBEHAUS_DEDICATED_PLAYER');
   while(audioAllowed()){
    if(!visible())return {reason:closed?why:'video-display-revoked',position:last};
    const q=abr.quality();
    active=launch(Object.assign({},spec,{engine,quality:q,videoCacheFrames:String(q===360?36:q===480?36:24),preferMuxed:false,preparedSource:attempts===0?spec.preparedSource:undefined,position:last,audioAllowed,allowed:visible,onPictureRetired:()=>{retired=true;if(spec.onPictureRetired)spec.onPictureRetired();}}));
    timer=schedule(monitor,1000);let r;
    try{r=await active.done;}finally{unschedule(timer);timer=null;active=null;}
    if(r&&Number.isFinite(r.position)&&r.position>=0)last=r.position;
    if(closed)return {reason:why,position:last};
    if(target!==null&&r&&r.reason==='tubehaus-quality-switch'&&visible()&&attempts<2){abr.commit(target,now());target=null;attempts++;continue;}
    target=null;
    if(r&&RETRY.test(String(r.reason||''))&&visible()&&attempts<2){attempts++;abr.commit(prefs.tubehausAdaptive==='off'?q:lower(q),now());phase='recovering';trace('TUBEHAUS_NETWORK_RECOVERY_'+abr.quality());redraw();continue;}
    return r||{reason:'tubehaus-player-error',position:last};
   }
   return {reason:why,position:last};
  }catch(e){return {reason:closed?why:'tubehaus-player-error',position:last};}
  finally{unschedule(timer);timer=null;active=null;redraw();}
 })();
 return {done,stop,position,duration:()=>call('duration'),clusterPosition:()=>call('clusterPosition'),phase:()=>call('phase')||phase,
 progress:()=>Object.assign({},call('progress')||{},{quality:abr.quality(),engine:'tubehaus'}),ownsAudioFocus:()=>call('ownsAudioFocus')===true,verifyAudioFocus:()=>call('verifyAudioFocus')||false,canPrefetch:()=>call('canPrefetch')===true,
 seekRelative:d=>{if(!visible())return false;const ok=call('seekRelative',d)===true;if(ok)seekAt=now();return ok;},
 retainAudio:()=>{const ok=call('retainAudio')===true;if(ok)retired=true;return ok;},resumeVideo:()=>{const old=retired;retired=false;const ok=call('resumeVideo')===true;if(!ok)retired=old;return ok;},
 unpresent:()=>call('unpresent'),draw:(cv,r)=>visible()&&call('draw',cv,r)===true};
}
module.exports={start,policy,cap,lower};
