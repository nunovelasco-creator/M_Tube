'use strict';
const assert=require('assert').strict;
const {routeState}=require('../apps/tubehaus_mgu_check/hud-route-state');
const free={fresh:true,guidance:'INACTIVE',provider:'NONE',carPlay:false,androidAuto:false};
assert.equal(routeState(free),'free');
for(const route of [{guidance:'ACTIVE'},{guidance:2},{carPlay:true},{androidAuto:true},{provider:'CAR_PLAY'},
 {provider:'ANDROID_AUTO'},{provider:'OTHER'},{carPlay:true,androidAuto:true}]){
 assert.equal(routeState({...free,...route}),'guiding');
}
for(const missing of [{fresh:false},{fresh:undefined},{guidance:undefined},{provider:null},{carPlay:null},{androidAuto:undefined},{guidance:'UNKNOWN'},{provider:'UNRECOGNIZED'}]){
 assert.equal(routeState({...free,...missing}),'unknown');
}
assert.equal(routeState(null),'unknown');
console.log('Route snapshots: Android Auto, CarPlay and native navigation all take priority; incomplete data never means free.');
