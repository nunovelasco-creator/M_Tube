'use strict';
const assert=require('assert'),r=require('../apps/m_tube/resolver');
const id='DemoVideo01',url='https://r1.googlevideo.com/videoplayback?fixture=1';
const v={url,protocol:'https',ext:'mp4',vcodec:'avc1',acodec:'none',width:1280,height:720,fps:30};
const a={url:url+'&a=1',protocol:'https',ext:'m4a',vcodec:'none',acodec:'mp4a.40.2',filesize:900,abr:128,available_at:123,http_headers:{'User-Agent':'Fixture'}};
const payload=(formats,extra)=>Object.assign({id,duration:20,formats},extra);
const audio=r.shape(payload([a]),id,'audio');
assert.equal(audio.audioFormat,'m4a');assert.equal(audio.audioUrl,a.url);assert.equal(audio.bytes,900);assert.equal(audio.duration,20);assert.equal(audio.audioBitrate,128);const legacy=r.chooseAudio(payload([a]),id);assert.equal(legacy.duration,20);assert.equal(legacy.audioBitrate,128);assert.equal(audio.availableAt,123);assert.equal(audio.userAgent,'Fixture');
const pair=r.shape(payload([v,a]),id,'av',720);
assert.equal(pair.codec,'h264');assert.equal(pair.audioUrl,a.url);assert.equal(pair.bytes,900);assert.equal(pair.availableAt,123);
const mux={...v,acodec:'mp4a.40.2'};
assert(r.shape(payload([mux]),id,'av',720).muxed);
assert.equal(r.shape(payload([mux]),id,'audio').audioFormat,'mp4');
assert.throws(()=>r.shape(payload([a]),id,'av',720));
assert.equal(r.shape(payload([{...v,fps:60},a]),id,'av',720).fps,60);
assert.throws(()=>r.shape(payload([{...v,fps:120},a]),id,'av',720));
assert(r.shape(payload([v,a],{age_limit:18}),id,'av',720));
assert.throws(()=>r.shape(payload([v,a],{age_limit:19}),id,'av',720));
assert.throws(()=>r.shape(payload([{...a,url:'https://invalid.example/videoplayback'}]),id,'audio'));
assert.throws(()=>r.shape(payload([{...a,filesize:1000000000}]),id,'audio'));
assert.throws(()=>r.shape(payload([a],{duration:0}),id,'audio'));
assert.throws(()=>r.shape(payload([v,a],{has_drm:true}),id,'av',720));
(async()=>{
 const exe=process.execPath;
 for(const [kind,formats] of [['audio',[a]],['av',[v,a]],['av',[mux]]]){
  const opts={python:exe,ydl:__filename,ca:__filename,qjs:exe,ffmpeg:exe,allowed:()=>true,bubeApi:true,kind,quality:720,proxy:{start:()=>({ready:Promise.resolve('http://127.0.0.1:12345'),stop(){}})},execFile:(file,args,o,cb)=>{assert(args[0].endsWith('bube-authorized-resolver.py'));assert.equal(args[5],kind==='audio'? '720':'720');process.nextTick(()=>cb(null,JSON.stringify(payload(formats)),''));return {kill(){}};}};
  const media=await r.resolve(id,opts).promise;
  assert.equal(media.audioUrl,formats.length===2?a.url:formats[0].url);
 }
 console.log('Production helper contract: audio-only, separate pair, muxed, size, availability, codec and denial boundaries passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
