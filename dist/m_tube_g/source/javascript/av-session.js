'use strict';
// Independent bounded AV trial: local AAC through BMW, frames through GPU transport.
// No other player app, no firmware modifications, no override of vehicle or foreground gates.
const fs=require('fs'),path=require('path'),child=require('child_process');
const relay=require('./media-relay'),aac=require('./aac-file'),output=require('./video-output'),frames=require('./frame-buffer'),sabr=require('./sabr-input');
// The 4K source is decoded and fitted to the 720-line ID7 panel. Keep raw queues bounded.
function profile(source){const h=source.height>=720?720:source.height>=480?480:360,w=2*Math.round(h*8/9),fps=Math.min(30,Math.max(1,Math.round(Number(source.fps)||30)));return {w:w,h:h,fps:fps};}
function start(o){
 if(!o||typeof o.allowed!=='function'||o.allowed()!==true||typeof o.openAudio!=='function')throw Error('Parked video presentation unavailable');
 const dir=fs.mkdtempSync(path.join(o.root,'av-session-')),audio=path.join(dir,'track.m4a');
 let stopped=false,reason='stopped',request=null,proc=null,decoder=null,player=null,surface=null,timer=null,ready=false,lastPos=null,finished=false,failed=false,buf=null,previous=null,frameIndex=-1,shown=-1,decoderDone=Promise.resolve(),soundReady=Promise.resolve(),videoRelay=null,audioRelay=null,videoURL=null,staged=null;
 let videoRetired=false,duration=null;
 let W=1280,H=720,FPS=30,SIZE=W*H*3/2,black=null,format='mov';
 const allowed=()=>{try{return !stopped&&o.allowed()===true;}catch(e){return false;}};
 const independentAudio=()=>{try{return !stopped&&typeof o.audioAllowed==='function'&&o.audioAllowed()===true;}catch(e){return false;}};
 const audioAllowed=()=>videoRetired||o.continueAudioOnHide===true&&player?independentAudio():allowed();
 function playbackAllowed(){
  if(videoRetired)return independentAudio();
  if(allowed())return true;
  // Focus can disappear before RHMI delivers its callback. Retire only the
  // picture if the session already owns an independent audio handoff.
  return o.continueAudioOnHide===true&&retainAudio();
 }
 function check(){if(!allowed())throw Error('Video presentation unavailable');}
 function makeSurface(){return output.createVideoOutput({width:W,height:H,allowed:allowed,record:o.record,redraw:o.redraw,drop:o.dropVideo,root:o.shmRoot});}
 function blockReason(){return o.blockedReason&&o.blockedReason()||'video-not-parked';}
 function transferFailure(){const a=audioRelay&&audioRelay.failure(),v=videoRelay&&videoRelay.failure();return a?'audio-'+a:v?'video-'+v:null;}
 function stop(r){if(stopped)return;stopped=true;reason=r||'stopped';clearInterval(timer);timer=null;previous=null;
  function safely(fn){try{fn();}catch(e){}}
  if(surface)safely(()=>surface.stop());if(request)safely(()=>request.cancel());if(videoRelay)safely(()=>videoRelay.stop());if(audioRelay)safely(()=>audioRelay.stop());
  if(decoder&&decoder.stdout)safely(()=>decoder.stdout.resume());
  for(const p of [proc,decoder])if(p)safely(()=>p.kill('SIGKILL'));if(player)safely(()=>player.stop(reason));safely(o.redraw);
 }
 const input=(url,demuxer)=>['-nostdin','-hide_banner','-loglevel','error','-protocol_whitelist','http,tcp,file,pipe','-rw_timeout','30000000','-threads','2','-f',demuxer||'mov','-i',url];
 function extract(url){return new Promise((resolve,reject)=>{
  check();proc=child.execFile(o.ffmpeg,input(url).concat(['-map','0:a:0','-vn','-sn','-dn','-c:a','copy','-movflags','+faststart','-fs',String(require('./audio-spool').MAX_BYTES),'-f','mp4',audio]),{timeout:180000,maxBuffer:65536,killSignal:'SIGKILL'},err=>{proc=null;err?reject(Error('AAC preparation failed')):resolve();});
 });}
 function decode(){
  check();
  decoder=child.spawn(o.ffmpeg,input(videoURL,format).concat(['-map','0:v:0','-an','-sn','-dn','-vf','fps='+FPS+',scale='+W+':'+H+':force_original_aspect_ratio=decrease,pad='+W+':'+H+':(ow-iw)/2:(oh-ih)/2,scale='+W+':'+H+':out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','rawvideo','-f','rawvideo','pipe:1']),{stdio:['ignore','pipe','ignore']});
  decoderDone=new Promise(resolve=>{
   decoder.on('error',()=>{failed=true;resolve();});
   decoder.on('close',code=>{finished=true;if(code!==0&&!stopped)failed=true;decoder=null;resolve();});
  });
  decoder.stdout.on('data',b=>{
   if(!playbackAllowed()){stop(videoRetired?'audio-authorization-lost':blockReason());return;}
   if(!buf.push(b)){stop('decoder-buffer-limit');return;}
   if(buf.size()>=SIZE*6)decoder.stdout.pause();
  });
  decoder.stdout.on('error',()=>{if(!stopped&&!videoRetired)stop('decoder-output-error');});
 }
 function blank(){
  if(ready&&surface&&allowed()){
   surface.frame(black);
   // Remove the renderer registration immediately, without waiting for the
   // central UI to redraw. Keep decoding so a valid audio clock can resume.
   surface.unpresent();
  }
  ready=false;shown=-1;
 }
 function retainAudio(){
  if(stopped||!player||!independentAudio())return false;
  if(videoRetired)return true;
  // Production may be between playFile and the first native clock sample.
  // The actual audio adapter continues to enforce its own route ownership.
  if(o.continueAudioOnHide!==true){try{if(typeof player.ownsAudioFocus!=='function'||player.ownsAudioFocus()!==true)return false;}catch(e){return false;}}
  // Retire only the picture. The already owned BMW audio route and clock stay alive.
  videoRetired=true;ready=false;shown=-1;
  if(surface){try{surface.stop();}catch(e){}surface=null;}
  // Keep the bounded decoder aligned to the native audio clock, but do not
  // allocate, register or draw a display surface while presentation is lost.
  if(typeof o.onPictureRetired==='function')try{o.onPictureRetired();}catch(e){}
  return true;
 }
 function resumeVideo(){
  if(!videoRetired||stopped||failed||!player||!allowed()||!audioAllowed())return false;
  try{if(player.ownsAudioFocus()!==true)return false;surface=makeSurface();videoRetired=false;ready=false;shown=-1;tick();return !stopped;}
  catch(e){if(surface)surface.stop();surface=null;videoRetired=true;return false;}
 }
 function tick(){
  if(!playbackAllowed()){stop(videoRetired?'audio-authorization-lost':blockReason());return;}
  if(failed){if(!videoRetired)stop(transferFailure()||'video-decoder-error');return;}
  if(!player)return;
  const pos=player.position();
  if(!Number.isFinite(pos)||pos<0){if(!videoRetired){if(lastPos!==null)blank();o.redraw();}return;}
  lastPos=pos;const target=Math.floor(pos*FPS);
  let frame=null;
  while(frameIndex<target&&buf.size()>=SIZE){frame=buf.shift(SIZE);frameIndex++;}
  if(decoder&&buf.size()<SIZE*2)decoder.stdout.resume();
  if(frame)previous=frame;
  if(videoRetired)return;
  // A fresh BMW audio clock sample may be a little behind its extrapolated
  // position. Do not remove a valid frame for this short correction.
  const backwardsGrace=Math.ceil(FPS*.12);
  if(frameIndex===target&&previous&&(!ready||frame)){
   ready=surface.frame(previous);shown=ready?target:-1;
  }else if(shown<0||target-shown>Math.ceil(FPS*.25)||shown-target>backwardsGrace){
   blank();
  }
  if(finished&&buf.size()<SIZE&&target>frameIndex)blank();
  o.redraw();
 }
 function trace(stage,code,level){if(typeof o.log==='function')try{o.log(stage,code,level);}catch(e){}}
 const done=(async()=>{
  try{
   timer=setInterval(()=>{if(!allowed())stop(blockReason());else if(transferFailure())stop(transferFailure());},50);
   request=o.resolve(allowed);const source=await request.promise;request=null;check();trace('VIDEO','SOURCE_READY','INFO');
   const p=profile(source);W=p.w;H=p.h;FPS=p.fps;SIZE=W*H*3/2;buf=frames.createFrameBuffer(SIZE*12);black=Buffer.alloc(SIZE,128);black.fill(16,0,W*H);format=source.container==='webm'?'matroska':'mov';if(o.report)o.report({sourceHeight:source.height,codec:source.codec,outputWidth:W,outputHeight:H,fps:FPS});
   let urls;
   if(source.sabrResponse||source.sabrWindows){
    staged=sabr.stage(source,dir,allowed);urls=[staged.video,staged.audio];
   }else{
    videoRelay=relay.start({url:source.url,allowed:playbackAllowed,transport:o.transport,userAgent:source.userAgent});audioRelay=relay.start({url:source.audioUrl,allowed:allowed,transport:o.transport,userAgent:source.audioUserAgent});
    urls=await Promise.all([videoRelay.ready,audioRelay.ready]);
   }
   check();videoURL=urls[0];
   surface=makeSurface();
   // Independent audio and video pipelines: begin decoding while the validated
   // audio file is prepared. The first frame holds still until the audio clock starts.
   decode();trace('DECODER','START','INFO');
   soundReady=(async()=>{await extract(urls[1]);check();if(audioRelay)audioRelay.stop();if(fs.statSync(audio).size>=require('./audio-spool').MAX_BYTES)throw Error('audio-storage-limit');const info=aac.infoFile(audio);
    if(Number.isFinite(info.seconds)&&info.seconds>0)duration=info.seconds;
    // The SABR prototype receives only its first window. Do not start a
    // short clip as if it were the full item when metadata says otherwise.
    const expected=source.sabrDuration;
    if(staged){
     // Missing duration is not proof that the first window is the whole item.
     if(!Number.isSafeInteger(expected)||expected<1)throw Error('sabr-duration-unverified');
     const tolerance=Math.min(2,Math.max(.25,expected*.01));
     if(!Number.isFinite(info.seconds)||info.seconds<=0||Math.abs(info.seconds-expected)>tolerance)
      throw Error('sabr-incomplete-media');
    }
    check();aac.tagFile(audio,path.join(dir,'metadata.m4a'),o.nativeMetadata);
    check();fs.chmodSync(dir,0o711);fs.chmodSync(audio,0o644);})();
   const picture=(async()=>{
    const deadline=Date.now()+15000;
    while(buf.size()<SIZE*4&&!finished&&!failed){
     check();if(Date.now()>deadline)throw Error('Video buffer timeout');
     await new Promise(r=>setTimeout(r,50));
    }
    check();if(failed||buf.size()<SIZE)throw Error('Video decoder unavailable');
   })();
   await Promise.all([soundReady,picture]);check();trace('AUDIO','AAC_READY','INFO');
   // Publish a first frame only once the preflight picture and audio passed.
   previous=buf.shift(SIZE);frameIndex=0;
   ready=surface.frame(previous);shown=ready?0:-1;if(ready)trace('VIDEO','FIRST_FRAME','INFO');o.redraw();
   check();
   player=o.openAudio({root:dir,file:audio,allowed:audioAllowed,audioOnly:f=>f===audio&&audioAllowed(),position:0});
   clearInterval(timer);timer=setInterval(tick,Math.round(1000/FPS));
   return await player.done;
  }catch(e){return {reason:stopped?reason:o.blockedReason&&o.blockedReason()||transferFailure()||String(e&&e.message||'av-error').slice(0,120)};}
  finally{stop('av-finished');await soundReady.catch(()=>{});await decoderDone;if(player)await Promise.resolve(player.done).catch(()=>{});if(staged)staged.stop();for(const f of [audio,path.join(dir,'metadata.m4a')])try{fs.unlinkSync(f);}catch(e){}try{fs.rmdirSync(dir);}catch(e){}o.redraw();}
 })();
 return {done:done,stop:stop,position:()=>{if(videoRetired&&player&&typeof player.position==='function')return player.position();return lastPos;},duration:()=>duration,retainAudio:retainAudio,resumeVideo:resumeVideo,unpresent:()=>{if(surface)surface.unpresent();},ownsAudioFocus:()=>!!(player&&player.ownsAudioFocus&&player.ownsAudioFocus()),draw:(cv,r)=>!videoRetired&&allowed()&&ready&&surface&&surface.draw(cv,r.x,r.y,r.w,r.h,r.zoom)};
}
module.exports={start:start,profile:profile};
