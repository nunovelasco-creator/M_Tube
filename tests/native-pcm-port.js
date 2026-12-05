'use strict';
const assert=require('assert'),path=require('path'),{create,DEVICE}=require(path.resolve('dist/tubehaus_mgu_check/source/javascript/native-pcm-port'));
const spec={sampleRate:48000,channels:2,format:'s16le',allowed:()=>true};
function fixture(initial,sinkName){
 let records=initial||[],connects=0,disconnects=[],written=0,opened=0,stops=0,can=true,shut=0;
 const am={getValue:async()=>records.slice(),shutdown:async()=>{shut++;}};
 const sig={proxy:async()=>am,call:async(p,m,a)=>{
  if(m==='getListMainSources')return [{name:'CarLifeMedia',sourceID:287}];
  if(m==='getListMainSinks')return [{name:sinkName||'MediaSink_Front',sinkID:1024}];
  if(m==='connect'){connects++;records.push({mainConnectionID:41,sourceID:287,sinkID:1024,connectionState:'CS_CONNECTED'});return {amError:'E_OK',mainConnectionID:41};}
  if(m==='disconnect'){disconnects.push(a.mainConnectionID);records=records.filter(x=>x.mainConnectionID!==a.mainConnectionID);return {amError:'E_OK'};}
  throw Error('unexpected operation '+m);
 }};
 const port=create({verified:true,sig,allowed:()=>can,openSink:device=>{
  assert.equal(device,DEVICE);opened++;let close;
  return {done:new Promise(r=>{close=r;}),write:b=>{written+=b.length;return true;},stop:r=>{stops++;close({reason:r});}};
 }});
 return {port,replace:r=>{records=r;},block:()=>{can=false;},stats:()=>({connects,disconnects,written,opened,stops,shut})};
}
(async()=>{
 assert.equal(create({verified:false}),null);
 let f=fixture([{mainConnectionID:9,sourceID:287,sinkID:1,connectionState:'CS_CONNECTED'}]);
 await assert.rejects(f.port.open(spec),/occupied/);assert.equal(f.stats().connects,0);assert.equal(f.stats().opened,0);assert.deepEqual(f.stats().disconnects,[]);
 f=fixture();let h=await f.port.open(spec);assert(h.ownsAudioFocus());assert(h.write(Buffer.alloc(8192,11)));assert.equal(f.stats().written,8192);
 await assert.rejects(f.port.open(spec),/authorization unavailable/);
 await h.stop('power');assert.deepEqual(await h.done,{reason:'power'});assert.deepEqual(f.stats().disconnects,[41]);assert.equal(f.stats().stops,1);
 h=await f.port.open(spec);assert(h.ownsAudioFocus());f.replace([{mainConnectionID:41,sourceID:111,sinkID:1024,connectionState:'CS_CONNECTED'}]);
 assert.deepEqual(await h.done,{reason:'pcm-audio-focus-lost'});assert(!h.write(Buffer.alloc(4)));assert.deepEqual(f.stats().disconnects,[41]);
 f=fixture([],'MediaSinkFront');h=await f.port.open(spec);f.block();assert.deepEqual(await h.done,{reason:'pcm-authorization-lost'});assert.deepEqual(f.stats().disconnects,[41]);
 console.log('Native PCM route: verified CarLifeMedia identity, busy route untouched, nonzero PCM forwarded, own-only disconnect, reuse and revocation handled.');
})().catch(e=>{console.error(e);process.exitCode=1;});
