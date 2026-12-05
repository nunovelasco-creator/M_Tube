'use strict';
// Offline bridge from the pinned MediaHeader fields to continuation requests.
// Only announce complete, contiguous received media; no estimates or networking.
const reader=require('./sabr-parts');
const MAX_WINDOWS=4,MAX_BYTES=32*1024*1024;
function rangesForWindows(windows,selection,allowed){
 const tracks=selection&&selection.sabrTracks;
 if(!tracks||!Number.isInteger(tracks.audio)||!Number.isInteger(tracks.video)||tracks.audio<1||tracks.video<1||
    tracks.audio===tracks.video||!Array.isArray(windows)||!windows.length||windows.length>MAX_WINDOWS)
  throw Error('SABR timing requires selected audio and video');
 const check=()=>{if(allowed()!==true)throw Error('SABR timing cancelled');};
 const pieces=new Map();
 let bytesSeen=0;
 for(const response of windows){
  if(!Array.isArray(response)||!response.length||response.length>4096)throw Error('Invalid SABR timing window');
  const parser=reader.create(selection.sabrVideoId,true);
  for(const bytes of response){
   check();
   if(!Buffer.isBuffer(bytes)||bytes.length>MAX_BYTES-bytesSeen)throw Error('SABR timing budget exceeded');
   bytesSeen+=bytes.length;parser.push(bytes);
  }
  for(const x of parser.finish()){
   if(x.itag!==tracks.audio&&x.itag!==tracks.video)continue;
   if(x.offset===null)throw Error('SABR timing offset missing');
   const key=x.itag+':'+x.offset,old=pieces.get(key);
   if(old){
    const a=old.timing,b=x.timing;
    if(a.seq!==b.seq||a.start!==b.start||a.duration!==b.duration||a.init!==b.init||!old.data.equals(x.data))
     throw Error('SABR timing conflicting replay');
   }else pieces.set(key,x);
  }
 }
 const received=Array.from(pieces.values());
 return [tracks.audio,tracks.video].map(itag=>{
  check();
  const segments=received.filter(s=>s.itag===itag).sort((a,b)=>a.offset-b.offset);
  const head=segments.shift();
  if(!head||head.offset!==0||!head.timing.init||!segments.length)throw Error('SABR initial segment not proved');
  let byte=head.data.length,end=0,first=null,last=null;
  for(const s of segments){
   check();
   const t=s.timing;
   if(s.offset!==byte||t.init||t.start!==end||!Number.isInteger(t.duration)||t.duration<1||
      !Number.isInteger(t.seq)||t.seq<0||t.seq>0x7fffffff||last!==null&&t.seq!==last+1||
      t.duration>604800000-end)throw Error('SABR buffered range discontinuity');
   if(first===null)first=t.seq;
   last=t.seq;end+=t.duration;byte+=s.data.length;
  }
  return {itag:itag,start:0,end:end,first:first,last:last};
 });
}
module.exports={MAX_WINDOWS:MAX_WINDOWS,rangesForWindows:rangesForWindows,
 rangesForWindow:(response,selection,allowed)=>rangesForWindows([response],selection,allowed)};
