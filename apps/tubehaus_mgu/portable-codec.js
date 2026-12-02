'use strict';
// A decoder port for authorized H.264 Baseline / AAC transport-stream segments.
// This module is used in codec verification only until isolated playback and a synchronized clock are integrated.
const demux=require('./vendor-tsdemux');
const decoder=require('./vendor-h264dec');
const MAX_SEGMENT=4*1024*1024,MAX_FRAMES=300;
function decodeSegment(opts){
 const bytes=opts.segment;
 if(!Buffer.isBuffer(bytes)||bytes.length<188||bytes.length>MAX_SEGMENT||bytes.length%188!==0)throw Error('Invalid segment size');
 if(typeof opts.allowed!=='function'||typeof opts.frame!=='function'||opts.allowed()!==true)throw Error('Decode not authorized');
 // Reject corrupt alignment before calling the vendor demuxer.
 for(let i=0;i<bytes.length;i+=188){if(bytes[i]!==0x47||(bytes[i+1]&0x80)!==0||(bytes[i+3]&0xc0)!==0)throw Error('Invalid transport packet');}
 const parts=demux.demuxTsAll(bytes);
 if(!parts.video.length||parts.video.length>MAX_FRAMES)throw Error('Unsupported segment duration');
 const codec=decoder.H264Decoder.load(opts.wasm);
 let frames=0,lastPts=-Infinity;
 try{
  for(const au of parts.video){
   if(opts.allowed()!==true)throw Error('Authorization lost');
   if(!Number.isFinite(au.pts)||au.pts<lastPts)throw Error('Non-monotonic timestamps');
   lastPts=au.pts;
   for(const nal of au.nals){
    if(opts.allowed()!==true)throw Error('Authorization lost');
    if(!nal.length||nal.length>1024*1024)throw Error('NAL size limit');
    if((nal[0]&31)===7&&(nal.length<4||nal[1]!==66))throw Error('Only H.264 Baseline is supported');
    const picture=codec.decode(nal);
    if(!picture)continue;
    const w=picture.w,h=picture.h;
    if(!Number.isInteger(w)||!Number.isInteger(h)||w<16||h<16||w>854||h>480||w%2||h%2||picture.i420.length!==w*h*3/2||++frames>MAX_FRAMES)throw Error('Unsupported decoded picture');
    if(opts.allowed()!==true||opts.frame(Buffer.from(picture.i420),{width:w,height:h,pts:au.pts})===false)throw Error('Frame rejected');
   }
  }
  if(!frames)throw Error('No decoded picture');
  return {frames:frames,audio:parts.audio?Buffer.from(parts.audio):null,audioPts:parts.audioPts};
 }finally{codec.release();}
}
module.exports={decodeSegment:decodeSegment};
