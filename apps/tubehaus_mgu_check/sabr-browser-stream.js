'use strict';
// Accept only successfully received, unencrypted windows, in the same session.
// Provider refusal is terminal; no credentials, alternate identities or retries.
const reader=require('./sabr-parts'),crypto=require('crypto');
function create(o){
 const s=o.selection,meta=s.source,tracks=meta.sabrTracks;
 if(!Number.isSafeInteger(meta.sabrDuration)||meta.sabrDuration<1||!s.mime||typeof s.continuation!=='function')throw Error('SABR continuous selection unavailable');
 const natural=n=>Number.isSafeInteger(n)&&n>=0;
 const make=itag=>({itag:itag,byte:0,end:0,first:null,last:null,init:false,history:new Map()});
 const a=make(tracks.audio),v=make(tracks.video);
 let first=o.first,closed=false,busy=false,complete=false;
 function check(){if(closed||o.allowed()!==true)throw Error('SABR continuous session closed');}
 function stop(){if(closed)return;closed=true;first=null;try{o.stop();}catch(e){}}
 function range(t){return {itag:t.itag,start:0,end:t.end,first:t.first,last:t.last};}
 function accept(t,items){
  const output=[];
  for(const x of items.filter(x=>x.itag===t.itag).sort((x,y)=>x.offset-y.offset)){
   check();
   const k=x.timing;if(!natural(x.offset)||!x.data.length)throw Error('SABR invalid byte range');
   const sig=crypto.createHash('sha256').update(x.data).digest('hex')+':'+JSON.stringify(k);
   if(x.offset<t.byte){if(t.history.get(x.offset)!==sig)throw Error('SABR conflicting replay');continue;}
   if(x.offset!==t.byte)throw Error('SABR noncontiguous byte range');
   if(!t.init){
    if(!k.init||x.offset!==0)throw Error('SABR initial segment missing');
    t.init=true;
   }else{
    if(k.init||!natural(k.seq)||!natural(k.start)||!natural(k.duration)||k.duration<1||k.start!==t.end||t.last!==null&&k.seq!==t.last+1||k.start+k.duration>meta.sabrDuration*1000+3000)throw Error('SABR noncontiguous media time');
    if(t.first===null)t.first=k.seq;t.last=k.seq;t.end+=k.duration;
   }
   if(t.history.size>=100000)throw Error('SABR segment index limit');
   t.history.set(x.offset,sig);t.byte+=x.data.length;output.push(x.data);
  }
  return Buffer.concat(output);
 }
 async function next(){
  check();if(busy)throw Error('SABR overlapping window request');if(complete)return null;busy=true;
  try{
   let chunks=first;first=null;
   if(!chunks){const body=s.continuation([range(a),range(v)]);if(body===null){complete=true;return null;}chunks=await o.request(body);}
   check();if(!Array.isArray(chunks)||!chunks.length||chunks.length>4096)throw Error('SABR window missing');
   const parser=reader.create(meta.sabrVideoId,true);
   for(const chunk of chunks){check();parser.push(chunk);}
   const items=parser.finish(),beforeA=a.end,beforeV=v.end;
   const picture=accept(v,items),sound=accept(a,items);
   if(!a.init||!v.init||a.first===null||v.first===null)throw Error('SABR initial audio/video incomplete');
   if(a.end===beforeA&&v.end===beforeV)throw Error('SABR continuation made no progress');
   if(Math.abs(a.end-v.end)>30000)throw Error('SABR track buffer imbalance');
   return {video:picture,audio:sound,bufferedMs:Math.min(a.end,v.end)};
  }catch(e){stop();throw e;}finally{busy=false;}
 }
 return Object.assign({},meta,{kind:'sabr-continuous',mime:s.mime,next:next,stop:stop});
}
module.exports={create:create};
