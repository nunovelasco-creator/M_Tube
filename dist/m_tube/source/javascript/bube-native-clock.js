'use strict';
// Bube video + the existing BMW AAC file player. BMW's sampled media clock
// is authoritative. This is a finite-track adapter, not progressive PCM.
// A qualified app-owned decoder port is still required on the real vehicle.
const status=require('./bube-status-contract'),ring=require('./bube-ring-port');
const MAX_START=180000,START_DRIFT=1.2,DRIFT_ENTER=1.8,DRIFT_EXIT=.65,DRIFT_HOLD=3000,SEEK_COOLDOWN=10000;
function start(o){
 if(!o||o.presentationVerified!==true||!o.engine||o.engine.verified!==true||o.engine.audioMode!=='oap-file'||typeof o.engine.open!=='function'||typeof o.openAudio!=='function'||typeof o.allowed!=='function'||typeof o.audioAllowed!=='function'||o.allowed()!==true||o.audioAllowed()!==true)throw Error('bube-engine-unqualified');
 const clock=status.create(o.id);
 let muxedProgress=null,phase='source',decoder=null,audio=null,picture=null,stopped=false,retired=false,why='stopped',snap=null,frameReady=false,firstFrame=false,clockReady=false,lastSeek=0,finish,prepared=false,presented=false,drawFailed=false;
 const cancel=new Promise(r=>{finish=r;});
 let presentedCandidate=null;const retiredDecoders=[];
 let retryPicture=false,lastVerified=null,lastVerifiedAt=0,userSeek=null,userSeekBase=null,userSeekAt=0;
 let releasePrepare;const prepareGate=new Promise(r=>{releasePrepare=r;});
 const beforePlay=()=>Promise.race([prepareGate,cancel.then(()=>{throw Error('bube-session-stopped');})]);
 const startAt=Number.isFinite(o.position)&&o.position>0?Math.min(o.position,86400):0;
 let audioStartedAt=0,sourceAt=0,decoderAt=0;
 const elapsed=(stage,key,t)=>{if(t)trace(stage,key+Math.min(999999,Math.max(0,Date.now()-t)),'INFO');};
 const wait=ms=>Promise.race([new Promise(r=>setTimeout(r,ms)),cancel]);
 const audioAllowed=()=>{try{return !stopped&&o.audioAllowed()===true;}catch(e){return false;}};
 const displayAllowed=()=>{try{return !stopped&&!retired&&o.allowed()===true;}catch(e){return false;}};
 function owns(){try{return !!(audioAllowed()&&audio&&audio.ownsAudioFocus()===true);}catch(e){return false;}}
 function position(){try{const p=owns()?audio.position():null;if(Number.isFinite(p)&&p>=0){lastVerified=p;lastVerifiedAt=Date.now();return p;}return null;}catch(e){return null;}}
 function switching(){try{return !!(audio&&audio.phase&&audio.phase()==='switching');}catch(e){return false;}}
 // Metadata may retain the last real sample during a known same-track OAP
 // handoff. This is not audio focus, a synthetic clock or a permission grant.
 function clusterPosition(){const p=position();if(p!==null)return p;if(!clockReady||!audioAllowed()||lastVerified===null)return null;const age=Date.now()-lastVerifiedAt;return age>=0&&(switching()&&age<=20000||owns()&&age<=1500)?lastVerified:null;}
 function seekRelative(delta){if(!displayAllowed()||!clockReady||!owns()||!audio||typeof audio.seekTo!=='function'||!Number.isFinite(delta))return false;const p=position(),d=duration();if(p===null||d===null)return false;const now=Date.now(),base=userSeek!==null&&userSeekBase!==null?userSeekBase:p;const target=Math.max(0,Math.min(Math.max(0,d-.25),base+delta));if(!audio.seekTo(target))return false;if(pictureSwitch)pictureSwitch.cancel();presentedCandidate=null;userSeek=target;userSeekBase=target;userSeekAt=now;trace('VIDEO','USER_SEEK','INFO');return true;}
 function duration(){try{const d=audio&&audio.duration();return Number.isFinite(d)&&d>0?d:null;}catch(e){return null;}}
 function trace(stage,code,level){if(o.log)try{o.log(stage,code,level);}catch(e){}}
 function redraw(){if(o.redraw)try{o.redraw();}catch(e){}}
 const pictureSwitch=typeof o.engine.fork==='function'?require('./tubehaus-picture-switch').create({fork:o.engine.fork,allowed:audioAllowed,visible:()=>displayAllowed()&&clockReady&&owns()&&userSeek===null&&!switching(),position,log:o.log,makePicture:d=>ring.create({file:d.file,record:o.record,allowed:displayAllowed,drop:o.drop})}):null;
 function switchQuality(q){if(!pictureSwitch||!decoder||!frameReady)return Promise.resolve(false);return pictureSwitch.start(decoder.source,q);}
 function stop(reason){if(stopped)return;position();stopped=true;if(pictureSwitch)pictureSwitch.stop();presentedCandidate=null;why=reason||'stopped';frameReady=false;if(picture)picture.close();if(audio)try{audio.stop(why);}catch(e){}finish();redraw();}
 function retire(){if(!owns()||position()===null)return false;if(!retired){if(pictureSwitch)pictureSwitch.cancel();presentedCandidate=null;retired=true;frameReady=false;if(picture)picture.unpresent();if(o.onPictureRetired)try{o.onPictureRetired();}catch(e){}redraw();}return true;}
 function restore(){if(!retired||!owns()||o.allowed()!==true)return false;retired=false;frameReady=false;retryPicture=true;phase='video';redraw();return true;}
 function check(){if(!audioAllowed())throw Error('bube-audio-authorization-lost');if(!retired&&!displayAllowed()&&!retire())throw Error('bube-display-revoked');}
 function startAudio(source){
  if(audio)return;if(!audioAllowed())throw Error('bube-audio-authorization-lost');
  phase='audio';audioStartedAt=Date.now();trace('AUDIO','OAP_TRANSFER_PARALLEL_START','INFO');redraw();
  audio=o.openAudio({allowed:audioAllowed,position:startAt,source,beforePlay});
  if(!audio||typeof audio.stop!=='function'||!audio.done||typeof audio.position!=='function'||typeof audio.duration!=='function'||typeof audio.ownsAudioFocus!=='function')throw Error('bube-audio-contract');
  Promise.resolve(audio.done).then(r=>stop(r&&r.reason||'bube-audio-ended'),()=>stop('bube-audio-output-failed'));
 }
 async function cmd(line){const r=await decoder.command(line);if(!r||r.ok!==true)throw Error('bube-command-failed');return r;}
 const done=(async()=>{
  try{
   trace('ENGINE','BUBE_ENGINE_SELECTED','INFO');sourceAt=Date.now();
   decoder=await o.engine.open({id:o.id,allowed:audioAllowed,quality:o.quality,videoCacheFrames:o.videoCacheFrames,preferMuxed:o.preferMuxed===true,preparedSource:o.preparedSource,log:o.log,onSourceReady:source=>{elapsed('VIDEO','BUBE_SOURCE_READY_MS_',sourceAt);startAudio(source);},onProgress:p=>{muxedProgress=Object.assign({},p,{stage:'muxed-transfer'});phase='audio';redraw();}});muxedProgress=null;
   if(!decoder||typeof decoder.command!=='function'||typeof decoder.close!=='function'||typeof decoder.file!=='string')throw Error('bube-engine-contract');
   check();decoderAt=Date.now();elapsed('VIDEO','BUBE_DECODER_OPEN_MS_',sourceAt);await cmd('sound off');check();
   picture=ring.create({file:decoder.file,record:o.record,allowed:displayAllowed,drop:o.drop});
   phase='audio';redraw();
   // Prepare the first frame concurrently with OAP transfer; the existing
   // native audio adapter retains its validation and waits for this frame.
   const prepare=(async()=>{
    trace('VIDEO','BUBE_PREBUFFER_START','INFO');
    await cmd('play '+o.id+' '+startAt.toFixed(3));check();
    await cmd('pause');
    const until=Date.now()+90000;
    let lastState='';
    while(!stopped){
     check();const raw=await cmd('status');if(stopped)break;
     if(decoder.failure&&decoder.failure())throw Error('video-'+decoder.failure());
     if(raw.state==='error')throw Error('bube-source-error');
     if(raw.state!==lastState){lastState=raw.state;if(['resolving','buffering','stalled','paused','playing'].includes(lastState))trace('VIDEO','BUBE_PRE_'+lastState.toUpperCase(),'INFO');}
     if(raw.id===o.id&&raw.state==='paused'&&Number.isInteger(raw.frames)&&raw.frames>0){
      const h=picture.read();if(!h||!h.seq){if(Date.now()>until)throw Error('bube-ring-not-ready');await wait(100);continue;}
      prepared=true;trace('VIDEO','BUBE_PREBUFFER_READY','INFO');elapsed('VIDEO','BUBE_PREBUFFER_MS_',decoderAt);releasePrepare();return;
     }
     if(Date.now()>until)throw Error('bube-prebuffer-timeout');
     await wait(100);
    }
    throw Error('bube-session-stopped');
   })();
   prepare.catch(e=>{if(!stopped)stop(String(e&&e.message||'bube-prebuffer-failed'));});
   // Older engines and the explicit muxed-cache experiment notify only here.
   if(!audio)startAudio(decoder.source);
   const deadline=Date.now()+MAX_START;
   while(!stopped&&position()===null){check();if(Date.now()>deadline)throw Error('bube-audio-start-timeout');await wait(100);}
   if(stopped)return {reason:why,position:lastVerified===null?startAt:lastVerified};
   check();if(duration()===null)throw Error('bube-audio-duration-unavailable');
   clockReady=true;phase='video';trace('AUDIO','OAP_CLOCK_ACTIVE','INFO');elapsed('AUDIO','OAP_FIRST_CLOCK_MS_',audioStartedAt);elapsed('AUDIO','OAP_START_TOTAL_MS_',sourceAt);redraw();
   if(!prepared)throw Error('bube-prebuffer-unverified');
   await cmd('resume');lastSeek=Date.now();trace('VIDEO','BUBE_RESUME','INFO');
   let lastGood=Date.now(),firstFrameDeadline=Date.now()+45000,driftSince=0,switchingVideo=false,recoveryAttempts=0,recoveryAt=0,recoveryLead=0,waitingFresh=false,frameBeforeSeek=0,stableSince=0;
   function resetPicture(){firstFrame=false;frameReady=false;firstFrameDeadline=Date.now()+45000;driftSince=0;stableSince=0;recoveryAttempts=0;recoveryAt=0;waitingFresh=false;phase='video';}
   async function align(p,d,lead){
    const h=picture.read();frameBeforeSeek=h?h.seq:0;waitingFresh=true;recoveryAt=Date.now();lastSeek=recoveryAt;recoveryAttempts++;stableSince=0;if(!firstFrame){frameReady=false;phase='video';}else phase='playing';
    if(!Number.isFinite(d)||d<=0)throw Error('bube-audio-duration-unavailable');
    const target=Math.max(0,Math.min(p+lead,Math.max(0,d-1)));
    trace('VIDEO','BUBE_SYNC_ATTEMPT_'+recoveryAttempts,'INFO');trace('VIDEO','BUBE_SYNC_LEAD_MS_'+Math.round(lead*1000),'INFO');await cmd('seek '+target.toFixed(3));await cmd('resume');redraw();
   }
   while(!stopped){
    check();if(retired){phase='playing';lastGood=Date.now();redraw();await wait(100);continue;}
    if(presentedCandidate&&pictureSwitch){const j=presentedCandidate;presentedCandidate=null;if(pictureSwitch.candidate()===j&&pictureSwitch.commit(j)){
     const oldDecoder=decoder,oldPicture=picture;decoder=j.decoder;picture=j.picture;oldPicture.close();retiredDecoders.push(Promise.resolve(oldDecoder.close()).catch(()=>{}));clock.clear();snap=null;waitingFresh=false;recoveryAttempts=0;lastSeek=Date.now();driftSince=0;stableSince=0;trace('VIDEO','TUBEHAUS_PICTURE_SWITCH_COMMITTED','INFO');
    }}
    const raw=await cmd('status');if(stopped)break;if(decoder.failure&&decoder.failure())throw Error('video-'+decoder.failure());check();
    if(raw.state==='error')throw Error('bube-source-error');
    snap=clock.update(raw);
    const p=position(),d=duration();
    if(userSeek!==null&&!switching()&&p!==null&&d!==null){const target=userSeek;if(Math.abs(p-target)<=1.5||Date.now()-userSeekAt>3500){userSeek=null;userSeekBase=null;resetPicture();await align(p,d,0);await wait(100);continue;}lastGood=Date.now();await wait(100);continue;}
    if(switching()){
     if(pictureSwitch)pictureSwitch.cancel();presentedCandidate=null;
     // The existing OAP route is replacing its validated file. Pause only the
     // decoder once and leave the last available same-track frame registered.
     if(!switchingVideo){if(['playing','buffering','stalled','resolving'].includes(raw.state))await cmd('pause');switchingVideo=true;trace('VIDEO','BUBE_OAP_HANDOFF_HOLD','INFO');}
     phase=firstFrame?'playing':'buffering';lastGood=Date.now();driftSince=0;stableSince=0;
    }else if(p===null){
     // A short missing clock sample must not tear down the video registration.
     // Real audio-focus loss still stops the session, as before.
     if(Date.now()-lastGood>3000)throw Error('bube-audio-focus-lost');
     driftSince=0;
    }else{
     if(retryPicture){retryPicture=false;switchingVideo=false;resetPicture();await align(p,d,0);await wait(100);continue;}
     if(switchingVideo){
      switchingVideo=false;driftSince=0;stableSince=0;lastGood=Date.now();
      if(!firstFrame){resetPicture();await align(p,d,0);}
      else{const gap=snap&&snap.position!==null?Math.abs(p-snap.position):Infinity;
       if(gap>DRIFT_ENTER&&Date.now()-lastSeek>=SEEK_COOLDOWN&&p<d-1)await align(p,d,recoveryLead);
       else{await cmd('resume');trace('VIDEO','BUBE_OAP_HANDOFF_RESUME','INFO');}
      }
      redraw();await wait(100);continue;
     }
     lastGood=Date.now();
     if(snap&&snap.duration!==null&&d!==null&&Math.abs(snap.duration-d)>Math.max(1.5,d*.02))throw Error('bube-track-duration-mismatch');
     if(retired){phase='playing';redraw();await wait(100);continue;}
     const signed=snap&&snap.position!==null?p-snap.position:null,delta=signed===null?Infinity:Math.abs(signed);
     const state=snap&&snap.state;
     const h=snap&&snap.pictureReady?picture.read():null;
     const fresh=!!(h&&h.seq&&(!waitingFresh||h.seq!==frameBeforeSeek));
     if(waitingFresh&&fresh){
      waitingFresh=false;const delay=Math.min(5,Math.max(0,(Date.now()-recoveryAt)/1000));
      recoveryLead=recoveryLead?recoveryLead*.65+delay*.35:delay;
     }
     if(!firstFrame&&fresh&&delta<=START_DRIFT&&displayAllowed()){
      firstFrame=true;phase='playing';frameReady=true;trace('VIDEO','BUBE_FIRST_FRAME','INFO');
     }
     if(firstFrame){
      // A seek or small clock error is not loss of the display grant. Keep
      // showing this session's ring instead of flashing a loading message.
      frameReady=displayAllowed();phase='playing';
     }
     if(fresh&&delta<=DRIFT_EXIT){
      driftSince=0;if(!stableSince)stableSince=Date.now();
      if(Date.now()-stableSince>=3000)recoveryAttempts=0;
     }else{
      stableSince=0;if(delta>(firstFrame?DRIFT_ENTER:START_DRIFT)||!fresh){if(!driftSince)driftSince=Date.now();}
     }
     const elapsedRecovery=Date.now()-lastSeek;
     const due=!firstFrame?
      (state==='paused'&&elapsedRecovery>1500||state==='playing'&&Number.isFinite(delta)&&delta>START_DRIFT&&driftSince&&Date.now()-driftSince>1000&&elapsedRecovery>2500||
       ['buffering','stalled'].includes(state)&&elapsedRecovery>12000||!fresh&&['playing','paused'].includes(state)&&elapsedRecovery>8000):
      (elapsedRecovery>=SEEK_COOLDOWN&&driftSince&&Date.now()-driftSince>=DRIFT_HOLD&&
       (state==='paused'||state==='playing'&&Number.isFinite(delta)&&delta>DRIFT_ENTER||!fresh&&['buffering','stalled','playing'].includes(state)&&elapsedRecovery>15000));
     if(due&&recoveryAttempts<4&&p<d-1){
      const lead=Number.isFinite(signed)&&signed>DRIFT_ENTER?Math.min(5,Math.max(recoveryLead,recoveryAttempts?Math.min(2,signed):0)):0;
      await align(p,d,lead);driftSince=0;continue;
     }
     if((!firstFrame&&Date.now()>firstFrameDeadline)||(recoveryAttempts>=4&&elapsedRecovery>15000&&(!fresh||delta>DRIFT_ENTER))){
      trace('VIDEO','BUBE_SYNC_EXHAUSTED_AUDIO_RETAINED','ERROR');
      if(!retire())throw Error('bube-first-frame-timeout');
      phase='playing';if(['playing','buffering','stalled','resolving'].includes(raw.state))try{await cmd('pause');}catch(e){}redraw();
     }
    }
    redraw();await wait(100);
   }
  }catch(e){if(!stopped)stop(String(e&&e.message||'bube-session-failed'));}
  finally{
   if(!stopped)stop(why);
   if(picture)picture.close();
   if(audio)try{await audio.done;}catch(e){}
   if(decoder){try{await decoder.command('stop');}catch(e){}try{await decoder.close();}catch(e){why='bube-release-failed';}}
   await Promise.all(retiredDecoders);clock.clear();snap=null;redraw();
  }
  return {reason:why,position:lastVerified===null?startAt:lastVerified};
 })();
 return {done,stop,position,clusterPosition,duration,seekRelative,switchQuality,canPrefetch:()=>clockReady&&owns()&&!!(audio&&audio.canPrefetch&&audio.canPrefetch()),phase:()=>phase,transportState:()=>snap?{state:snap.state,cache:snap.cache}:null,progress:()=>{const p=muxedProgress||(audio&&typeof audio.progress==='function'?audio.progress():null);return snap&&snap.cache?Object.assign({},p||{},{cache:snap.cache}):p;},verifyAudioFocus:()=>clockReady&&audioAllowed()&&audio?(audio.verifyAudioFocus?audio.verifyAudioFocus():owns()):false,ownsAudioFocus:()=>clockReady&&owns(),retainAudio:retire,resumeVideo:restore,
  unpresent:()=>{if(picture)picture.unpresent();},draw:(cv,r)=>{if(!frameReady||!displayAllowed()||!picture)return false;const j=pictureSwitch&&pictureSwitch.candidate();if(j&&j.picture.draw(cv,r)){presentedCandidate=j;return true;}const ok=picture.draw(cv,r);if(ok&&!presented){presented=true;trace('VIDEO','BUBE_FRAME_PRESENTED','INFO');}else if(!ok&&!drawFailed){drawFailed=true;trace('VIDEO','BUBE_FRAME_DRAW_FAILED','ERROR');}return !!ok;}};
}
module.exports={start:start};
