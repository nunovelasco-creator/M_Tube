'use strict';
// Bounded UMP response parser for a single already-authorized transfer.
// Protocol reference: github.com/LuanRT/googlevideo at 5919ac856c999092e45ab500f526c7e0ff15b413.
// No networking, URL follow-ups, access-token handling or renderer control.
const queue=require('./frame-buffer');
const PART=Object.freeze({ENCRYPTED:12,HEADER:20,DATA:21,END:22,REDIRECT:43,ERROR:44,PROTECTION:58});
const MAX_PART=2*1024*1024,MAX_TOTAL=16*1024*1024;
function umpInt(buf,i){
 const b=buf[i],n=b<128?1:b<192?2:b<224?3:b<240?4:5;
 if(i+n>buf.length)return null;
 if(n===5)return [buf.readUInt32LE(i+1),i+5];
 let value=b&(255>>n),scale=Math.pow(2,8-n);
 for(let j=1;j<n;j++){value+=buf[i+j]*scale;scale*=256;}
 return [value,i+n];
}
function header(buf,expectedVideoId,captureTiming){
 let i=0,id=null,itag=null,offset=null,init=null,videoId=null,length=null;const timing={seq:null,start:null,duration:null};
 function varint(){
  const start=i;let v=0;
  for(let n=0;n<10&&i<buf.length;n++){
   const b=buf[i++];if(n===9&&b>1)break;
   v+=(b&127)*Math.pow(128,n);
   if(b<128)return [v,i-start];
  }
  throw Error('sabr-malformed-header');
 }
 while(i<buf.length){
  const key=varint()[0],field=Math.floor(key/8),wire=key%8;
  if(!Number.isSafeInteger(key)||field<1||field>0x1fffffff)throw Error('sabr-malformed-header');
  if(field===2){
   if(wire!==2||videoId!==null)throw Error('sabr-malformed-video-id');
   const n=varint()[0];
   if(n!==11||n>buf.length-i)throw Error('sabr-malformed-video-id');
   videoId=buf.toString('latin1',i,i+n);i+=n;
   if(!/^[A-Za-z0-9_-]{11}$/.test(videoId)||expectedVideoId&&videoId!==expectedVideoId)throw Error('sabr-video-id-mismatch');
  }else if(captureTiming&&(field===9||field===11||field===12)){
   if(wire!==0)throw Error('sabr-time-field');
   const value=varint()[0],key=field===9?'seq':field===11?'start':'duration';
   if(timing[key]!==null||!Number.isSafeInteger(value))throw Error('sabr-time-field');
   timing[key]=value;
  }else if(field===1||field===3||field===6||field===8||field===14){
   if(wire!==0)throw Error('sabr-malformed-header');
   const value=varint()[0];
   if(!Number.isSafeInteger(value))throw Error('sabr-invalid-track');
   if(field===1){if(id!==null)throw Error('sabr-duplicate-field');id=value;}
   else if(field===3){if(itag!==null)throw Error('sabr-duplicate-field');itag=value;}
   else if(field===6){if(offset!==null)throw Error('sabr-duplicate-field');offset=value;}
   else if(field===14){if(length!==null||value<1||value>MAX_TOTAL)throw Error('sabr-segment-length');length=value;}
   else{if(init!==null||value>1)throw Error('sabr-invalid-init');init=value===1;}
  }else if(wire===0)varint();
  else if(wire===1)i+=8;
  else if(wire===5)i+=4;
  else if(wire===2){const n=varint()[0];if(n>buf.length-i)throw Error('sabr-malformed-header');i+=n;}
  else throw Error('sabr-malformed-header');
  if(i>buf.length)throw Error('sabr-malformed-header');
 }
 if(id===null||id>255||itag===null||itag<1||itag>0x7fffffff)throw Error('sabr-invalid-track');
 if(init&&offset!==null&&offset!==0)throw Error('sabr-invalid-init');
 return {id:id,itag:itag,offset:init?0:offset,length:length,timing:captureTiming?Object.assign(timing,{init:init===true}):null};
}
function create(expectedVideoId,captureTiming){
 const input=queue.createFrameBuffer(MAX_PART+10), active=new Map(), ready=[];
 let count=0,pending=null,finished=false;
 function part(type,body){
  if(type===PART.ENCRYPTED||type===PART.PROTECTION||type===PART.REDIRECT||type===PART.ERROR)throw Error('sabr-server-control');
  if(type===PART.HEADER){
   if(body.length>4096||active.size>=32)throw Error('sabr-header-limit');
   const h=header(body,expectedVideoId,captureTiming);
   if(active.has(h.id))throw Error('sabr-duplicate-header');
   active.set(h.id,{itag:h.itag,offset:h.offset,length:h.length,timing:h.timing,chunks:[],bytes:0});return;
  }
  if(type!==PART.DATA&&type!==PART.END)return;
  const seg=active.get(body[0]);
  if(!seg||body.length===0)throw Error('sabr-orphan-part');
  if(type===PART.DATA){
   if(body.length===1||seg.chunks.length>=1024)throw Error('sabr-fragment-limit');
   if(seg.length!==null&&seg.bytes+body.length-1>seg.length)throw Error('sabr-segment-length');
   seg.chunks.push(body.slice(1));seg.bytes+=body.length-1;return;
  }
  if(body.length!==1||!seg.bytes||ready.length>=512)throw Error('sabr-invalid-end');
  if(seg.length!==null&&seg.bytes!==seg.length)throw Error('sabr-segment-length');
  active.delete(body[0]);ready.push(seg);
 }
 function drain(){
  for(;;){
   if(!pending){
    if(input.size()<2)return;
    const prefix=input.peek(Math.min(10,input.size())),type=umpInt(prefix,0);
    if(!type||type[1]>=prefix.length)return;
    const size=umpInt(prefix,type[1]);if(!size)return;
    if(size[0]>MAX_PART)throw Error('sabr-part-limit');
    input.shift(size[1]);pending={type:type[0],size:size[0]};
   }
   if(input.size()<pending.size)return;
   part(pending.type,pending.size?input.shift(pending.size):Buffer.alloc(0));pending=null;
  }
 }
 return {
  push(chunk){
   if(finished)throw Error('sabr-closed');
   try{
    if(!Buffer.isBuffer(chunk)||chunk.length>MAX_TOTAL-count)throw Error('sabr-response-limit');
    count+=chunk.length;
    for(let i=0;i<chunk.length;){
     const n=Math.min(chunk.length-i,MAX_PART+10-input.size());
     if(!n||!input.push(chunk.slice(i,i+n)))throw Error('sabr-buffer-limit');
     i+=n;drain();
    }
   }catch(e){finished=true;throw e;}
  },
  finish(){
   if(finished)throw Error('sabr-closed');
   finished=true;
   if(pending||input.size()||active.size||!ready.length)throw Error('sabr-incomplete-response');
   return ready.map(s=>{
    const value={itag:s.itag,offset:s.offset,data:Buffer.concat(s.chunks,s.bytes)};
    if(captureTiming)value.timing=s.timing;
    return value;
   });
  }
 };
}
module.exports={create:create};
