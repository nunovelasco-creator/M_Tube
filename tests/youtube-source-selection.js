'use strict';
const assert=require('assert').strict;
const {selectSource}=require('../dist/tubehaus_mgu_check/source/javascript/youtube-av');
const fail=(code,kind)=>Object.assign(Error(code),{code:code,metadataKind:kind});
const task=promise=>({promise:promise,cancel:()=>{}});
(async()=>{
 let count=0;
 const direct=permit=>{assert.equal(permit(),true);count++;return task(Promise.resolve('direct'));};
 const run=sabr=>selectSource('auto-quickjs',()=>true,direct,sabr).promise;
 assert.equal(await run(()=>task(Promise.resolve('segments'))),'segments');
 assert.equal(count,0);
 for(const e of [fail('HTTP_403'),fail('SEGMENTED_ROUTE_MISSING','not-publicly-playable'),fail('SEGMENTED_ROUTE_MISSING','metadata-missing')])
  await assert.rejects(run(()=>task(Promise.reject(e))),x=>x===e);
 assert.equal(count,0);
 const noSabr=fail('SEGMENTED_ROUTE_MISSING','direct-metadata');
 assert.equal(await run(()=>task(Promise.reject(noSabr))),'direct');
 assert.equal(count,1);
 let cancel;
 const stopped=selectSource('auto-quickjs',()=>true,direct,()=>({
  promise:new Promise((_,reject)=>{cancel=()=>reject(noSabr);}),cancel:()=>cancel()
 }));
 stopped.cancel();
 await assert.rejects(stopped.promise,x=>x===noSabr);
 assert.equal(count,1);
 console.log('QuickJS: segmented path, direct metadata fallback, no retry after denial or cancellation.');
})().catch(e=>{console.error(e);process.exitCode=1;});
