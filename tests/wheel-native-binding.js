'use strict';
const assert=require('assert'),path=require('path');
const appPath=path.resolve('dist/tubehaus_mgu_check/source/javascript');
const {create,IFACE}=require(path.join(appPath,'wheel-input'));
const {createWheel}=require(path.join(appPath,'media-wheel'));
const manifest=require('../apps/tubehaus_mgu_check/app.json');
assert.equal(manifest.signals[IFACE].statusSearchSwitch1,'rs');
async function run(){
 let resolve,handler,closes=0,opens=0,owned=false,steps=[];
 const wheel=createWheel({owns:()=>owned,step:d=>steps.push(d)});
 const binding=create({signals:{watch(iface,instance,h){assert.equal(iface,IFACE);assert.equal(instance,'1');handler=h.statusSearchSwitch1;opens++;return new Promise(r=>{resolve=r;});}},event:wheel.event,reset:wheel.reset});
 const opening=binding.start();await Promise.resolve();assert.equal(opens,1);
 const first=handler;const stop=binding.stop();first(0);first(2);first(0);assert.deepEqual(steps,[]);
 resolve({shutdown:async()=>{closes++;}});assert.equal(await opening,false);await stop;assert.equal(closes,1);
 const again=binding.start();await Promise.resolve();assert.equal(opens,2);resolve({shutdown:async()=>{closes++;}});await again;
 owned=true;first(0);first(2);first(0);assert.deepEqual(steps,[]);
 handler(2);handler(0);assert.deepEqual(steps,[],'no fresh release before first press');
 handler(2);handler(2);handler(0);assert.deepEqual(steps,[1]);
 owned=false;handler(1);handler(0);assert.deepEqual(steps,[1]);
 owned=true;handler(1);handler(0);assert.deepEqual(steps,[1,-1]);
 await binding.stop();handler(0);handler(2);handler(0);assert.deepEqual(steps,[1,-1]);assert.equal(closes,2);
 console.log('Steering wheel: optional BMW subscription, owned route only, press debounce and late callback cleanup.');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
