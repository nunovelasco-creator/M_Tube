'use strict';
const assert=require('assert'),path=require('path');
const appPath=path.resolve('dist/m_tube/source/javascript');
const {create,IFACE}=require(path.join(appPath,'wheel-input'));
const {createWheel}=require(path.join(appPath,'media-wheel'));
const manifest=require('../apps/m_tube/app.json');
assert.equal(manifest.signals[IFACE].statusSearchSwitch1,'rs');
async function run(){
 let resolve,handler,closes=0,opens=0,owned=false,steps=[];
 let now=1000,logs=[];const wheel=createWheel({owns:()=>owned,step:d=>{steps.push(d);return true;},clock:()=>now,log:c=>logs.push(c)});
 const binding=create({signals:{watch(iface,instance,h,log,opts){assert.equal(opts.notificationsOnly,true);assert.equal(opts.strictSubscribe,true);assert.equal(iface,IFACE);assert.equal(instance,'1');handler=h.statusSearchSwitch1;opens++;return new Promise(r=>{resolve=r;});}},event:wheel.event,reset:wheel.reset});
 const opening=binding.start();await Promise.resolve();assert.equal(opens,1);
 const first=handler;const stop=binding.stop();first(0);first(2);first(0);assert.deepEqual(steps,[]);
 resolve({shutdown:async()=>{closes++;}});assert.equal(await opening,false);await stop;assert.equal(closes,1);
 const again=binding.start();await Promise.resolve();assert.equal(opens,2);resolve({shutdown:async()=>{closes++;}});await again;
 owned=true;handler({unexpected:'not logged'});handler({unexpected:'not logged'});assert.equal(logs.filter(c=>c==='WHEEL_INPUT_STRUCT_NO_FIELD').length,1);handler(7);assert(logs.includes('WHEEL_INPUT_ENUM_7'));handler({operationPushButtonAudioAutomaticTuningSteeringWheel:{value:2}});assert(logs.includes('WHEEL_INPUT_NESTED'));assert.deepEqual(steps,[]);first(0);first(2);first(0);assert.deepEqual(steps,[]);
 handler(2);assert.deepEqual(steps,[]);handler(2);handler(0);assert.deepEqual(steps,[1],'first tap accepted without neutral initial event');
 now+=100;handler('2');handler('0');assert.deepEqual(steps,[1],'duplicate tap suppressed');
 now+=300;handler({operationPushButtonAudioAutomaticTuningSteeringWheel:'SUCHLAUF_AUFWAERTS_MENUE_SKIP_RECHTS'});handler(3);handler(0);assert.deepEqual(steps,[1,1]);
 owned=false;handler(1);handler(0);assert.deepEqual(steps,[1,1]);
 owned=true;handler(1);owned=false;handler(0);assert.deepEqual(steps,[1,1],'focus must still be owned on release');
 owned=true;handler(1);handler(0);assert.deepEqual(steps,[1,1,-1]);
 handler(2);now+=2100;handler(0);assert.deepEqual(steps,[1,1,-1],'long press does not skip');
 await binding.stop();handler(0);handler(2);handler(0);assert.deepEqual(steps,[1,1,-1]);assert.equal(closes,2);
 console.log('Steering wheel: optional BMW subscription, owned route only, press debounce and late callback cleanup.');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
