'use strict';
// M_Tube adapter for the original Bube MGVF I420 ring. A private, app-owned
// decoder supplies the file; a separate verified display grant remains required.
const fs=require('fs'),crypto=require('crypto');
function header(fd){
 const b=Buffer.alloc(64);if(fs.readSync(fd,b,0,64,0)!==64)return null;
 const n=i=>b.readUInt32LE(i*4),w=n(2),h=n(3),seq=n(4),slot=n(5);
 if(n(0)!==0x4656474d||n(1)!==1||w<16||h<16||w>1280||h>720||w%2||h%2||slot>=3||n(6)!==3||n(7)>1||n(8)>1)return null;
 if(fs.fstatSync(fd).size<64+w*h*3/2*3)return null;
 return {w:w,h:h,seq:seq,slot:slot,matrix:n(7),range:n(8)};
}
function create(o){
 if(!o||typeof o.allowed!=='function'||!o.record||!o.record.videoById||typeof o.record.setVideo!=='function'||typeof o.file!=='string')throw Error('bube-renderer-port-missing');
 let fd=null,id=null,last=null,stopped=false;
 const allowed=()=>{try{return !stopped&&o.allowed()===true;}catch(e){return false;}};
 function drop(){if(id===null)return;const old=id;id=null;last=null;o.record.videoById.delete(old);try{if(o.drop)o.drop(old);}catch(e){}}
 function close(){stopped=true;drop();if(fd!==null){try{fs.closeSync(fd);}catch(e){}fd=null;}}
 function read(){
  if(!allowed()){drop();return null;}
  try{
   if(fd===null){fd=fs.openSync(o.file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);if(!fs.fstatSync(fd).isFile())throw Error('not regular');}
   const stat=fs.statSync(o.file),opened=fs.fstatSync(fd);if(stat.dev!==opened.dev||stat.ino!==opened.ino)throw Error('ring replaced');
   return header(fd);
  }catch(e){close();return null;}
 }
 function draw(cv,r){
  const h=read();if(!h||h.seq===0||!cv||typeof cv.video!=='function'||!r||![r.x,r.y,r.w,r.h].every(Number.isFinite)||r.w<=0||r.h<=0){drop();return false;}
  try{
   if(!last||last.w!==h.w||last.h!==h.h){drop();do{id=crypto.randomBytes(4).readUInt32LE(0);}while(!id||o.record.videoById.has(id));o.record.setVideo(id,o.file,h.w,h.h);}
   if(!allowed()){drop();return false;}
   const zoom=r.zoom===true&&typeof cv.clip==='function'&&typeof cv.noclip==='function';
   const scale=(zoom?Math.max:Math.min)(r.w/h.w,r.h/h.h),w=Math.round(h.w*scale),height=Math.round(h.h*scale);
   if(zoom)cv.clip(r.x,r.y,r.w,r.h);
   try{cv.video(id,Math.round(r.x+(r.w-w)/2),Math.round(r.y+(r.h-height)/2),w,height,0);}finally{if(zoom)cv.noclip();}
   last=h;if(!allowed()){drop();return false;}return true;
  }catch(e){drop();return false;}
 }
 return {draw:draw,read:read,unpresent:drop,close:close};
}
module.exports={header:header,create:create};
