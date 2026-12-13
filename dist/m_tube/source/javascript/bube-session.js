'use strict';
// Lifecycle adapter for the original Bube daemon. The platform supplies an
// owned private daemon plus independently verified music-route ownership.
// Decoder status alone is not permission to output sound or display video.
const status=require('./bube-status-contract'),ring=require('./bube-ring-port');
function start(o){
 if(!o||o.presentationVerified!==true||!o.engine||o.engine.verified!==true||typeof o.engine.open!=='function'||typeof o.allowed!=='function'||typeof o.audioAllowed!=='function'||o.allowed()!==true||o.audioAllowed()!==true)throw Error('bube-engine-unqualified');
 const clock=status.create(o.id);
 let h=null,picture=null,stopped=false,retired=false,why='stopped',last=null,firstAudio=false,firstFrame=false,finish,phase='source',lastPosition=null,lastDuration=null,buffered=null,startedAt=Date.now();
 const cancel=new Promise(r=>{finish=r;});
 const sleep=ms=>Promise.race([new Promise(r=>setTimeout(r,ms)),cancel]);
 const audioAllowed=()=>{try{return !stopped&&o.audioAllowed()===true;}catch(e){return false;}};
 const displayAllowed=()=>{try{return !stopped&&!retired&&o.allowed()===true;}catch(e){return false;}};
 const owns=()=>{try{return audioAllowed()&&h&&typeof h.ownsAudioFocus==='function'&&h.ownsAudioFocus()===true;}catch(e){return false;}};
 function trace(stage,code,level){if(o.log)try{o.log(stage,code,level);}catch(e){}}
 function redraw(){if(o.redraw)try{o.redraw();}catch(e){}}
 function stop(reason){if(stopped)return;stopped=true;why=reason||'stopped';if(picture)picture.close();finish();redraw();}
 function retainAudio(){if(!owns()||!last||!last.hasAudio)return false;if(!retired){retired=true;if(picture)picture.unpresent();if(o.onPictureRetired)try{o.onPictureRetired();}catch(e){}redraw();}return true;}
 function resumeVideo(){if(!retired||!owns()||!last||!last.hasAudio||o.allowed()!==true)return false;retired=false;redraw();return true;}
 function check(){if(!audioAllowed())throw Error('bube-audio-authorization-lost');if(!retired&&!displayAllowed()&&!retainAudio())throw Error('bube-display-revoked');}
 async function cmd(line){const r=await h.command(line);if(!r||r.ok!==true)throw Error('bube-command-failed');return r;}
 const done=(async()=>{
  try{
   trace('ENGINE','BUBE_ENGINE_SELECTED','INFO');
   h=await o.engine.open({id:o.id,allowed:audioAllowed,metadata:o.metadata,quality:o.quality,log:o.log});
   if(!h||typeof h.command!=='function'||typeof h.close!=='function'||typeof h.ownsAudioFocus!=='function'||typeof h.file!=='string')throw Error('bube-engine-contract');
   check();if(!owns())throw Error('bube-audio-route-unavailable');
   picture=ring.create({file:h.file,record:o.record,allowed:displayAllowed,drop:o.drop});
   // The port owns sound routing and gain policy. Do not send forced volume,
   // sign-in, account relay, remote logs or device-selection commands here.
   const seek=Number.isFinite(o.position)&&o.position>0?Math.min(o.position,86400):0;
   await cmd('play '+o.id+' '+seek.toFixed(3));check();
   const started=Date.now();let healthyAt=started;phase='buffering';
   while(!stopped){
    check();const raw=await cmd('status');check();
    const failure=typeof h.failure==='function'&&h.failure();if(failure)throw Error(failure);
    if(raw.state==='error')throw Error('bube-source-error');
    if(raw.audio==='failed')throw Error('bube-audio-output-failed');
    if(raw.state==='ended'&&firstAudio){stop('ended');break;}
    last=clock.update(raw);if(last&&last.position!==null)lastPosition=last.position;if(last&&last.duration!==null)lastDuration=last.duration;
    buffered=Number.isFinite(raw.buffered)&&raw.buffered>=0?raw.buffered:null;phase=raw.state==='playing'&&last&&last.hasAudio?'playing':raw.state==='stalled'?'buffering':raw.state==='playing'?'buffering':raw.state;
    if(last&&last.hasAudio&&owns()){healthyAt=Date.now();if(!firstAudio){firstAudio=true;trace('AUDIO','BUBE_AUDIO_ACTIVE','INFO');}}
    else if(firstAudio&&!owns())throw Error('bube-audio-focus-lost');
    if(last&&last.pictureReady&&firstAudio&&!firstFrame){firstFrame=true;trace('VIDEO','BUBE_FIRST_FRAME','INFO');trace('VIDEO','BUBE_START_MS_'+Math.min(999999,Date.now()-startedAt),'INFO');}
    if(Date.now()-healthyAt>120000)throw Error('bube-buffer-timeout');
    redraw();await sleep(100);
   }
  }catch(e){if(!stopped)stop(String(e&&e.message||'bube-session-failed'));}
  finally{
   if(picture)picture.close();
   if(h){try{await h.command('stop');}catch(e){}try{await h.close();}catch(e){why='bube-release-failed';}}
   clock.clear();last=null;redraw();
  }
  return {reason:why,position:lastPosition,duration:lastDuration,started:firstAudio};
 })();
 return {done:done,stop:stop,phase:()=>phase,progress:()=>({stage:'progressive',buffered:buffered}),position:()=>firstAudio&&owns()?clock.position():null,duration:()=>clock.duration(),
  ownsAudioFocus:()=>!!(firstAudio&&last&&last.hasAudio&&owns()),retainAudio:retainAudio,resumeVideo:resumeVideo,
  unpresent:()=>{if(picture)picture.unpresent();},draw:(cv,r)=>!!(firstAudio&&last&&last.pictureReady&&displayAllowed()&&picture&&picture.draw(cv,r))};
}
module.exports={start:start};
