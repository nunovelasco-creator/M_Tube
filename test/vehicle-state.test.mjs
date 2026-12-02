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

test('live observer rejects a delayed zero-speed response after movement notification',async()=>{
 let notifySpeed,finishSpeed;
 let disposed=0;
 const sig={
  proxy:async iface=>({iface,shutdown:async()=>{disposed++;},getValue:async field=>{
   if(field==='statusCarSpeed2')return new Promise(resolve=>{finishSpeed=resolve;});
   if(field==='statusGearboxDrive')return {statusActualStageDrive:1};
   if(field==='DataPowerTrain2')return {statusGearSelectionDrive:3};
   return {state:'unverified'};
  }}),
  onAvailable:async(p,cb)=>{cb(true);},
  on:async(p,field,cb)=>{if(field==='statusCarSpeed2')notifySpeed=cb;}
 };
 const observer=vehicle.watchVehicle({signals:sig},()=>{});
 try{
  await observer.start();
  assert.equal(typeof finishSpeed,'function');
  notifySpeed({speedVehicleCentreOfGravity:64});
  finishSpeed({speedVehicleCentreOfGravity:0});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(observer.snapshot().speedKmh,null);
  assert.equal(observer.snapshot().parked,false);
 }finally{observer.stop();}
 assert.equal(disposed,5);
});

test('native parked interlock needs fresh zero speed, explicit P and independent parking brake',()=>{
 const x=setup();x.s.observe('speed',{speedVehicleCentreOfGravity:0},x.now());x.s.observe('selection',{statusGearSelectionDrive:'P'},x.now());assert.equal(x.s.snapshot().nativeParked,false);
 x.s.observe('brake',{statusContactHandBrake:'HANDBREMSE_ANGEZOGEN'},x.now());assert.equal(x.s.snapshot().nativeParked,true);
 x.s.negative('gearbox',{statusActualStageDrive:'D'});assert.equal(x.s.snapshot().nativeParked,false);
 x.s.negative('gearbox',{statusActualStageDrive:'P'});assert.equal(x.s.snapshot().nativeParked,true);
 x.s.negative('brake',{statusContactHandBrake:'HANDBREMSE_GELOEST'});assert.equal(x.s.snapshot().nativeParked,false);
});
test('native parked interlock denies stale, moving or unknown observations',()=>{
 const x=setup();park(x);x.s.observe('brake',{statusContactHandBrake:2},x.now());assert.equal(x.s.snapshot().nativeParked,true);
 x.s.observe('speed',{speedVehicleCentreOfGravity:1},x.now());assert.equal(x.s.snapshot().nativeParked,false);
 x.s.observe('speed',{speedVehicleCentreOfGravity:0},x.now());x.advance(1501);x.s.observe('speed',{speedVehicleCentreOfGravity:0},x.now());assert.equal(x.s.snapshot().nativeParked,false);
});

test('positive OEM non-drive-ready state plus fresh applied parking brake and zero speed can authorize without an unavailable gear field',()=>{
 const x=setup();x.s.observe('speed',{speedVehicleCentreOfGravity:0},x.now());x.s.observe('brake',{statusContactHandBrake:2},x.now());
 assert.equal(x.s.snapshot().nativeParked,false);
 x.s.observe('condition',{statusConditionVehicle:'WOHNEN'},x.now());assert.equal(x.s.snapshot().nativeParked,true);
 x.s.observe('condition',{statusConditionVehicle:'FAHREN'},x.now());assert.equal(x.s.snapshot().nativeParked,false);
 x.s.observe('condition',{statusConditionVehicle:'PRUEFEN_ANALYSE_DIAGNOSE'},x.now());assert.equal(x.s.snapshot().nativeParked,true);
 x.s.negative('selection',{statusGearSelectionDrive:'R'});assert.equal(x.s.snapshot().nativeParked,false);
});
test('non-drive-ready evidence must expire and brake release always revokes',()=>{
 const x=setup();x.s.observe('speed',{speedVehicleCentreOfGravity:0},x.now());x.s.observe('brake',{statusContactHandBrake:2},x.now());x.s.observe('condition',{statusConditionVehicle:7},x.now());assert.equal(x.s.snapshot().nativeParked,true);
 x.advance(1501);x.s.observe('speed',{speedVehicleCentreOfGravity:0},x.now());x.s.observe('brake',{statusContactHandBrake:2},x.now());assert.equal(x.s.snapshot().nativeParked,false);
 x.s.observe('condition',{statusConditionVehicle:7},x.now());x.s.negative('brake',{statusContactHandBrake:1});assert.equal(x.s.snapshot().nativeParked,false);
});
