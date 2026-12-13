'use strict';
// A single progressive browser session. Its audio endpoint must be supplied
// by an independently verified host. Browser decoding alone is not BMW audio.
const engine=require('./browser-engine'),output=require('./video-output'),relay=require('./media-relay');
function start(o){
 if(!o||o.presentationVerified!==true||typeof o.allowed!=='function'||o.allowed()!==true||
    typeof o.audioAllowed!=='function'||o.audioAllowed()!==true||!o.audioPort||o.audioPort.verified!==true||typeof o.audioPort.open!=='function'||
    typeof o.source!=='function'||typeof o.redraw!=='function')throw Error('browser-native-ports-unavailable');
 const w=o.width,h=o.height;
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<16||h<16||w>1280||h>720||w%2||h%2)throw Error('browser-frame-size');
 let stopped=false,retired=false,why='stopped',request=null,media=null,browser=null,surface=null,route=null,position=null,duration=null,started=false,timer=null,wake,pictureEpoch=0;
 const cancelled=new Promise(r=>{wake=r;});
 const audioAllowed=()=>{try{return !stopped&&o.audioAllowed()===true;}catch(e){return false;}};
 const pictureAllowed=()=>{try{return audioAllowed()&&!retired&&o.allowed()===true;}catch(e){return false;}};
 function permitted(){
  if(!audioAllowed())return false;
  if(retired||pictureAllowed())return true;
  if(o.continueAudioOnHide===true&&started)return retainAudio();
  return false;
 }
 function owns(){try{return audioAllowed()&&!!route&&route.ownsAudioFocus()===true;}catch(e){return false;}}
 function retirePicture(){if(!retired)pictureEpoch++;retired=true;if(surface){surface.stop();surface=null;}try{o.redraw();}catch(e){}}
 function makeSurface(){return output.createVideoOutput({width:w,height:h,root:o.shmRoot,record:o.record,allowed:pictureAllowed,redraw:o.redraw,drop:o.dropVideo});}
 function resumeVideo(){
  if(stopped||!retired||!started||!owns())return false;
  try{if(o.allowed()!==true)return false;retired=false;pictureEpoch++;surface=makeSurface();o.redraw();return true;}
  catch(e){retirePicture();return false;}
 }
 function stop(reason){
  if(stopped)return;stopped=true;why=reason||'stopped';wake(null);clearInterval(timer);retirePicture();
  if(request)try{request.cancel();}catch(e){}
  if(browser)browser.stop(why).catch(()=>{});
  if(media)try{media.stop();}catch(e){}
  if(route)try{route.stop(why);}catch(e){}
 }
 function retainAudio(){if(stopped||!started||!audioAllowed()||!owns())return false;if(!retired){retirePicture();if(typeof o.onPictureRetired==='function')try{o.onPictureRetired();}catch(e){}}return true;}
 function ensure(){if(!permitted()||!owns())throw Error('browser-audio-or-display-revoked');const err=media&&media.failure&&media.failure();if(err)throw Error(err);}
 const now=()=>{const t=process.hrtime();return t[0]*1000+t[1]/1000000;};
 function tick(ms){return Promise.race([new Promise(r=>setTimeout(r,Math.max(0,ms===undefined?70:ms))),cancelled]);}
 function trace(stage,code,level){if(typeof o.log==='function')try{o.log(stage,code,level);}catch(e){}}
 let firstPicture=false,firstSound=false;
 const done=(async()=>{
  try{
   // Open exactly the port that belongs to this application. Never acquire a
   // generic or occupied audio device based on its name or a renderer flag.
   route=await o.audioPort.open({sampleRate:48000,channels:2,format:'s16le',allowed:audioAllowed,metadata:o.metadata||{}});
   if(!route||!['write','ownsAudioFocus','stop'].every(k=>typeof route[k]==='function')||!route.done||typeof route.done.then!=='function')throw Error('browser-audio-port-invalid');
   route.done.then(()=>{if(!stopped)stop('browser-audio-focus-lost');},()=>{if(!stopped)stop('browser-audio-focus-lost');});
   ensure();
   request=o.source(permitted);
   if(!request||!request.promise||typeof request.cancel!=='function')throw Error('browser-source-unavailable');
   const source=await Promise.race([request.promise,cancelled]);request=null;ensure();trace('VIDEO','SOURCE_READY','INFO');
   // A selected ordinary direct source, either muxed or an independent pair.
   // No fallback on a provider refusal and no claim that SABR is direct.
   if(!source||typeof source.url!=='string')throw Error('browser-source-unavailable');
   if(source.muxed===true||source.url===source.audioUrl){
    media=relay.start({url:source.url,allowed:permitted,transport:o.transport,userAgent:source.userAgent,browserPage:true});
   }else{
    media=require('./adaptive-browser-relay').start({source:source,allowed:permitted,transport:o.transport,ffmpeg:o.ffmpeg});
    media.done.then(r=>{if(!stopped)stop(r.reason);});
   }
   const url=await media.ready;ensure();
   browser=engine.start({binary:o.binary,installedRuntime:o.installedRuntime===true,root:o.root,url:url,width:w,height:h,allowed:permitted,diagnostic:o.diagnostic});
   browser.done.then(r=>{if(!stopped)stop(r.reason);});
   await browser.ready;ensure();
   surface=makeSurface();
   // Fail closed on focus loss even while waiting for a browser response.
   timer=setInterval(()=>{if(!permitted()||!owns())stop('browser-audio-or-display-revoked');},100);
   const deadline=Date.now()+15000;
   for(;;){ensure();const s=await browser.snapshot();if(s&&s.width>0)break;if(Date.now()>deadline)throw Error('browser-media-start-timeout');await tick();}
   if(!await browser.play())throw Error('browser-media-start-failed');
   started=true;trace('BROWSER','START','INFO');
   for(;;){
    const begin=now(),picture=pictureAllowed(),epoch=pictureEpoch;
    ensure();const p=await browser.packet(w,h,picture);ensure();
    if(p.error!==null&&p.error!==undefined)throw Error('browser-media-error');
    if(p.dropped)throw Error('browser-audio-buffer-overrun');
    if(p.pcm.length&&route.write(p.pcm)!==true)throw Error('browser-audio-write-failed');
    if(p.pcm.length&&!firstSound){firstSound=true;trace('AUDIO','PCM_READY','INFO');}
    position=p.position;
    if(Number.isFinite(p.duration)&&p.duration>0)duration=p.duration;
    if(p.frame&&surface&&epoch===pictureEpoch&&pictureAllowed()){if(!surface.frame(p.frame))throw Error('browser-video-output-failed');if(!firstPicture){firstPicture=true;trace('VIDEO','FIRST_FRAME','INFO');}o.redraw();}
    if(p.ended){stop('ended');break;}
    // Target 25 updates/sec, including conversion and IPC time, rather
    // than adding a fixed 70ms delay after each frame. Keep one request in
    // flight and a slower cadence for audio-only playback.
    await tick((picture?40:70)-(now()-begin));
   }
  }catch(e){if(!stopped)stop((media&&media.failure&&media.failure())||String(e&&e.message||'browser-playback-error').slice(0,120));}
  finally{
   if(!stopped)stop('stopped');
   if(browser)await browser.done.catch(()=>{});
   if(media&&media.done)await media.done.catch(()=>{});
   if(route){try{route.stop(why);}catch(e){}if(route.done)await Promise.resolve(route.done).catch(()=>{});}
  }
  return {reason:why};
 })();
 return {done:done,stop:stop,position:()=>position,duration:()=>duration,ownsAudioFocus:()=>started&&owns(),
  retainAudio:retainAudio,resumeVideo:resumeVideo,unpresent:()=>{if(surface)surface.unpresent();},
  draw:(cv,r)=>!!(surface&&pictureAllowed()&&owns()&&surface.draw(cv,r.x,r.y,r.w,r.h,r.zoom))};
}
module.exports={start:start};
