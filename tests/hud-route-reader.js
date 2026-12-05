'use strict';
const assert=require('assert').strict;
const {create}=require('../apps/tubehaus_mgu_check/hud-route-reader');
const {routeState}=require('../apps/tubehaus_mgu_check/hud-route-state');
(async()=>{
 let now=0,tick,stopped=0,stoppedClock=0;
 const watch=[];
 const signals={async watch(iface,instance,handlers,log,opts){
  assert.equal(opts.pollMs,1500);
  const handle={available:true,shutdown(){stopped++;}};watch.push({iface,handlers,handle});return handle;
 }};
 const reader=create(signals,{now:()=>now,set:cb=>(tick=cb,1),clear:()=>{stoppedClock++;}});
 const changes=[];reader.subscribe(()=>changes.push(routeState(reader.snapshot())));
 await reader.ready;
 const [bmw,ios,aa]=watch;
 assert.equal(routeState(reader.snapshot()),'unknown');
 bmw.handlers.guidanceState('INACTIVE');bmw.handlers.guidingProvider('NONE');
 ios.handlers.projectedGuidanceActive(false);assert.deepEqual(changes,[]);
 aa.handlers.projectedGuidanceActive(false);assert.deepEqual(changes,['free']);
 aa.handlers.projectedGuidanceActive(true);assert.deepEqual(changes,['free','guiding']);
 aa.handlers.projectedGuidanceActive(false);
 aa.handle.available=false;tick();assert.equal(changes.at(-1),'unknown');
 aa.handle.available=true;tick();assert.equal(changes.at(-1),'unknown','never reuse a reading from the previous connection');
 aa.handlers.projectedGuidanceActive(false);assert.equal(changes.at(-1),'free');
 now=4001;tick();assert.equal(changes.at(-1),'unknown');
 reader.close();await Promise.resolve();assert.equal(stopped,3);assert.equal(stoppedClock,1);
 assert.equal(reader.snapshot(),null);
 const saved=global.performance;
 try{
  global.performance=undefined;
  const legacy=create(signals);
  await legacy.ready;
  assert.equal(routeState(legacy.snapshot()),'unknown','default clock supports the older BMW runtime');
  legacy.close();
 }finally{global.performance=saved;}
 console.log('Read-only AppKit route reader: no guidance means HUD free only with fresh readings from all three sources.');
})().catch(err=>{console.error(err);process.exitCode=1;});
