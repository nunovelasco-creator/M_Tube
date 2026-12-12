'use strict';
// Bounded rolling queue for already-authorized, timestamped clear media.
// Transport and decoder are explicit ports; no credential or protocol guessing.
function create(o){
 if(!o||!Array.isArray(o.tracks)||o.tracks.length!==2||new Set(o.tracks).size!==2)throw Error('sabr-tracks');
 const maxBytes=o.maxBytes||32*1024*1024,maxAhead=o.maxAhead||30,tracks=new Map(o.tracks.map(id=>[id,{end:0,next:0,seq:null,init:false,queue:[]}]));
 let bytes=0,position=0,closed=false;
 function push(s){
  if(closed||!s||!Buffer.isBuffer(s.data)||!s.data.length)throw Error('sabr-segment-invalid');
  const t=tracks.get(s.itag),z=s.timing;if(!t||!z||!Number.isSafeInteger(s.offset)||s.offset!==t.next||s.data.length>maxBytes-bytes)throw Error('sabr-segment-bound');
  if(z.init===true){if(t.init||s.offset!==0)throw Error('sabr-init');t.init=true;}
  else{if(!t.init||!Number.isSafeInteger(z.start)||z.start!==t.end||!Number.isSafeInteger(z.duration)||z.duration<=0||!Number.isSafeInteger(z.seq)||z.seq<0||t.seq!==null&&z.seq!==t.seq+1||z.start+z.duration>Math.round((position+maxAhead)*1000))throw Error('sabr-segment-continuity');t.end=z.start+z.duration;t.seq=z.seq;}
  t.next+=s.data.length;bytes+=s.data.length;t.queue.push(s);
 }
 function take(id){const t=tracks.get(id);if(closed||!t||!t.queue.length)return null;const s=t.queue.shift();bytes-=s.data.length;return s;}
 function advance(p){if(!Number.isFinite(p)||p<position)throw Error('sabr-clock');position=p;}
 function stats(){const a=Array.from(tracks.values());return {bytes,seconds:Math.max(0,Math.min(...a.map(t=>t.end/1000))-position),ranges:Array.from(tracks.entries()).map(([itag,t])=>({itag,end:t.end,bytes:t.next,last:t.seq}))};}
 function stop(){closed=true;for(const t of tracks.values())t.queue.length=0;bytes=0;}
 return {push,take,advance,stats,stop};
}
// Consume verified response windows as decoder capacity becomes available.
// A transport adapter must supply actual authorized segments, and a decoder
// must explicitly accept them. Fixture-only until such a port is qualified.
function pump(o){
 const q=create(o),allowed=()=>!closed&&o.allowed()===true;let closed=false,current=null,eof=false;
 const done=(async()=>{try{
  while(allowed()){
   const p=o.position();q.advance(p);
   for(const id of o.tracks){while(allowed()&&o.canAccept(id)){const s=q.take(id);if(!s)break;await o.deliver(id,s);}}
   if(eof){if(q.stats().bytes===0)return {reason:'ended'};await o.wait(100);continue;}
   if(q.stats().seconds>=15||q.stats().bytes>=24*1024*1024){await o.wait(100);continue;}
   current=o.receive(q.stats().ranges);const window=await current.promise;current=null;
   if(!allowed())break;if(window===null){eof=true;continue;}if(!Array.isArray(window)||!window.length)throw Error('sabr-empty-window');
   for(const s of window){if(!allowed())break;q.push(s);}
  }
  return {reason:'stopped'};
 }finally{q.stop();}})();
 return {done,progress:q.stats,stop(){closed=true;if(current)current.cancel();q.stop();}};
}
module.exports={create,pump};
