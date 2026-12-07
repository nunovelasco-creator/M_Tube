'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),os=require('os'),aac=require('../apps/m_tube/aac-file'),cache=require('../apps/m_tube/next-track-prebuffer');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-next-test-')),tone=require('../apps/m_tube/audio-test-tone')(),id='DemoVideo02',item={id,title:'Next'};
const file=path.join(root,'fixture.m4a');fs.writeFileSync(file,tone);const seconds=aac.infoFile(file).seconds;
(async()=>{let downloads=0,resolves=0,logs=[],now=Date.now(),opened=0,stop;
 const source={id,duration:seconds,bytes:tone.length,audioUrl:'https://example.googlevideo.com/videoplayback',url:'https://example.googlevideo.com/videoplayback'};
 const c=cache.create({root,now:()=>now,resolve:()=>{resolves++;return {promise:Promise.resolve(source),cancel(){}};},transfer:o=>{downloads++;fs.writeFileSync(o.file,tone);return {promise:Promise.resolve(),cancel(){}};},validate:f=>aac.infoFile(f,true),log:v=>logs.push(v)});
 const opts={quality:720,allowed:()=>true};
 try{c.prepare(item,'video',opts);c.prepare(item,'video',opts);await new Promise(r=>setImmediate(r));assert.equal(downloads,1);assert.equal(resolves,1);assert.equal(c.take(item,'audio',opts),null);
 const got=c.take(item,'video',opts);assert(got.preparedAudio.equals(tone));assert(logs.includes('NEXT_AUDIO_REUSED'));assert.equal(c.take(item,'video',opts),null);
 const h=aac.start({root,preparedAudio:got.preparedAudio,sourceDuration:seconds,allowed:()=>true,transport:{get(){throw Error('must not fetch twice');}},open:o=>{opened++;assert.equal(aac.infoFile(o.file).seconds,seconds);return {done:new Promise(r=>stop=r),stop:reason=>stop({reason}),ownsAudioFocus:()=>true,position:()=>1};}});
 await new Promise(r=>setImmediate(r));assert.equal(opened,1);h.stop('test');await h.done;
 c.prepare(item,'video',opts);await new Promise(r=>setImmediate(r));now+=cache.TTL+1;assert.equal(c.take(item,'video',opts),null);
 console.log('Next-track preparation: real validated AAC fixture reused without second transfer; expiration and one-track cache passed.');
 }finally{c.cancel();fs.rmSync(root,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
