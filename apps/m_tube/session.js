'use strict';
// A single owner serializes media requests. Navigation never owns or cancels an audio session.
// A native presentation adapter must confirm display ownership for the view.
const queues=require('./play-queue');
const RETRYABLE_AUDIO=new Set(['audio-network-timeout','audio-transfer-io','audio-http-408','audio-http-502','audio-http-503','audio-http-504']);
function createSession(o){
 if(!o||typeof o.openAudio!=='function')throw Error('Audio adapter required');
 const queue=queues.createQueue();let serial=Promise.resolve(),active=null,revision=0,closed=false,visible=true,state='idle',lastError=null,desired=null,selected=null,selectionId=0;
 function snapshot(){const s={state:state,visible:visible,closed:closed,kind:active?active.kind:null,item:active?Object.assign({},active.item):null,queue:queue.snapshot(),position:active?position(active):null,error:lastError,selectionId:selected?selected.id:null};
  if(active&&state==='playing')s.playbackId=active.token;
  if(active&&typeof active.handle.phase==='function'){try{s.phase=active.handle.phase();if(['source','audio','buffering','resolving','recovering','stalled','switching'].includes(s.phase))s.state='opening';}catch(e){}}
  try{const p=active&&typeof active.handle.progress==='function'?active.handle.progress():null;if(p)s.progress=p;}catch(e){}
  try{const d=active&&typeof active.handle.duration==='function'?active.handle.duration():null;if(Number.isFinite(d)&&d>0)s.duration=d;}catch(e){}return s;
 }
 // Cluster metadata has its own lifecycle, independent of the video phase.
 function clusterSnapshot(){
  const s=snapshot(),a=active;
  if(closed||!selected)return {...s,state:'idle',item:null,position:null};
  if(a&&a.token===revision&&a.item.id===selected.item.id){
   let p=null;try{p=typeof a.handle.clusterPosition==='function'?a.handle.clusterPosition():position(a);}catch(e){}
   if(Number.isFinite(p)&&p>=0)selected.position=p;
   if(Number.isFinite(s.duration)&&s.duration>0)selected.duration=s.duration;
   if(s.progress&&s.progress.cache)selected.cache=s.progress.cache;
  }
  return {...s,state:'playing',selected:true,actualState:s.state,item:{...selected.item},playbackId:selected.id,position:selected.position,duration:selected.duration,cache:selected.cache};
 }
 function log(stage,code,level){if(o.log)try{o.log(stage,code,level);}catch(e){}}
 function notify(){if(o.change)try{o.change(snapshot());}catch(e){}}
 function position(a){try{const n=a.handle.position&&a.handle.position();return Number.isFinite(n)&&n>=0?n:null;}catch(e){return null;}}
 function record(a,completed){const p=position(a);if(p!==null)a.lastPosition=p;if(Number.isFinite(a.lastPosition)&&o.record)try{o.record(a.item,a.lastPosition,a.historyKind,completed===true);}catch(e){}}
 function cancelPrepared(){if(o.cancelPrepared)try{o.cancelPrepared();}catch(e){}}
 function stopCheckpoint(a){if(a&&a.timer){clearInterval(a.timer);a.timer=null;}}
 function checkpoint(a){if(closed||active!==a||a.token!==revision)return;const p=position(a);if(p===null)return;a.lastPosition=p;const now=Date.now();if(!a.savedAt||now-a.savedAt>=15000){a.savedAt=now;record(a,false);}
  if(o.prepareNext&&(!o.autoplay||o.autoplay()===true)&&!a.item.localProbe&&typeof a.handle.canPrefetch==='function'&&a.handle.canPrefetch()===true){let d;try{d=a.handle.duration();}catch(e){}const next=queue.peek(1);if(next&&Number.isFinite(d)&&d>p&&d-p<=45){const k=a.kind+':'+next.id;if(a.prefetchKey!==k){a.prefetchKey=k;try{o.prepareNext(next,a.kind,{quality:o.videoQuality&&o.videoQuality(),preferMuxed:o.preferMuxed&&o.preferMuxed()===true,allowed:()=>!closed&&active===a&&a.token===revision});}catch(e){}}}}
 }

 function chain(fn){const next=serial.then(fn,fn);serial=next.catch(()=>{});return next;}
 function retire(reason){const a=active;active=null;if(!a)return Promise.resolve();stopCheckpoint(a);record(a,false);try{a.handle.stop(reason);}catch(e){}return Promise.resolve(a.handle.done).catch(()=>{});}
 function permitted(kind){if(closed)return false;if(kind==='audio')return true;try{return visible&&o.nativePresentation&&o.nativePresentation.verified===true&&o.nativePresentation.allowed()===true&&typeof o.nativePresentation.open==='function';}catch(e){return false;}}
 function failOpening(token){if(token!==revision||closed)return false;let detail;try{detail=o.nativePresentation&&o.nativePresentation.reason&&o.nativePresentation.reason();}catch(e){}desired=null;state='error';lastError=detail||'video-presentation-unavailable';log('VIDEO',lastError,'ERROR');notify();return false;}
 function request(item,kind,resume,historyKind,preserveSelection,retrying){
  if(closed||!item||!permitted(kind))return Promise.resolve(false);
  let prepared=null;if(o.takePrepared&&!(resume>0))try{prepared=o.takePrepared(item,kind,{quality:o.videoQuality&&o.videoQuality(),preferMuxed:o.preferMuxed&&o.preferMuxed()===true});}catch(e){}cancelPrepared();
  const token=++revision;if(!preserveSelection||!selected||selected.item.id!==item.id)selected={item:{...item},id:++selectionId,position:0,duration:Number(item.seconds)||0,cache:null};desired={item:item,kind:kind,historyKind:historyKind||kind};state='opening';lastError=null;log(kind==='video'?'VIDEO':'AUDIO','OPEN','INFO');notify();
  return chain(async()=>{
   await retire('replace');if(closed||token!==revision)return false;if(!permitted(kind))return failOpening(token);
   let h;try{
    const opener=kind==='audio'?o.openAudio:o.nativePresentation.open;
    const openOptions={position:resume||0,preparedSource:prepared||undefined,allowed:()=>!closed&&token===revision&&permitted(kind),sessionAllowed:()=>!closed&&token===revision};
    if(kind==='video'){
     openOptions.onPictureRetired=()=>{const a=active;if(a&&a.token===token&&a.kind==='video'&&token===revision&&!closed)markRetained(a);};
     if(typeof o.videoQuality==='function')openOptions.quality=o.videoQuality();
     if(typeof o.videoCache==='function')openOptions.videoCacheFrames=o.videoCache();
     openOptions.preferMuxed=typeof o.preferMuxed==='function'&&o.preferMuxed()===true;
     log('VIDEO_SOURCE',openOptions.preferMuxed?'MUXED_MODE_ON':'MUXED_MODE_OFF','INFO');
    }
    h=await opener(item,openOptions);
    if(!h||typeof h.stop!=='function'||!h.done||typeof h.done.then!=='function')throw Error('Invalid media handle');
    if(closed||token!==revision||!permitted(kind)){h.stop('cancelled');await Promise.resolve(h.done).catch(()=>{});return failOpening(token);}
    const a={item:item,kind:kind,historyKind:historyKind||kind,handle:h,token:token,lastPosition:null,retryPosition:Number.isFinite(resume)&&resume>0?resume:0,retried:retrying===true,savedAt:0,prefetchKey:null,timer:null};active=a;state='playing';a.timer=setInterval(()=>checkpoint(a),1000);if(a.timer.unref)a.timer.unref();checkpoint(a);log(kind==='video'?'VIDEO':'AUDIO','HANDLE_OPEN','INFO');notify();
    Promise.resolve(h.done).then(r=>ended(a,r),()=>ended(a,{reason:'playback-error'}));return true;
   }catch(e){if(token===revision&&!closed){state='error';lastError=String(e&&e.message||'media-error').slice(0,120);desired=null;log(kind==='video'?'VIDEO':'AUDIO',lastError,'ERROR');notify();}return false;}
  });
 }
 function ended(a,r){
  if(active!==a||closed||a.token!==revision)return;stopCheckpoint(a);record(a,r&&r.reason==='ended');active=null;
  if(!a.retried&&!a.item.localProbe&&r&&RETRYABLE_AUDIO.has(r.reason)&&permitted(a.kind)){
   const retryAt=Number.isFinite(a.lastPosition)?a.lastPosition:a.retryPosition;
   log('AUDIO','STREAM_RETRY_ONCE','INFO');request(a.item,a.kind,retryAt,a.historyKind,true,true).catch(()=>{});return;
  }
  desired=null;state=r&&r.reason==='ended'?'idle':'error';lastError=state==='error'?String(r&&r.reason||'media-error'):null;log(a.kind==='video'?'VIDEO':'AUDIO',lastError||'ENDED',state==='error'?'ERROR':'INFO');notify();
  if(r&&r.reason==='ended'&&(!o.autoplay||o.autoplay()===true)&&permitted(a.kind)){const next=queue.step(1);if(next){request(next,a.kind,0,a.historyKind);return;}}cancelPrepared();
 }
 function play(items,id,kind,resume){
  if(closed)return Promise.resolve(false);
  if(!permitted(kind||'audio')){
   let reason;
   try{reason=o.nativePresentation&&o.nativePresentation.reason&&o.nativePresentation.reason();}catch(e){}
   lastError=reason||'video-presentation-unavailable';log('VIDEO',lastError,'ERROR');
   // A rejected attempt isn't a change to an already playing audio route.
   // Preserve the actual track, queue and playback state for views/controls.
   if(!(active&&active.kind==='audio'&&state==='playing')&&!(desired&&desired.kind==='audio'&&state==='opening'))state='error';
   notify();return Promise.resolve(false);
  }
  // Validate without destroying the current queue on a stale/invalid selection.
  const candidate=queues.createQueue();if(!candidate.set(items,id))return Promise.resolve(false);
  const item=queue.set(items,id);
  return request(item,kind||'audio',resume);
 }
 function seekRelative(delta){const a=active;if(!a||a.token!==revision||a.kind!=='video'||!permitted('video')||!Number.isFinite(delta)||typeof a.handle.seekRelative!=='function')return false;try{return a.handle.seekRelative(delta)===true;}catch(e){return false;}}
 function skip(delta,stage){stage=stage||'VIDEO';if(closed||!active||active.token!==revision)return Promise.resolve(false);const kind=active.kind;if(!permitted(kind)){log(stage,'WHEEL_PRESENTATION_UNAVAILABLE','INFO');return Promise.resolve(false);}const next=queue.step(delta);if(!next){log(stage,'WHEEL_QUEUE_BOUNDARY','INFO');return Promise.resolve(false);}return request(next,kind,0,active.historyKind);}
 function selectQueued(id){if(closed||!active||active.token!==revision||!permitted(active.kind))return Promise.resolve(false);const kind=active.kind,historyKind=active.historyKind,next=queue.select(id);return next?request(next,kind,0,historyKind):Promise.resolve(false);}
 function step(delta){if(closed||!ownsAudioFocus()){log('WHEEL','WHEEL_NO_FOCUS','INFO');return Promise.resolve(false);}return skip(delta,'WHEEL');}
 function wheelIdentity(){return active&&active.token===revision&&!closed?active.token:null;}
 async function verifyAudioFocus(){const a=active;if(!a||wheelIdentity()===null)return false;try{const ok=typeof a.handle.verifyAudioFocus==='function'?await a.handle.verifyAudioFocus():ownsAudioFocus();return ok===true&&active===a&&a.token===revision&&!closed&&ownsAudioFocus();}catch(e){return false;}}
 function ownsAudioFocus(){try{return !!(active&&active.token===revision&&active.handle.ownsAudioFocus&&active.handle.ownsAudioFocus()===true);}catch(e){return false;}}
 // Rendering is a view operation only; no decoder restart or audio renegotiation.
 function drawVideo(cv,rect){
  const a=active;if(!a||a.token!==revision||a.kind!=='video'||!desired||desired.kind!=='video'||!permitted('video')||typeof a.handle.draw!=='function')return false;
  try{return a.handle.draw(cv,rect)!==false;}catch(e){return false;}
 }
 function unpresentVideo(){
  if(active&&active.kind==='video'&&typeof active.handle.unpresent==='function')active.handle.unpresent();
 }
 function markRetained(a){if(a.kind==='audio'&&a.retainedVideo)return;a.kind='audio';a.retainedVideo=true;desired={item:a.item,kind:'audio',historyKind:a.historyKind};log('AUDIO','BACKGROUND_CONTINUED','INFO');notify();}
 function retainAudio(){
  const a=active;
  if(!a||a.token!==revision||a.kind!=='video'||!desired||typeof a.handle.retainAudio!=='function')return false;
  try{if(a.handle.retainAudio()!==true)return false;}catch(e){return false;}
  markRetained(a);return true;
 }
 function hide(){visible=false;if(retainAudio())return Promise.resolve(true);notify();if(active&&active.token===revision&&active.kind==='video'){const a=active,p=position(a);return request(a.item,'audio',p||0,a.historyKind,true);}if(desired&&desired.kind==='video')return request(desired.item,'audio',0,desired.historyKind,true);return Promise.resolve(true);}
 function reopen(a){const p=position(a);log('VIDEO','PICTURE_REOPEN','INFO');request(a.item,'video',p===null?0:p,a.historyKind,true).catch(()=>{});return true;}
 function restoreVideo(){
  const a=active;
  if(!a||closed||a.token!==revision||a.kind!=='audio'||a.historyKind!=='video'||!permitted('video'))return false;
  if(!a.retainedVideo||typeof a.handle.resumeVideo!=='function')return reopen(a);
  let ok=false;try{ok=a.handle.resumeVideo()===true;}catch(e){ok=false;}
  if(!ok)return reopen(a);
  a.kind='video';a.retainedVideo=false;desired={item:a.item,kind:'video',historyKind:a.historyKind};log('VIDEO','PICTURE_RESTORED','INFO');notify();return true;
 }
 function show(){if(!closed){visible=true;if(!restoreVideo())notify();}}
 function stop(reason){selected=null;cancelPrepared();revision++;desired=null;lastError=null;state='idle';notify();return chain(()=>retire(reason||'stop'));}
 // An OEM popup can withdraw focus while this page is still visible.
 function videoFocusLost(){
  if(retainAudio())return Promise.resolve(true);
  if(o.preserveAudioOnFocusLoss&&desired&&desired.kind==='video'){const a=active,item=desired.item,historyKind=desired.historyKind,p=a&&position(a);log('VIDEO','DISPLAY_AUDIO_FALLBACK','INFO');return request(item,'audio',p!==null&&p!==undefined?p:selected&&selected.position||0,historyKind,true);}
  return desired&&desired.kind==='video'?stop('hmi-focus-lost'):Promise.resolve(false);
 }
 function shutdown(){selected=null;cancelPrepared();closed=true;revision++;desired=null;queue.clear();state='closed';notify();return chain(()=>retire('shutdown'));}
 return {play:play,seekRelative:seekRelative,selectQueued:selectQueued,step:step,skip:skip,hideForClose:()=>{visible=false;},hide:hide,show:show,restoreVideo:restoreVideo,videoFocusLost:videoFocusLost,stop:stop,shutdown:shutdown,snapshot:snapshot,clusterSnapshot:clusterSnapshot,drawVideo:drawVideo,unpresentVideo:unpresentVideo,ownsAudioFocus:ownsAudioFocus,verifyAudioFocus,wheelIdentity};
}
module.exports={createSession:createSession};
