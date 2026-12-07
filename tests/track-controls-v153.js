'use strict';
const assert=require('assert'),path=require('path'),base=path.resolve('dist/m_tube/source/javascript'),req=n=>require(path.join(base,n));
(async()=>{
 const items=['DemoVideo01','DemoVideo02','DemoVideo03'].map(id=>({id,title:id,author:'Artist'}));let opened=[];
 const s=req('session').createSession({openAudio:()=>{throw Error('unexpected audio-only')},nativePresentation:{verified:true,allowed:()=>true,open:i=>{opened.push(i.id);let end;return {done:new Promise(r=>end=r),stop:r=>end({reason:r}),position:()=>null,ownsAudioFocus:()=>false,draw:()=>true};}}});
 assert(await s.play(items,items[1].id,'video'));assert(await s.skip(-1));assert(await s.skip(1));assert.deepEqual(opened,[items[1].id,items[0].id,items[1].id]);assert.equal(await s.step(1),false);await s.shutdown();
 const nav=req('navigation').createNavigation(),deltas=[],ui=req('screen').createScreen({navigation:nav,search(){},shutdown(){},drawVideo:()=>true,skip:d=>deltas.push(d)});
 const data={media:{kind:'video',state:'playing',item:items[1],queue:{index:1,length:3}},prefs:req('settings-model').values(),items};
 const paint=()=>ui.draw({fillRect(){},roundRect(){},text(){},line(){},quad(){}},data);
 let targets=paint();assert(targets.some(t=>t.id==='track-previous'));assert(ui.activate('track-next'));assert.deepEqual(deltas,[1]);assert(ui.activate('video-window'));targets=paint();assert(ui.fullScreen());assert(!targets.some(t=>t.id.startsWith('track-')));assert(!ui.activate('track-previous'));assert(!targets.some(t=>t.id==='video-zoom'));assert(ui.activate('video-window'));targets=paint();assert(ui.activate('track-previous'));assert.deepEqual(deltas,[1,-1]);ui.close();
 const steps=[],logs=[];let identity=1,focus=true;
 const wheel=req('media-wheel').createWheel({owns:()=>focus,verify:async()=>focus,identity:()=>identity,step:d=>steps.push(d),pressFallbackMs:250,log:c=>logs.push(c)});
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 wheel.event(2);wheel.event('unrecognised notification');await wait(300);assert.deepEqual(steps,[1]);assert(logs.includes('WHEEL_PRESS_FALLBACK'));wheel.event(0);assert.deepEqual(steps,[1]);
 wheel.event(1);identity++;await wait(300);assert.deepEqual(steps,[1]);wheel.reset();
 console.log('On-screen queue controls and verified missing-release fallback passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
