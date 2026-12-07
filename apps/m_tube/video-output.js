'use strict';
const fs=require('fs');
const path=require('path');
const crypto=require('crypto');
// The renderer reads a triple-buffered I420 file. No overlay or foreground override.
function createVideoOutput(o){
 const w=o.width,h=o.height,bytes=w*h*3/2,HEAD=64,SLOTS=3;
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<16||h<16||w>1280||h>720||w%2||h%2)throw Error('Invalid video dimensions');
 if(!o.record||typeof o.record.setVideo!=='function'||!o.record.videoById||typeof o.allowed!=='function'||typeof o.redraw!=='function')throw Error('Renderer authorization/ports missing');
 const permitted=()=>{try{return o.allowed()===true;}catch(e){return false;}};
 if(!permitted())throw Error('Video not authorized');
 let id;do{id=crypto.randomBytes(4).readUInt32LE(0);}while(id===0||o.record.videoById.has(id));
 const file=path.join(o.root||'/dev/shm','mgu-video-m-tube-'+crypto.randomBytes(12).toString('hex'));
 let fd=null,closed=false,seq=0,slot=0,registered=false,hasFrame=false;
 const head=Buffer.alloc(HEAD),black=Buffer.alloc(bytes,128),small=Buffer.alloc(4);
 black.fill(16,0,w*h);
 [0x4656474d,1,w,h,0,0,SLOTS,1,0].forEach((n,i)=>head.writeUInt32LE(n,i*4));
 function write(b,off){let n=0;while(n<b.length){const got=fs.writeSync(fd,b,n,b.length-n,off+n);if(got<=0)throw Error('Short frame write');n+=got;}}
 function u32(n,off){small.writeUInt32LE(n>>>0,0);write(small,off);}
 function blankSlots(){for(let i=0;i<SLOTS;i++)write(black,HEAD+i*bytes);u32(slot,20);u32(++seq,16);}
 function unpresent(){
  if(!registered)return;registered=false;o.record.videoById.delete(id);
  try{if(o.drop)o.drop(id);}catch(e){}
 }
 function stop(){
  if(closed)return;closed=true;
  if(fd!==null){try{blankSlots();}catch(e){}try{fs.closeSync(fd);}catch(e){}fd=null;}
  unpresent();
  try{fs.unlinkSync(file);}catch(e){}
  try{o.redraw();}catch(e){}
 }
 try{fd=fs.openSync(file,'wx',0o644);fs.ftruncateSync(fd,HEAD+SLOTS*bytes);write(head,0);for(let i=0;i<SLOTS;i++)write(black,HEAD+i*bytes);}
 catch(e){if(fd!==null)stop();throw e;}
 function frame(b){
  if(closed||!permitted()){stop();return false;}
  if(!Buffer.isBuffer(b)||b.length!==bytes){stop();return false;}
  try{
   const next=(slot+1)%SLOTS;write(b,HEAD+next*bytes);
   if(!permitted()){stop();return false;}
   u32(next,20);u32(++seq,16);slot=next;
   hasFrame=true;
   return true;
  }catch(e){stop();return false;}
 }
 function draw(cv,x,y,ww,hh,zoom){
  if(closed||!permitted()){stop();return false;}
  if(!hasFrame||!cv||typeof cv.video!=='function'||![x,y,ww,hh].every(Number.isFinite)||ww<=0||hh<=0)return false;
  zoom=zoom===true&&typeof cv.clip==='function'&&typeof cv.noclip==='function';
  const scale=(zoom?Math.max:Math.min)(ww/w,hh/h),dw=Math.round(w*scale),dh=Math.round(h*scale);
  try{
   if(!registered){
    registered=true;
    o.record.setVideo(id,file,w,h);
   }
   if(closed||!permitted()){stop();return false;}
   if(zoom)cv.clip(x,y,ww,hh);
   try{cv.video(id,Math.round(x+(ww-dw)/2),Math.round(y+(hh-dh)/2),dw,dh,0);}finally{if(zoom)cv.noclip();}
   if(closed||!permitted()){stop();return false;}
   return true;
  }catch(e){stop();return false;}
 }
 return {id:id,file:file,frame:frame,draw:draw,unpresent:unpresent,stop:stop,active:()=>!closed&&registered&&permitted()};
}
module.exports={createVideoOutput:createVideoOutput};
