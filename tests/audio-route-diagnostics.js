'use strict';
const assert=require('assert'),scan=require('../apps/m_tube/audio-route-diagnostics').scan,clean=require('../apps/m_tube/technical-log').clean;
(async()=>{
 let called=[],closed=0;
 const source=[{sourceID:11,name:'AndroidAutoMedia'},{sourceID:12,name:'OapGenericMedia'},{sourceID:13,name:'private media title'}];
 const sink=[{sinkID:1024,name:'MediaSink_Front'}];let links=[{sourceID:11,sinkID:1024,connectionState:'CS_CONNECTED'},{sourceID:12,sinkID:1024,connectionState:2},{sourceID:13,sinkID:1024,connectionState:2},{sourceID:11,sinkID:1024,connectionState:4},{sourceID:12,sinkID:999,connectionState:2}];
 const sig={proxy:async(i,n)=>{assert(i.includes('CommandControl'));assert.equal(n,'1');return {shutdown(){closed++;}};},call:async(p,m,a)=>{called.push(m);assert.deepStrictEqual(a,{});if(m==='getListMainSources')return {amError:0,listMainSources:source};if(m==='getListMainSinks')return {amError:'E_OK',listMainSinks:sink};if(m==='getListMainConnections')return {amError:0,listConnections:links};throw Error('unexpected write');}};
 const v=await scan(sig);assert.deepStrictEqual(v.map(e=>e.code),['ROUTE_ANDROID_AUTO_S11_D1024','ROUTE_OAP_S12_D1024','ROUTE_OTHER_S13_D1024']);v.forEach(e=>assert.equal(clean(e.code),e.code));assert.equal(closed,1);assert.equal(called.length,3);links=[];assert.equal((await scan(sig))[0].code,'ROUTE_NO_ACTIVE');assert.equal((await scan({}))[0].code,'ROUTE_CATALOG_UNAVAILABLE');const pcm=async()=>{const v=await scan(sig,{pcm:true});v.forEach(e=>assert.equal(clean(e.code),e.code));assert.equal(v[v.length-1].code,'PCM_OUTPUT_UNVERIFIED');return v.find(e=>e.code.startsWith('PCM_SOURCE_')||e.code==='PCM_FRONT_OCCUPIED').code;};
 assert.equal(await pcm(),'PCM_SOURCE_NOT_ADVERTISED');
 // Projection sources never qualify even if their route is idle.
 source.push({sourceID:14,name:'CarLifeMedia',availability:1},{sourceID:15,name:'CarPlayMain',availability:1});
 assert.equal(await pcm(),'PCM_SOURCE_NOT_ADVERTISED');
 const owned={sourceID:16,name:'M_TubeMedia',availability:1};source.push(owned);sink[0].availability={availability:'A_AVAILABLE'};
 assert.equal(await pcm(),'PCM_SOURCE_ADVERTISED');
 links=[{sourceID:11,sinkID:1024,connectionState:'CS_CONNECTING'}];assert.equal(await pcm(),'PCM_FRONT_OCCUPIED');
 links=[];owned.availability=0;assert.equal(await pcm(),'PCM_SOURCE_UNAVAILABLE');
 owned.availability=1;source.push({sourceID:17,name:'M-TubeMedia',availability:1});assert.equal(await pcm(),'PCM_SOURCE_AMBIGUOUS');
 assert(called.every(m=>/^getListMain(Sources|Sinks|Connections)$/.test(m)));
 const car=()=>scan(sig,{pcm:true}).then(v=>v.find(e=>e.code.startsWith('PCM_CARLIFE_')).code);
 assert.equal(await car(),'PCM_CARLIFE_FREE');
 links=[{sourceID:11,sinkID:1024,connectionState:'CS_CONNECTED'}];assert.equal(await car(),'PCM_CARLIFE_OCCUPIED');
 links=[];source.find(x=>x.name==='CarLifeMedia').availability=0;assert.equal(await car(),'PCM_CARLIFE_UNAVAILABLE');
 source.find(x=>x.name==='CarLifeMedia').availability=1;
 const fieldSig={proxy:async()=>({getValue:async name=>{assert.equal(name,'listOfMainConnections');return [];}}),call:async(p,m,a)=>{if(m==='getListMainConnections')throw Error('method unavailable');return sig.call(p,m,a);}};
 assert((await scan(fieldSig,{pcm:true})).some(e=>e.code==='PCM_CARLIFE_FREE'));
 assert(called.every(m=>/^getListMain(Sources|Sinks|Connections)$/.test(m)));
 console.log('Audio route diagnostics: read-only catalogue, dedicated PCM candidate checks, occupied and ambiguous routes, no writes.');
})().catch(e=>{console.error(e);process.exitCode=1;});
