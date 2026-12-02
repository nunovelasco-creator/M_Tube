import {test} from 'node:test';
import assert from 'node:assert/strict';
import wheel from '../apps/tubehaus_mgu/media-wheel.js';
test('only active owned audio responds once on release; ignores initial held and duplicates',()=>{
 let active=true,steps=[];const w=wheel.createWheel({owns:()=>active,step:n=>steps.push(n)});
 w.event(2);w.event(0);assert.deepEqual(steps,[]);
 w.event(2);w.event(2);w.event(3);w.event(0);w.event(0);
 w.event({operationPushButtonAudioAutomaticTuningSteeringWheel:1});w.event(0);assert.deepEqual(steps,[1,-1]);
 active=false;w.event(2);w.event(0);assert.deepEqual(steps,[1,-1]);
 active=true;w.event(2);active=false;w.event(0);assert.deepEqual(steps,[1,-1]);
 w.reset();active=true;w.event(1);w.event(0);assert.deepEqual(steps,[1,-1]);
});
