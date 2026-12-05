'use strict';
const assert=require('assert'),path=require('path');
const {createSession}=require(path.resolve('dist/tubehaus_mgu_check/source/javascript/session.js'));
const rows=[{id:'abcdefghijk'}],id=rows[0].id;
async function run(){
 let stops=[],videoAllowed,finishOpen,opening,admitted=true;
 function handle(n){
  let done;
  return {done:new Promise(r=>{done=r;}),stop(reason){stops.push([n,reason]);done({reason});},draw:()=>true};
 }
 const session=createSession({openAudio:()=>handle('audio'),nativePresentation:{
  verified:true,allowed:()=>admitted,reason:()=>{throw Error("unavailable adapter");},open:(_,o)=>{videoAllowed=o.allowed;return opening?new Promise(r=>{finishOpen=r;}):handle('video');}
 }});
 assert(await session.play(rows,id,'video'));assert(session.drawVideo({},{}));
 const stopped=session.videoFocusLost();
 assert.strictEqual(videoAllowed(),false);
 assert.strictEqual(session.drawVideo({},{}),false);
 await stopped;assert.deepStrictEqual(stops,[['video','hmi-focus-lost']]);
 assert(await session.play(rows,id,'audio'));
 assert.strictEqual(await session.videoFocusLost(),false);assert.strictEqual(session.snapshot().kind,'audio');
 admitted=false;
 const before=session.snapshot();
 assert.strictEqual(await session.play([{id:'bcdefghijkl'}],'bcdefghijkl','video'),false);
 const after=session.snapshot();
 assert.strictEqual(after.state,'playing');assert.deepStrictEqual(after.item,before.item);
 assert.deepStrictEqual(after.queue,before.queue);
 assert.strictEqual(after.error,'video-presentation-unavailable');
 assert.deepStrictEqual(stops,[['video','hmi-focus-lost']]);
 admitted=true;

 opening=true;
 const started=session.play(rows,id,'video');
 while(!finishOpen)await new Promise(r=>setImmediate(r));
 const cancelled=session.videoFocusLost();
 assert.strictEqual(videoAllowed(),false);
 finishOpen(handle('pending'));
 assert.strictEqual(await started,false);await cancelled;
 assert.deepStrictEqual(stops,[['video','hmi-focus-lost'],['audio','replace'],['pending','cancelled']]);
 await session.shutdown();
 console.log('OEM focus loss suppresses video immediately, cancels pending startup, and preserves audio-only sessions.');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
