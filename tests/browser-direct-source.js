'use strict';
const assert=require('assert'),path=require('path'),base=path.resolve('dist/tubehaus_mgu_check/source/javascript');
const page=require(path.join(base,'quickjs-public-page')),resolver=require(path.join(base,'resolver')),adapter=require(path.join(base,'browser-direct-source'));
let calls=0,cancels=0,mode='direct-metadata',rejectSource=false,hold=false;
page.start=(id,o)=>{assert(o.allowed());return {promise:hold?new Promise((yes,no)=>{page.reject=no;}):mode==='403'?Promise.reject(Error('HTTP_403')):Promise.resolve({kind:mode}),cancel(){cancels++;if(page.reject)page.reject(Error('cancelled'));}}};
resolver.resolve=(id,o)=>{calls++;assert.equal(o.kind,'av');assert.equal(o.quality,'auto');assert(o.allowed());return {promise:rejectSource?Promise.reject(Error('provider-refused')):Promise.resolve({url:'fixture-video',audioUrl:'fixture-audio',codec:'vp9',container:'webm'}),cancel(){cancels++;}}};
(async()=>{
 const item={id:'DemoVideo01'};
 assert.equal((await adapter.start(item,()=>true,'auto').promise).codec,'vp9');assert.equal(calls,1);
 for(const m of ['segmented-metadata','metadata-missing','not-publicly-playable','403']){mode=m;await assert.rejects(adapter.start(item,()=>true,'auto').promise);assert.equal(calls,1);}
 mode='direct-metadata';rejectSource=true;await assert.rejects(adapter.start(item,()=>true,'auto').promise,/provider-refused/);assert.equal(calls,2);
 hold=true;const h=adapter.start(item,()=>true,'auto');h.cancel();await assert.rejects(h.promise,/cancelled/);assert.equal(cancels,1);assert.equal(calls,2);
 console.log('Direct browser source: quality propagated, segmented/denied metadata and provider refusal not retried, cancellation verified.');
})().catch(e=>{console.error(e);process.exitCode=1;});
