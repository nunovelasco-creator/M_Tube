'use strict';
const assert=require('assert'),E=require('events'),create=require('../apps/tubehaus_mgu_check/display-priority').create;
function renderer(){return Object.assign(new E(),{ready:true,native:true,front:true,onScreen:true});}
let r=renderer(),focus=true,lost=0,restored=0;
const m=create({getRenderer:()=>r,focused:()=>focus,lost:()=>lost++,restored:()=>restored++});
m.sync();assert.equal(restored,1);
r.front=false;r.emit('state');assert.equal(lost,1);
r.emit('state');assert.equal(lost,1);
r.front=true;r.onScreen=false;r.emit('state');assert.equal(restored,1);
r.onScreen=true;r.emit('state');assert.equal(restored,2);
focus=false;m.sync();assert.equal(lost,2);
focus=true;m.sync();assert.equal(restored,3);
const old=r;r=renderer();m.sync();assert.equal(lost,3);assert.equal(restored,4);assert.equal(old.listenerCount('state'),0);
r.ready=false;r.emit('close');assert.equal(lost,4);
m.close();assert.equal(r.listenerCount('state'),0);
console.log('Display priority: stock renderer state loss and replacement release the video view without new vehicle signals.');
