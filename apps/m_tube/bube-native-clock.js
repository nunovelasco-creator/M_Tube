'use strict';
// Bube video + the existing BMW AAC file player. BMW's sampled media clock
// is authoritative. This is a finite-track adapter, not progressive PCM.
// A qualified app-owned decoder port is still required on the real vehicle.
const status=require('./bube-status-contract'),ring=require('./bube-ring-port');
const MAX_START=180000,MAX_DRIFT=.85;
function start(o){
 if(!o||o.presentationVerified!==true||!o.engine||o.engine.verified!==true||o.engine.audioMode!=='oap-file'||typeof o.engine.open!=='function'||typeof o.openAudio!=='function'||typeof o.allowed!=='function'||typeof o.audioAllowed!=='function'||o.allowed()!==true||o.audioAllowed()!==true)throw Error('bube-engine-unqualified');
 const clock=status.create(o.id);
 let phase='source',decoder=null,audio=null,picture=null,stopped=false,retired=false,why='stopped',snap=null,frameReady=false,firstFrame=false,clockReady=false,lastSeek=0,finish;
 const cancel=new Promise(r=>{finish=r;});
 const wait=ms=>Promise.race([new Promise(r=>setTimeout(r,ms)),cancel]);
 const audioAllowed=()=>{try{return !stopped&&o.audioAllowed()===true;}catch(e){return false;}};
 const displayAllowed=()=>{try{return !stopped&&!retired&&o.allowed()===true;}catch(e){return false;}};
 function owns(){try{return !!(audioAllowed()&&audio&&audio.ownsAudioFocus()===true);}catch(e){return false;}}
 function position(){try{const p=owns()?audio.position():null;return Number.isFinite(p)&&p>=0?p:null;}catch(e){return null;}}
 function duration(){try{const d=audio&&audio.duration();return Number.isFinite(d)&&d>0?d:null;}catch(e){return null;}}
 function trace(stage,code,level){if(o.log)try{o.log(stage,code,level);}catch(e){}}
 function redraw(){if(o.redraw)try{o.redraw();}catch(e){}}
 function stop(reason){if(stopped)return;stopped=true;why=reason||'stopped';frameReady=false;if(picture)picture.close();if(audio)try{audio.stop(why);}catch(e){}finish();redraw();}
 function retire(){if(!owns()||position()===null)return false;if(!retired){retired=true;frameReady=false;if(picture)picture.unpresent();if(o.onPictureRetired)try{o.onPictureRetired();}catch(e){}redraw();}return true;}
 function restore(){if(!retired||!owns()||o.allowed()!==true)return false;retired=false;frameReady=false;redraw();return true;}
 function check(){if(!audioAllowed())throw Error('bube-audio-authorization-lost');if(!retired&&!displayAllowed()&&!retire())throw Error('bube-display-revoked');}
 async function cmd(line){const r=await decoder.command(line);if(!r||r.ok!==true)throw Error('bube-command-failed');return r;}
 const done=(async()=>{
  try{
   trace('ENGINE','BUBE_ENGINE_SELECTED','INFO');
   decoder=await o.engine.open({id:o.id,allowed:audioAllowed,quality:o.quality,log:o.log});
   if(!decoder||typeof decoder.command!=='function'||typeof decoder.close!=='function'||typeof decoder.file!=='string')throw Error('bube-engine-contract');
   check();await cmd('sound off');check();
   picture=ring.create({file:decoder.file,record:o.record,allowed:displayAllowed,drop:o.drop});
   const startAt=Number.isFinite(o.position)&&o.position>0?Math.min(o.position,86400):0;
   phase='audio';redraw();
   audio=o.openAudio({allowed:audioAllowed,position:startAt,source:decoder.source});
   if(!audio||typeof audio.stop!=='function'||!audio.done||typeof audio.position!=='function'||typeof audio.duration!=='function'||typeof audio.ownsAudioFocus!=='function')throw Error('bube-audio-contract');
   Promise.resolve(audio.done).then(r=>stop(r&&r.reason||'bube-audio-ended'),()=>stop('bube-audio-output-failed'));
   const deadline=Date.now()+MAX_START;
   while(!stopped&&position()===null){check();if(Date.now()>deadline)throw Error('bube-audio-start-timeout');await wait(100);}
   if(stopped)return {reason:why};
   check();if(duration()===null)throw Error('bube-audio-duration-unavailable');
   clockReady=true;phase='video';trace('AUDIO','OAP_CLOCK_ACTIVE','INFO');redraw();
   await cmd('play '+o.id+' '+position().toFixed(3));lastSeek=Date.now();
   let lastGood=Date.now(),firstFrameDeadline=Date.now()+45000;
   while(!stopped){
    check();const raw=await cmd('status');if(stopped)break;if(decoder.failure&&decoder.failure())throw Error('video-'+decoder.failure());check();
    if(raw.state==='error')throw Error('bube-source-error');
    snap=clock.update(raw);
    const p=position(),d=duration();
    if(p===null){frameReady=false;if(picture)picture.unpresent();if(Date.now()-lastGood>3000)throw Error('bube-audio-focus-lost');}
    else{
     lastGood=Date.now();
     if(snap&&snap.duration!==null&&d!==null&&Math.abs(snap.duration-d)>Math.max(1.5,d*.02))throw Error('bube-track-duration-mismatch');
     const delta=snap&&snap.position!==null?Math.abs(snap.position-p):Infinity;
     frameReady=!!(snap&&snap.pictureReady&&delta<=MAX_DRIFT&&displayAllowed());
     if(frameReady&&!firstFrame){firstFrame=true;phase='playing';trace('VIDEO','BUBE_FIRST_FRAME','INFO');}
     if(!firstFrame&&!retired&&Date.now()>firstFrameDeadline)throw Error('bube-first-frame-timeout');
     if(!frameReady&&picture)picture.unpresent();
     // Correct only the owned video session, never restart/seek the BMW audio.
     if(!retired&&snap&&['playing','ended','paused'].includes(snap.state)&&delta>MAX_DRIFT&&Date.now()-lastSeek>1800&&p<d-.25){
      frameReady=false;await cmd('seek '+p.toFixed(3));lastSeek=Date.now();trace('VIDEO','BUBE_CLOCK_SYNC','INFO');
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
   clock.clear();snap=null;redraw();
  }
  return {reason:why};
 })();
 return {done,stop,position,duration,phase:()=>phase,progress:()=>audio&&typeof audio.progress==='function'?audio.progress():null,ownsAudioFocus:()=>clockReady&&owns(),retainAudio:retire,resumeVideo:restore,
  unpresent:()=>{if(picture)picture.unpresent();},draw:(cv,r)=>!!(frameReady&&displayAllowed()&&picture&&picture.draw(cv,r))};
}
module.exports={start:start};
