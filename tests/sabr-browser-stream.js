'use strict';
const assert=require('assert'),create=require('../apps/tubehaus_mgu_check/sabr-browser-stream').create;
const net=require('../apps/tubehaus_mgu_check/sabr-network');
const id='DemoVideo01';
const p={videoDetails:{videoId:id,lengthSeconds:'6'},playabilityStatus:{status:'OK'},playerConfig:{mediaCommonConfig:{mediaUstreamerRequestConfig:{videoPlaybackUstreamerConfig:'Y29uZmln'}}},streamingData:{serverAbrStreamingUrl:'https://fixture.googlevideo.com/videoplayback',adaptiveFormats:[{itag:18,height:360,fps:25,mimeType:'video/mp4; codecs="avc1.42001e"'},{itag:140,mimeType:'audio/mp4; codecs="mp4a.40.2"'}]}};
const s=net.select('var ytInitialPlayerResponse='+JSON.stringify(p),id,360);
function n(v){const b=[];while(v>=128){b.push((v%128)+128);v=Math.floor(v/128);}return [...b,v];}
function wrap(part,b){assert(b.length<128);return Buffer.from([part,b.length,...b]);}
function seg(p,tag,off,seq,time,ms,value){const data=[value,2],timing=seq===null?[]:[72,...n(seq),88,...n(time),96,...n(ms)];return Buffer.concat([wrap(20,[8,p,24,...n(tag),48,...n(off),64,seq===null?1:0,112,2,...timing]),wrap(21,[p,...data]),wrap(22,[p])]);}
const vi=seg(1,18,0,null,0,0,1),ai=seg(2,140,0,null,0,0,2);
const first=[Buffer.concat([vi,ai,seg(3,18,2,0,0,2000,3),seg(4,140,2,0,0,2000,4)])];
const second=[Buffer.concat([vi,ai,seg(3,18,4,1,2000,2000,5),seg(4,140,4,1,2000,2000,6)])];
const third=[Buffer.concat([seg(3,18,6,2,4000,2000,7),seg(4,140,6,2,4000,2000,8)])];
(async()=>{
 let calls=0,stops=0;const src=create({selection:s,first,allowed:()=>true,request:async()=>[second,third][calls++],stop:()=>stops++});
 const a=await src.next();assert.equal(calls,0);assert.equal(a.bufferedMs,2000);assert.equal(a.video.length,4);assert.equal(a.audio.length,4);
 const b=await src.next();assert.equal(b.bufferedMs,4000);assert.equal(b.video.length,2);assert.equal(b.audio.length,2);
 assert.equal((await src.next()).bufferedMs,6000);assert.equal(await src.next(),null);assert.equal(calls,2);src.stop();src.stop();assert.equal(stops,1);
 const denial=Object.assign(Error('SABR: HTTP 403'),{code:'HTTP_403'});calls=0;stops=0;
 const refused=create({selection:s,first,allowed:()=>true,request:async()=>{calls++;throw denial;},stop:()=>stops++});await refused.next();let e;try{await refused.next();}catch(x){e=x;}assert.strictEqual(e,denial);assert.equal(calls,1);assert.equal(stops,1);
 const bad=create({selection:s,first,allowed:()=>true,request:async()=>first,stop:()=>{}});await bad.next();let error;try{await bad.next();}catch(x){error=x;}assert(/no progress/.test(error.message));
 console.log('Node '+process.version+': accepted SABR windows, replay deduplication, contiguous progress, end, terminal HTTP 403 and cleanup passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
