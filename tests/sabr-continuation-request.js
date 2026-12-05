'use strict';
// Validates protobuf fields from the pinned googlevideo reference. No network.
const assert=require('assert'),path=require('path');
const {select}=require(path.resolve('dist/tubehaus_mgu_check/source/javascript/sabr-network.js'));
function decode(buf){
 let at=0;const fields=[];
 function read(){let n=0,place=1;for(let i=0;i<6&&at<buf.length;i++){const b=buf[at++];n+=(b&127)*place;if(b<128)return n;place*=128;}throw Error('test decoder: invalid varint');}
 while(at<buf.length){
  const key=read(),kind=key%8,field=key>>3;
  if(kind===0)fields.push([field,read()]);
  else{assert.strictEqual(kind,2);const len=read();assert(at+len<=buf.length);fields.push([field,buf.slice(at,at+len)]);at+=len;}
 }
 return fields;
}
const id='DemoVideo01';
const mock='var ytInitialPlayerResponse='+JSON.stringify({
 videoDetails:{videoId:id,lengthSeconds:'12'},playabilityStatus:{status:'OK'},
 playerConfig:{mediaCommonConfig:{mediaUstreamerRequestConfig:{videoPlaybackUstreamerConfig:'Y29uZmln'}}},
 streamingData:{serverAbrStreamingUrl:'https://test.googlevideo.com/videoplayback',adaptiveFormats:[
  {itag:18,height:360,fps:25,mimeType:'video/mp4; codecs="avc1.42001e"'},
  {itag:140,mimeType:'audio/mp4; codecs="mp4a.40.2"'}
 ]}
});
const s=select(mock,id,360),a={itag:140,start:0,end:4050,first:1,last:2},v={itag:18,start:0,end:4200,first:0,last:1};
const r=decode(s.continuation([v,a]));
assert.deepStrictEqual(r.map(e=>e[0]),[1,3,3,4,5,16,17]);
assert.deepStrictEqual(decode(r[0][1]),[[28,4050]]);
assert.strictEqual(r[3][1],4050);
assert.strictEqual(r[4][1].toString(),'config');
for(const [i,x] of [[1,a],[2,v]]){
 const fields=decode(r[i][1]);
 assert.deepStrictEqual(decode(fields[0][1]),[[1,x.itag]]);
 assert.deepStrictEqual(fields.slice(1),[[2,x.start],[3,x.end-x.start],[4,x.first],[5,x.last]]);
}
assert.deepStrictEqual(decode(s.body).map(e=>e[0]),[4,5,16,17],'production initial request stays unchanged');
assert.strictEqual(s.continuation([{...a,end:12000},{...v,end:12000}]),null);
for(const invalid of [[a],[a,{...v,itag:140}],[a,{...v,start:1}],[a,{...v,last:-1}],[a,{...v,end:999999}]]){
 assert.throws(()=>s.continuation(invalid),/SABR.*range/);
}
const {rangesForWindow}=require(path.resolve('dist/tubehaus_mgu_check/source/javascript/sabr-timing.js'));
function n(v){const b=[];while(v>=128){b.push((v%128)+128);v=Math.floor(v/128);}return [...b,v];}
function wrap(part,bytes){assert(bytes.length<128);return Buffer.from([part,bytes.length,...bytes]);}
function seg(p,tag,off,seq,time,ms){
 const timing=seq===null?[]:[72,...n(seq),88,...n(time),96,...n(ms)];
 return Buffer.concat([wrap(20,[8,p,24,...n(tag),48,...n(off),64,seq===null?1:0,112,2,...timing]),wrap(21,[p,1,2]),wrap(22,[p])]);
}
const videoHead=seg(1,18,0,null),audioHead=seg(2,140,0,null);
const videoA=seg(3,18,2,0,0,2100),audioA=seg(4,140,2,1,0,2025);
const videoB=seg(5,18,4,1,2100,2100),audioB=seg(6,140,4,2,2025,2025);
const input=Buffer.concat([audioB,videoA,audioHead,videoB,videoHead,audioA]);
const parsed=rangesForWindow([input.slice(0,43),input.slice(43)],s.source,()=>true);
assert.deepStrictEqual(parsed,[a,v]);
assert(s.continuation(parsed).equals(s.continuation([a,v])));
assert.throws(()=>rangesForWindow([input],s.source,()=>false),/timing cancelled/);
for(const invalid of [seg(6,140,4,3,2025,2025),seg(6,140,4,2,2026,2025),seg(6,140,5,2,2025,2025)]){
 assert.throws(()=>rangesForWindow([Buffer.concat([invalid,videoA,audioHead,videoB,videoHead,audioA])],s.source,()=>true),/discontinuity/);
}
console.log('SABR continuation request uses only proven buffered A/V time spans; no production wire change.');
const {collect}=require(path.resolve('dist/tubehaus_mgu_check/source/javascript/sabr-window-collector.js'));
async function testCollector(){
 const follow=Buffer.concat([audioHead,seg(7,140,6,3,4050,7950),seg(8,18,6,2,4200,7800)]);
 let calls=0;
 const completed=await collect({selection:s,first:[input],allowed:()=>true,request:async body=>{
  calls++;assert(body.equals(s.continuation([a,v])));return [follow];}});
 assert.strictEqual(calls,1);
 assert.deepStrictEqual(completed.sabrWindows,[[input],[follow]]);
 const picture=seg(8,18,6,2,4200,7800),sound=seg(7,140,6,3,4050,7950);
 const halves=await collect({selection:s,first:[input],allowed:()=>true,request:async body=>{
  if(body.equals(s.continuation([a,v])))return [picture];
  assert(body.equals(s.continuation([a,{...v,end:12000,last:2}])));
  return [sound];
 }});
 assert.deepStrictEqual(halves.sabrWindows,[[input],[picture],[sound]]);
 const deny=Object.assign(Error('forbidden'),{code:'HTTP_403'});
 calls=0;
 await assert.rejects(collect({selection:s,first:[input],allowed:()=>true,request:async()=>{calls++;throw deny;}}),e=>e===deny);
 assert.strictEqual(calls,1);
 let grant=true;
 await assert.rejects(collect({selection:s,first:[input],allowed:()=>grant,request:async()=>{grant=false;return [follow];}}),/cancelled/);
 await assert.rejects(collect({selection:s,first:[input],allowed:()=>true,request:async()=>[input]}),/no progress/);
 console.log('SABR window collector: complete A/V handoff, bounded request, denial and cancellation.');
}
testCollector().catch(e=>{console.error(e);process.exitCode=1;});
