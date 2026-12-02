import {test} from 'node:test';
import assert from 'node:assert/strict';
import q from '../apps/tubehaus_mgu/play-queue.js';
const tracks=[{id:'a',title:'A'},{id:'b',title:'B'},{id:'c',title:'C'}];
test('queue remains independent of subsequent library navigation',()=>{
 const p=q.createQueue(),list=tracks.map(x=>({...x}));p.set(list,'b');list.splice(0,3,{id:'new'});
 assert.equal(p.current().id,'b');assert.equal(p.step(1).id,'c');assert.equal(p.step(1),null);assert.equal(p.step(-1).id,'b');
});
test('queue deduplicates entries and ignores channels; shutdown clears queue',()=>{
 const p=q.createQueue();p.set([tracks[0],tracks[0],{id:'channel',channel:true},tracks[1]],'a');
 assert.equal(p.snapshot().length,2);assert.equal(p.step(1).id,'b');p.clear();assert.equal(p.step(-1),null);
});
