'use strict';
const assert=require('assert').strict,E=require('events');
const C=require('../apps/tubehaus_mgu_check/cluster-media-host');
const Canvas=require('../kit/runtime/canvas').Canvas;
const client=new E();let granted=false,id=0,liveTick,dropped=[],pulses=0,stopped=0,unref=0,uploaded=0;
Object.assign(client,{ready:true,backend:'id7',targets:'panel:1920x720,hud:800x480',
 image(){return ++id;},pixels(){uploaded++;return true;},set(){},drop(ref){dropped.push(ref);}});
assert.equal(C.create({client},Canvas),null);
assert.equal(C.create({verified:true,client},Canvas),null);
assert.equal(C.create({verified:false,client,grant:()=>true},Canvas),null);
assert.equal(client.eventNames().length,0,'default attaches no renderer client');
const binding=C.create({verified:true,client,grant:()=>granted,hudNavigation:{state:()=>'free',subscribe:()=>()=>{}}},Canvas,{
 set(cb,ms){assert.equal(ms,1000);liveTick=cb;return {unref(){unref++;}};},
 clear(){stopped++;}
});
const prefs={clusterMediaDestination:'hud',hudProgress:'on'};
const play={state:'playing',item:{id:'abcdefghijk',title:'Current track'},position:1};
const app={refreshCluster(){pulses++;binding.controller.update(prefs,play);}};
assert(binding.start(app));assert.equal(binding.start(app),false);assert.equal(unref,1);
liveTick();assert.equal(id,0,'not even a tick grants the target');
granted=true;liveTick();assert.equal(uploaded,1);
play.position=9;liveTick();assert.equal(uploaded,2);
client.emit('target','hud','parked','stock','warning',false,false);assert.deepEqual(dropped,[1]);
liveTick();assert.equal(id,1,'must not replace yielded overlay');
binding.controller.clear();assert.equal(stopped,0,'Power-off can clear without terminating refresh for reopen');
binding.controller.close();liveTick();binding.close();
assert.equal(client.eventNames().length,0);assert.equal(stopped,1);assert.equal(pulses,4);
console.log('Opt-in native host binding: no inferred grant, background refresh, priority yield and lifecycle cleanup.');
