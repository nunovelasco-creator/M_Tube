import {test} from 'node:test';
import assert from 'node:assert/strict';
import speller from '../apps/tubehaus_mgu/native-speller.js';
function sdk(action,state='READY'){
 let handler,unsub=[],starts=[];
 const proxy={init:async()=>{},waitUntilAvailable:async()=>{},notify:{subscribe:async fn=>{handler=fn;return 7;},unsubscribe:async id=>{unsub.push(id);}},interactionState:{getValue:async()=>state},start:async data=>{starts.push(data);action(handler);}};
 return {app:{getUseCaseFactory:async()=>({create:async id=>{assert.equal(id,'02076b22-d19b-4aef-9e8c-0d7305d8b88c');return {proxy,token:'token'};}})},unsub,starts};
}
test('native SDK keyboard returns confirmed text and releases subscription',async()=>{
 const x=sdk(fn=>{fn({interactionParameters:new Map([[102,'Jazz português']])});fn({interactionParameters:new Map([[105,true]])});});
 assert.equal(await speller.spell(x.app,'Pesquisar vídeos'),'Jazz português');
 await Promise.resolve();
 assert.equal(x.starts[0].startParameters.get(4),'Pesquisar vídeos');
 assert.deepEqual(x.unsub,[7]);
});
test('native keyboard cancellation never accepts unconfirmed input',async()=>{
 const x=sdk(fn=>{fn({interactionParameters:new Map([[102,'discard']])});fn({interactionState:'ABORTED'});});
 assert.equal(await speller.spell(x.app,'Search'),null);
});
test('unsupported SDK or unavailable use case reports failure',async()=>{
 await assert.rejects(speller.spell({},'Search'),/unavailable/);
 const x=sdk(()=>assert.fail('must not start'),'FAILED');
 await assert.rejects(speller.spell(x.app,'Search'),/not ready/);
});
