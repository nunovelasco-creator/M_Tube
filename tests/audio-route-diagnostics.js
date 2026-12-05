'use strict';
const assert=require('assert'),scan=require('../apps/m_tube/audio-route-diagnostics').scan,clean=require('../apps/m_tube/technical-log').clean;
(async()=>{
 let called=[],closed=0;
 const source=[{sourceID:11,name:'AndroidAutoMedia'},{sourceID:12,name:'OapGenericMedia'},{sourceID:13,name:'private media title'}];
 const sink=[{sinkID:1024,name:'MediaSink_Front'}];let links=[{sourceID:11,sinkID:1024,connectionState:'CS_CONNECTED'},{sourceID:12,sinkID:1024,connectionState:2},{sourceID:13,sinkID:1024,connectionState:2},{sourceID:11,sinkID:1024,connectionState:4},{sourceID:12,sinkID:999,connectionState:2}];
 const sig={proxy:async(i,n)=>{assert(i.includes('CommandControl'));assert.equal(n,'1');return {shutdown(){closed++;}};},call:async(p,m,a)=>{called.push(m);assert.deepStrictEqual(a,{});if(m==='getListMainSources')return {amError:0,listMainSources:source};if(m==='getListMainSinks')return {amError:'E_OK',listMainSinks:sink};if(m==='getListMainConnections')return {amError:0,listConnections:links};throw Error('unexpected write');}};
 const v=await scan(sig);assert.deepStrictEqual(v.map(e=>e.code),['ROUTE_ANDROID_AUTO_S11_D1024','ROUTE_OAP_S12_D1024','ROUTE_OTHER_S13_D1024']);v.forEach(e=>assert.equal(clean(e.code),e.code));assert.equal(closed,1);assert.equal(called.length,3);links=[];assert.equal((await scan(sig))[0].code,'ROUTE_NO_ACTIVE');assert.equal((await scan({}))[0].code,'ROUTE_CATALOG_UNAVAILABLE');console.log('Audio route diagnostics: read-only, strict catalog, bounded classified log, no names or writes.');
})().catch(e=>{console.error(e);process.exitCode=1;});
