'use strict';
var assert=require('assert'),buffer=require('../src/buffer'),policy=require('../src/playback-policy'),metrics=require('../src/metrics'),session=require('../src/session');
async function run(){
 var r=buffer.ranges();r.add(10,20);r.add(0,5);r.add(5,10);assert.deepStrictEqual(r.snapshot(),[[0,20]]);assert.equal(r.ahead(4),16);assert.equal(r.ahead(21),0);
 var c=buffer.cache(8);assert(c.put('a',Buffer.alloc(4)));assert(c.put('b',Buffer.alloc(4)));c.pin('a',true);assert(c.put('c',Buffer.alloc(4)));assert.equal(c.get('b'),null);assert(!c.put('d',Buffer.alloc(8)));assert.equal(c.stats().bytes,8);c.clear();assert.equal(c.stats().bytes,0);console.log('PASS intervals, cache budget, pin and eviction');
 assert.equal(policy.sync(1000,1200).action,'hold');assert.equal(policy.sync(1000,800).action,'drop-late');assert.equal(policy.sync(1000,1020).action,'render');
 var adapt=policy.adaptive();function sample(now,current,b){return adapt({now:now,current:current,bufferSeconds:b,variants:[360,480,720]});}
 assert.equal(sample(0,720,1),null);assert.equal(sample(2000,720,1),480);assert.equal(sample(3000,480,1),null);assert.equal(sample(4000,480,25),null);assert.equal(sample(49000,480,25),720);
 assert.equal(policy.recovery('AUTH_REQUIRED',0,true),null);assert.equal(policy.recovery('NETWORK_TIMEOUT',1,true),2000);assert.equal(policy.recovery('NETWORK_TIMEOUT',3,true),null);console.log('PASS A/V clock, adaptive hysteresis, bounded recovery policy');
 var m=metrics.create(function(){return 1;});assert(m.set('fps',30));assert(!m.set('token',123));assert(!m.event('https://example.test'));for(var i=0;i<140;i++)m.event('START');assert.equal(m.snapshot().events.length,120);console.log('PASS bounded diagnostic schema');
 var s=session.create(),calls=0,cancels=0,allow=true,o={allowed:function(){return allow;}};
 var p={resolve:function(id){calls++;return {promise:Promise.resolve({id:id}),cancel:function(){cancels++;}};}};
 var d={resolve:function(){return {promise:Promise.reject(Object.assign(Error('denied'),{code:'AUTH_REQUIRED'})),cancel:function(){}};}};
 assert.equal((await s.start(p,'a','audio',o).promise).id,'a');await s.prefetch(p,'b','audio',o);var h=s.claim(p,'b','audio',o);assert(h);assert.equal((await h.promise).id,'b');assert.equal(calls,2);s.stop();assert.equal(cancels,2);
 try{await s.start(d,'a','audio',o).promise;assert.fail('denial accepted');}catch(e){assert.equal(e.code,'AUTH_REQUIRED');}assert.equal(calls,2);
 var resolve;var slow={resolve:function(){return {promise:new Promise(function(r){resolve=r;}),cancel:function(){}};}};var obsolete=s.start(slow,'a','audio',o);s.stop();resolve({id:'a'});try{await obsolete.promise;assert.fail('obsolete accepted');}catch(e){assert.equal(e.code,'authorization-lost');}
 allow=false;assert.throws(function(){s.start(p,'a','audio',o);},/authorization-lost/);console.log('PASS provider boundary, prefetch handoff, denial and cancellation');
}
require('./dkombi.test');
require('./display-visibility.test');
run().catch(function(e){console.error(e);process.exitCode=1;});
