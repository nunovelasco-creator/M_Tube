'use strict';
// Bridge already received SABR data to the existing native decoders. This is
// the finite startup path only; it neither makes network requests nor authorizes presentation.
const fs=require('fs'),path=require('path'),reader=require('./sabr-parts');
const MAX_WINDOWS=4,MAX_CHUNKS=4096,MAX_WINDOW_BYTES=16*1024*1024,MAX_WINDOW_SET=32*1024*1024;
function stage(source,dir,allowed){
 const tracks=source&&source.sabrTracks;
 const windows=source&&(source.sabrWindows||[source.sabrResponse]);
 if(!tracks||source.container!=='mp4'||source.codec!=='h264'||!Number.isInteger(tracks.video)||!Number.isInteger(tracks.audio)||
    tracks.video<1||tracks.audio<1||tracks.video===tracks.audio||!Array.isArray(windows)||windows.length<1||windows.length>MAX_WINDOWS||
    source.sabrWindows&&source.sabrResponse)throw Error('SABR media selection unavailable');
 const check=()=>{if(!allowed())throw Error('SABR session closed');};
 const video=[],audio=[],indices=new Map();
 let bytes=0;
 for(const chunks of windows){
  if(!Array.isArray(chunks)||chunks.length<1||chunks.length>MAX_CHUNKS)throw Error('SABR response window invalid');
  const parser=reader.create(source.sabrVideoId);
  let windowBytes=0;
  for(const chunk of chunks){
   check();
   if(!Buffer.isBuffer(chunk)||chunk.length>MAX_WINDOW_BYTES-windowBytes||chunk.length>MAX_WINDOW_SET-bytes)
    throw Error('SABR response windows exceed budget');
   windowBytes+=chunk.length;bytes+=chunk.length;parser.push(chunk);
  }
  for(const segment of parser.finish()){
   const target=segment.itag===tracks.video?video:segment.itag===tracks.audio?audio:null;
   if(!target)continue;
   if(windows.length>1){
    if(segment.offset===null)throw Error('SABR MP4 offset missing');
    const key=segment.itag+':'+segment.offset,original=indices.get(key);
    if(original){
     if(!original.equals(segment.data))throw Error('SABR MP4 conflicting replay');
     continue;
    }
    indices.set(key,segment.data);
   }
   target.push(segment);
  }
 }
 function mp4(parts,handler){
  if(!parts.length)throw Error('SABR track missing');
  // Assemble by the declared byte range, not by the order fragments finish.
  if(parts.length>1||parts[0].offset!==null){
   if(parts.some(x=>x.offset===null))throw Error('SABR MP4 offset missing');
   parts.sort((a,b)=>a.offset-b.offset);
   let next=0;
   for(const p of parts){if(p.offset!==next)throw Error('SABR MP4 discontinuity');next+=p.data.length;}
  }
  const data=Buffer.concat(parts.map(p=>p.data));
  // Check inner track declarations, not just the outer SABR track id.
  // Buffers with no usable or mislabelled media must never reach the decoder.
  function boxes(start,end,visit){
   for(let at=start;at<end;){
    if(end-at<8)throw Error('SABR MP4 boundary invalid');
    const n=data.readUInt32BE(at);
    if(n<8||n>end-at)throw Error('SABR MP4 boundary invalid');
    visit(data.toString('ascii',at+4,at+8),at+8,at+n);
    at+=n;
   }
  }
  let init=false,media=false,matching=0;
  boxes(0,data.length,(type,start,end)=>{
   if(type==='moov'){
    if(init)throw Error('SABR MP4 duplicate initialization');
    init=true;
    boxes(start,end,(outer,lo,hi)=>{
     if(outer!=='trak')return;
     boxes(lo,hi,(inner,from,to)=>{
      if(inner!=='mdia')return;
      boxes(from,to,(kind,x,y)=>{
       if(kind!=='hdlr')return;
       if(y-x<12||data.toString('ascii',x+8,x+12)!==handler)throw Error('SABR MP4 wrong track type');
       matching++;
      });
     });
    });
   }
   if(type==='moof'&&!init)throw Error('SABR MP4 fragment before initialization');
   if(type==='mdat'&&end>start)media=true;
  });
  if(!init||!media)throw Error('SABR MP4 initialization or media missing');
  if(matching!==1)throw Error('SABR MP4 track declaration invalid');
  return data;
 }
 const paths=[path.join(dir,'source-picture.mp4'),path.join(dir,'source-sound.mp4')],payload=[mp4(video,'vide'),mp4(audio,'soun')],created=[];
 function stop(){created.forEach(f=>{try{fs.unlinkSync(f);}catch(e){}});}
 try{for(let i=0;i<paths.length;i++){check();const fd=fs.openSync(paths[i],'wx',0o600);created.push(paths[i]);try{fs.writeFileSync(fd,payload[i]);}finally{fs.closeSync(fd);}}}
 catch(e){stop();throw e;}
 return {video:paths[0],audio:paths[1],stop:stop};
}
module.exports={stage:stage};
