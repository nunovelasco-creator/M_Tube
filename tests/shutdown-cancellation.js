'use strict';
const assert=require('assert'),path=require('path'),fs=require('fs'),os=require('os');
const src=path.resolve('dist/tubehaus_mgu_check/source/javascript');
const audio=require(path.join(src,'audio-source-session'));
const speller=require(path.join(src,'native-speller'));
const {createApplication}=require(path.join(src,'application'));
const tick=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
async function run(){
 let resolve,cancelled=0,opens=0;
 const source=audio.start({allowed:()=>true,resolve:()=>({promise:new Promise(r=>{resolve=r;}),cancel:()=>{cancelled++;}}),open:()=>{opens++;throw Error('must not open');}});
 source.stop('power');assert.deepStrictEqual(await source.done,{reason:'power'});assert.equal(cancelled,1);
 resolve({url:'late'});await tick();assert.equal(opens,0);
 let fallback=0;
 const denied=audio.start({allowed:()=>true,resolve:()=>({promise:Promise.reject(Object.assign(Error('forbidden'),{code:'HTTP_403'})),cancel(){}}),fallback:()=>{fallback++;throw Error('must not retry')},open:()=>{opens++;}});
 assert.deepStrictEqual(await denied.done,{reason:'audio-http-403'});assert.equal(fallback,0);
 let end,stopped=0;
 const playing=audio.start({allowed:()=>true,resolve:()=>({promise:Promise.resolve({url:'fixture'}),cancel(){}}),open:()=>({done:new Promise(r=>{end=r;}),stop:r=>{stopped++;end({reason:r});},position:()=>3,ownsAudioFocus:()=>true})});
 await tick();assert(playing.ownsAudioFocus());assert.equal(playing.position(),3);playing.stop('power');assert.equal(stopped,1);assert.deepStrictEqual(await playing.done,{reason:'power'});
 let notice,removed=[],subscribed,starts=0;
 const proxy={init:async()=>{},waitUntilAvailable:async()=>{},notify:{subscribe:fn=>{notice=fn;return new Promise(r=>{subscribed=r;});},unsubscribe:async id=>{removed.push(id);}},interactionState:{getValue:async()=> 'READY'},start:async()=>{starts++;}};
 const request=speller.spell({getUseCaseFactory:async()=>({create:async()=>({proxy,token:'fixture'})})},'Pesquisar');
 await tick();assert(subscribed);request.cancel();assert.equal(await request,null);subscribed(7);await tick();assert.deepStrictEqual(removed,[7]);assert.equal(starts,0);
 notice({interactionParameters:new Map([[102,'old'],[105,true]])});
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-reopen-'));let old,newer,queries=[];
 const app=createApplication({dir,openAudio:()=>{throw Error('not used')},spell:()=>new Promise(r=>{if(!old)old=r;else newer=r;}),search:q=>{queries.push(q);return Promise.resolve([]);}});
 try{
  const prior=app.search();await app.powerOff();app.show();
  const next=app.search();assert(newer);old('stale');assert.equal(await prior,false);
  newer('nova pesquisa');assert.equal(await next,true);assert.deepStrictEqual(queries,['nova pesquisa']);
 }finally{await app.shutdown();fs.rmSync(dir,{recursive:true,force:true});}
 console.log('Shutdown cancellation: pending resolver, denied provider, native speller cleanup and clean reopen passed.');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
