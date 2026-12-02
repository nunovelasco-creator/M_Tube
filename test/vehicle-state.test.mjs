import {test} from 'node:test';
import assert from 'node:assert/strict';
import vehicle from '../apps/tubehaus_mgu/vehicle-state.js';
const setup=()=>{let t=1000;const s=vehicle.createState({now:()=>t});return {s,now:()=>t,advance:n=>t+=n};};
function park(x){x.s.observe('speed',{speedVehicleCentreOfGravity:0},x.now());x.s.observe('gearbox',{statusActualStageDrive:1},x.now());x.s.observe('selection',{statusGearSelectionDrive:3},x.now());}
test('unknown initial values never mean parked',()=>{assert.equal(setup().s.snapshot().parked,false);});
test('zero speed and both Park observations required',()=>{let x=setup();park(x);assert.equal(x.s.snapshot().parked,true);x.s.observe('selection',{statusGearSelectionDrive:4},x.now());assert.equal(x.s.snapshot().parked,false);});
test('any nonzero speed revokes parked state',()=>{let x=setup();park(x);x.s.observe('speed',{speedVehicleCentreOfGravity:1},x.now());assert.equal(x.s.snapshot().speedKmh,1/64);assert.equal(x.s.snapshot().parked,false);});
test('invalid speed, negative and nonfinite values revoke',()=>{for(const n of [65535,-1,NaN,Infinity,'0',null]){const x=setup();park(x);x.s.observe('speed',{speedVehicleCentreOfGravity:n},x.now());assert.equal(x.s.snapshot().parked,false);}});
test('stale gear is not refreshed by fresh speed',()=>{const x=setup();park(x);x.advance(1501);x.s.observe('speed',{speedVehicleCentreOfGravity:0},x.now());assert.equal(x.s.snapshot().parked,false);});
test('late read and provider loss invalidate observation',()=>{const x=setup();park(x);x.advance(1600);assert.equal(x.s.observe('speed',{speedVehicleCentreOfGravity:0},1000),false);park(x);x.s.invalidate('gearbox');assert.equal(x.s.snapshot().parked,false);});
test('power recorded without guessing enum semantics',()=>{const x=setup();x.s.observe('power',{state:999},x.now());assert.equal(x.s.snapshot().power,'{"state":999}');assert.equal(x.s.snapshot().parked,false);});
test('stop clears observations, missing native API fails closed',async()=>{const v=vehicle.watchVehicle({},()=>{});await v.start();assert.equal(v.snapshot().parked,false);v.stop();assert.equal(v.snapshot().speedKmh,null);});
