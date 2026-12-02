'use strict';
// Consume an installed Bube service only in an independently authorized, foreground
// parked-video session. Never enable sound, change quality/settings, copy credentials,
// change vehicle interlocks or take over an already active Bube session.
const bube=require('./bube-client'),crypto=require('crypto');
const FRAME='/dev/shm/mgu-video-yt';
function start(o){
 const rec=o.record,cmd=o.request||bube.request;
 const allowed=()=>{try{return o.allowed()===true;}catch(e){return false;}};
 if(!bube.validId(o.id)||!allowed()||!rec||typeof rec.setVideo!=='function'||!rec.videoById)throw Error('Bube video not authorized');
 let imageId;do{imageId=crypto.randomBytes(4).readUInt32LE(0);}while(!imageId||rec.videoById.has(imageId));
 let closed=false,registered=false,started=false,owned=false,stopPending=false,busy=false,poll=null,guard=null,resolveDone;
 const done=new Promise(r=>resolveDone=r);
 function drop(){if(registered){registered=false;rec.videoById.delete(imageId);try{if(o.drop)o.drop(imageId);}catch(e){}o.redraw();}}
 function matching(a){return a&&a.id===o.id;}
 function stopOwn(){
  if(!started||stopPending)return;stopPending=true;
  cmd('status',{timeout:1500}).then(a=>{if(matching(a)&&a.state!=='idle'&&a.state!=='ended')return cmd('stop',{timeout:1500});}).catch(()=>{});
 }
 function finish(reason){if(closed)return;closed=true;clearInterval(poll);clearInterval(guard);drop();if(reason!=='ended')stopOwn();resolveDone({reason:reason});}
 function frameInfo(a){return Number.isInteger(a.w)&&Number.isInteger(a.h)&&a.w>=16&&a.h>=16&&a.w<=1280&&a.h<=720&&a.w%2===0&&a.h%2===0&&Number.isFinite(a.frames)&&a.frames>0;}
 async function check(){
  if(closed||busy)return;
  if(!allowed()){finish('authorization-lost');return;}
  busy=true;
  try{
   const a=await cmd('status',{timeout:1500});
   if(closed)return;
   if(!allowed()){finish('authorization-lost');return;}
   if(!a||a.ok!==true){finish('bube-status');return;}
   if(!matching(a)){
    // Resolving may not yet expose the id. Never render an unowned frame.
    drop();if(owned||a.id){finish('bube-session-changed');return;}
   }else{
    owned=true;
    if(a.state==='ended'){finish('ended');return;}
    if(a.state==='error'||a.state==='idle'){finish('bube-error');return;}
    if(a.state==='playing'&&frameInfo(a)){if(!registered){rec.setVideo(imageId,FRAME,a.w,a.h);registered=true;o.redraw();}}
    else drop();
   }
  }catch(e){finish('bube-status');}
  finally{busy=false;}
 }
 guard=setInterval(()=>{if(!allowed())finish('authorization-lost');},100);
 (async()=>{
  try{
   const a=await cmd('status',{timeout:1500});
   if(closed)return;
   if(!allowed()){finish('authorization-lost');return;}
   if(!a||a.ok!==true||a.state!=='idle'||a.sound!=='off'){finish('bube-busy-or-sound');return;}
   const b=await cmd('play '+o.id,{timeout:2000});
   if(!b||b.ok!==true){finish('bube-refused');return;}
   started=true;
   if(closed||!allowed()){if(!closed)finish('authorization-lost');else stopOwn();return;}
   poll=setInterval(check,250);check();
  }catch(e){finish('bube-unavailable');}
 })();
 return {done:done,stop:r=>finish(r||'stopped'),draw:(cv,x,y,w,h)=>{
  if(!allowed()){finish('authorization-lost');return false;}
  if(closed||!registered||typeof cv.video!=='function')return false;
  cv.video(imageId,x,y,w,h,0);return true;
 }};
}
module.exports={start:start};
