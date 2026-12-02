'use strict';
const fs=require('fs'),path=require('path'),child=require('child_process');
const net=require('./online-audio'),output=require('./video-output');
function frameIndex(times,ms){
 if(!Number.isFinite(ms)||ms<0||!times.length||ms>times[times.length-1]+250)return -1;
 let lo=0,hi=times.length-1;
 while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(times[mid]<=ms)lo=mid;else hi=mid-1;}
 return times[lo]<=ms?lo:-1;
}
function startClip(o){
 if(o.videoAllowed()!==true||o.audioAllowed()!==true)throw Error('Playback not authorized');
 const dir=fs.mkdtempSync(path.join(o.root,'clip-session-'));
 let closed=false,video=true,reason='stopped',request=null,decoder=null,audio=null,fd=null,screen=null,timer=null,last=-1,meta=null,started=false;
 const videoAllowed=()=>!closed&&video&&o.videoAllowed()===true;
 const audioAllowed=()=>!closed&&o.audioAllowed()===true;
 function hideVideo(){
  video=false;clearInterval(timer);timer=null;if(screen){screen.stop();screen=null;}
  if(decoder)try{decoder.kill('SIGKILL');}catch(e){}
  if(request)request.cancel();
  if(!started)stop('video-hidden-before-playback');
 }
 function stop(r){if(closed)return;closed=true;reason=r||'stopped';hideVideo();if(audio)audio.stop(reason);}
 function readFrame(i){
  const n=meta.width*meta.height*3/2,b=Buffer.alloc(n);let at=0;
  while(at<n){const x=fs.readSync(fd,b,at,n-at,i*n+at);if(!x)throw Error('Incomplete frame');at+=x;}
  return b;
 }
 function decode(){
  return new Promise((resolve,reject)=>{
   decoder=child.execFile(process.execPath,[path.join(__dirname,'clip-worker.js'),dir],{timeout:10000,killSignal:'SIGKILL',maxBuffer:65536,windowsHide:true},(err,stdout)=>{
    decoder=null;if(err){reject(Error('Clip decoding failed'));return;}
    try{const x=JSON.parse(stdout);if(!Number.isInteger(x.width)||!Number.isInteger(x.height)||x.width<16||x.height<16||x.width>854||x.height>480||x.width%2||x.height%2||!Array.isArray(x.frames)||!x.frames.length||x.frames.length>300||x.frames[0]!==0||x.frames.some((v,i)=>!Number.isInteger(v)||v<0||v>15000||(i>0&&v<x.frames[i-1]))||x.bytes!==x.width*x.height*3/2*x.frames.length||x.bytes>32*1024*1024||fs.statSync(path.join(dir,'frames.i420')).size!==x.bytes)throw Error('Invalid frames');resolve(x);}catch(e){reject(e);}
   });
  });
 }
 function tick(){
  if(!videoAllowed()){hideVideo();return;}
  if(!audioAllowed()){stop('authorization-lost');return;}
  const ms=audio.position();
  // Never extrapolate beyond a fresh BMW clock, or show video while audio is not confirmed playing.
  if(ms===null||!Number.isFinite(ms)){if(screen){screen.stop();screen=null;}last=-1;return;}
  const i=frameIndex(meta.frames,ms);
  if(i<0){if(screen){screen.stop();screen=null;}last=-1;return;}
  if(i===last)return;
  try{
   if(!screen)screen=output.createVideoOutput({width:meta.width,height:meta.height,root:o.videoRoot,allowed:videoAllowed,record:o.record,redraw:o.redraw,drop:o.drop});
   if(!screen.frame(readFrame(i)))throw Error('Renderer rejected frame');last=i;
  }catch(e){hideVideo();}
 }
 const done=(async()=>{
  try{
   request=net.fetchBytes({url:o.videoUrl,mime:['video/mp2t','video/mpegts'],limit:4*1024*1024,allowed:videoAllowed});
   const bytes=await request.promise;request=null;
   if(!videoAllowed())return {reason:reason};
   fs.writeFileSync(path.join(dir,'clip.ts'),bytes,{flag:'wx',mode:0o600});
   meta=await decode();
   if(!videoAllowed()||!audioAllowed())return {reason:reason};
   fd=fs.openSync(path.join(dir,'frames.i420'),'r');
   audio=net.startOnlineAudio({root:dir,url:o.audioUrl,allowed:audioAllowed,open:o.openAudio});
   started=true;timer=setInterval(tick,40);
   return await audio.done;
  }catch(e){return {reason:closed?reason:'clip-error'};}
  finally{
   closed=true;hideVideo();if(audio)audio.stop('ended');
   if(fd!==null)try{fs.closeSync(fd);}catch(e){}
   for(const n of ['clip.ts','frames.i420'])try{fs.unlinkSync(path.join(dir,n));}catch(e){}
   try{fs.rmdirSync(dir);}catch(e){}
  }
 })();
 return {done:done,stop:stop,ownsAudioFocus:()=>!!(audio&&audio.ownsAudioFocus&&audio.ownsAudioFocus()),hideVideo:()=>{if(!started)return false;hideVideo();return true;},draw:(cv,x,y,w,h)=>videoAllowed()&&!!screen&&screen.draw(cv,x,y,w,h)};
}
module.exports={startClip:startClip,frameIndex:frameIndex};
