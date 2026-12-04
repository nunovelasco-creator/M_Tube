'use strict';
// Bridge already received SABR data to the existing native decoders. This is
// the finite startup path only; it neither makes network requests nor authorizes presentation.
const fs=require('fs'),path=require('path'),reader=require('./sabr-parts');
function stage(source,dir,allowed){
 const tracks=source&&source.sabrTracks;
 if(!tracks||source.container!=='mp4'||source.codec!=='h264'||!Number.isInteger(tracks.video)||!Number.isInteger(tracks.audio)||
    tracks.video<1||tracks.audio<1||tracks.video===tracks.audio||!Array.isArray(source.sabrResponse)||source.sabrResponse.length<1||source.sabrResponse.length>4096)throw Error('SABR media selection unavailable');
 const parser=reader.create();const check=()=>{if(!allowed())throw Error('SABR session closed');};
 source.sabrResponse.forEach(chunk=>{check();parser.push(chunk);});
 const chunks=parser.finish(),video=chunks.filter(x=>x.itag===tracks.video),audio=chunks.filter(x=>x.itag===tracks.audio);
 function mp4(parts){
  if(!parts.length)throw Error('SABR track missing');
  // Assemble by the declared byte range, not by the order fragments finish.
  if(parts.length>1||parts[0].offset!==null){
   if(parts.some(x=>x.offset===null))throw Error('SABR MP4 offset missing');
   parts.sort((a,b)=>a.offset-b.offset);
   let next=0;
   for(const p of parts){if(p.offset!==next)throw Error('SABR MP4 discontinuity');next+=p.data.length;}
  }
  const data=Buffer.concat(parts.map(p=>p.data));
  let at=0,init=false,media=false;
  while(at<data.length){
   if(data.length-at<8)throw Error('SABR MP4 boundary invalid');
   const n=data.readUInt32BE(at),type=data.toString('ascii',at+4,at+8);
   if(n<8||n>data.length-at)throw Error('SABR MP4 boundary invalid');
   if(type==='moov')init=true;
   if(type==='mdat')media=true;
   at+=n;
  }
  if(!init||!media)throw Error('SABR MP4 initialization or media missing');
  return data;
 }
 const paths=[path.join(dir,'source-picture.mp4'),path.join(dir,'source-sound.mp4')],payload=[mp4(video),mp4(audio)],created=[];
 function stop(){created.forEach(f=>{try{fs.unlinkSync(f);}catch(e){}});}
 try{for(let i=0;i<paths.length;i++){check();const fd=fs.openSync(paths[i],'wx',0o600);created.push(paths[i]);try{fs.writeFileSync(fd,payload[i]);}finally{fs.closeSync(fd);}}}
 catch(e){stop();throw e;}
 return {video:paths[0],audio:paths[1],stop:stop};
}
module.exports={stage:stage};
