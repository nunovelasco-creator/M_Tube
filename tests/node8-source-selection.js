'use strict';
// Exercise actual media selection with Promise.finally missing, as on Node 8.
const assert=require('assert'),path=require('path');
const base=path.resolve('apps/tubehaus_mgu_check');
const original=Promise.prototype.finally;
delete Promise.prototype.finally;
const resolver=require(path.join(base,'resolver')),page=require(path.join(base,'quickjs-public-page'));
const select=require(path.join(base,'youtube-av')).selectSource;
const browser=require(path.join(base,'browser-direct-source'));
const err=Object.assign(Error('no segmented route'),{code:'SEGMENTED_ROUTE_MISSING',metadataKind:'direct-metadata'});
const fail=Error('HTTP_403');
const task=p=>({promise:p,cancel(){}});
async function reject(p,expected){let got;try{await p;}catch(e){got=e;}assert.strictEqual(got,expected);}
(async()=>{
 let direct=0,mode='direct-metadata',failure=null,cancelled=0;
 const choose=()=>{direct++;return task(Promise.resolve('direct'));};
 assert.strictEqual(await select('auto-quickjs',()=>true,choose,()=>task(Promise.resolve('sabr'))).promise,'sabr');
 assert.strictEqual(await select('auto-quickjs',()=>true,choose,()=>task(Promise.reject(err))).promise,'direct');
 await reject(select('auto-quickjs',()=>true,choose,()=>task(Promise.reject(fail))).promise,fail);
 assert.strictEqual(direct,1);
 let rejectHeld;
 const held=select('auto-quickjs',()=>true,choose,()=>({promise:new Promise((r,j)=>{rejectHeld=j;}),cancel(){cancelled++;rejectHeld(err);}}));
 held.cancel();await reject(held.promise,err);assert.strictEqual(cancelled,1);assert.strictEqual(direct,1);
 page.start=()=>task(Promise.resolve({kind:mode}));
 resolver.resolve=()=>task(failure?Promise.reject(failure):Promise.resolve({codec:'h264'}));
 assert.strictEqual((await browser.start({id:'DemoVideo01'},()=>true,'auto').promise).codec,'h264');
 failure=fail;await reject(browser.start({id:'DemoVideo01'},()=>true,'auto').promise,fail);
 page.start=()=>({promise:new Promise((r,j)=>{rejectHeld=j;}),cancel(){cancelled++;rejectHeld(fail);}});
 const h=browser.start({id:'DemoVideo01'},()=>true,'auto');h.cancel();await reject(h.promise,fail);assert.strictEqual(cancelled,2);
 console.log('Node '+process.version+': both actual source-selection modules work without Promise.finally; cancellation and errors preserved.');
})().then(()=>{if(original)Promise.prototype.finally=original;},e=>{if(original)Promise.prototype.finally=original;console.error(e);process.exitCode=1;});
