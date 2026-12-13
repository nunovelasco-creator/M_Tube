'use strict';
const assert=require('assert'),path=require('path');
(async()=>{
 const dir=process.argv[2],id='DemoVideo01',tracks=[140,136];
 const q=require(path.join(dir,'segment-queue')).create({tracks,maxBytes:128,maxAhead:30});
 const init=itag=>({itag,offset:0,data:Buffer.alloc(4),timing:{init:true}});
 const segment=(itag,seq)=>({itag,offset:4+seq*4,data:Buffer.alloc(4),timing:{init:false,start:seq*1000,duration:1000,seq}});
 for(const i of tracks){q.push(init(i));q.push(segment(i,0));}
 assert.equal(q.stats().seconds,1);assert.equal(q.stats().bytes,16);assert.equal(q.take(140).offset,0);assert.equal(q.stats().bytes,12);
 assert.throws(()=>q.push(segment(140,2)),/bound|continuity/);q.stop();
 let count=0,delivered=0,pos=0;
 const pump=require(path.join(dir,'segment-queue')).pump({tracks,allowed:()=>true,position:()=>pos,canAccept:()=>true,deliver:async()=>{delivered++;},wait:async()=>{pos++;},receive:()=>({promise:Promise.resolve(count++===0?[...tracks.map(init),...tracks.map(i=>segment(i,0))]:count<=6?tracks.map(i=>segment(i,count-1)):null),cancel(){}})});
 assert.equal((await pump.done).reason,'ended');assert(delivered>8);
 for(const edition of ['m_tube','m_tube_g']){
  const base=path.resolve('dist',edition,'source/javascript'),req=n=>require(path.join(base,n));
  const port=req('sabr-player-port');assert(port.ready(dir));assert(!port.ready(path.join(dir,'missing')));assert.equal(typeof port.load(dir).start,'function');
  const model=req('settings-model');assert.equal(model.values().sabrTransport,'off');assert.equal(model.values({sabrTransport:'on'}).sabrTransport,'on');
  const mode=req('stream-engine-mode');assert.throws(()=>mode.resolve(id,'av',{allowed:()=>false}, {streamEngine:'tubehaus-direct',sabrTransport:'on'}),/cancelled|authorization-lost/);
  const registry=req('tubehaus-server-media'),origin='https://tube.example:8443';registry.configure(origin);
  const u=registry.register('/companion/sabr?v='+id+'&itag=140',origin,{id,itag:140});assert(registry.admitted(u));assert.throws(()=>registry.register('/companion/sabr?v='+id+'&itag=136',origin,{id,itag:140}));
  const server=req('tubehaus-external'),audio={itag:140,url:'/companion/sabr?v='+id+'&itag=140',type:'audio/mp4; codecs="mp4a.40.2"',contentLength:1000000,bitrate:128000},video={itag:136,url:'/companion/sabr?v='+id+'&itag=136',type:'video/mp4; codecs="avc1.64001f"',width:1280,height:720,fps:30,bitrate:900000};
  const fetch=()=>({promise:Promise.resolve(Buffer.from(JSON.stringify({videoId:id,lengthSeconds:120,adaptiveFormats:[audio,video]}))),cancel(){}});
  const media=await server.start(id,'av',{server:origin,allowed:()=>true,sabrTransport:true,fetch,quality:720}).promise;assert.equal(media.audioUrl,origin+audio.url);assert.equal(media.url,origin+video.url);
  await assert.rejects(server.start(id,'av',{server:origin,allowed:()=>true,sabrTransport:false,fetch,quality:720}).promise,/format-unavailable/);
  console.log(edition+' installed SABR Player port, optional selection, server-issued SABR range URLs passed');
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
