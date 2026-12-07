'use strict';
const assert=require('assert'),{create,DEVICE,smartxPreflight}=require('../apps/m_tube/carlife-pcm-lease');
function fixture(initial=[],available=1){let rs=initial.slice(),writes=[],enabled=true;
 const port=create({qualified:true,permitted:()=>enabled,sig:{proxy:async()=>({getValue:async()=>rs.slice(),shutdown(){}}),call:async(p,m,a)=>{
  if(m==='getListMainSources')return [{name:'CarLifeMedia',sourceID:287,availability:available}];
  if(m==='getListMainSinks')return [{name:'MediaSink_Front',sinkID:1024,availability:1}];
  writes.push([m,a]);if(m==='connect'){rs.push({mainConnectionID:41,sourceID:287,sinkID:1024,connectionState:2});return {amError:0,mainConnectionID:41};}
  if(m==='disconnect'){rs=rs.filter(r=>r.mainConnectionID!==a.mainConnectionID);return {amError:0};}
  throw Error('unexpected');
 }}});
 return {port,writes,replace:r=>{rs=r;},block:()=>{enabled=false;}};
}
function preflight(groups,mode,missing=false){
 const fs={constants:{X_OK:1,R_OK:4,W_OK:2},lstatSync(p){
  if(p==='/run/smartx')return {isDirectory:()=>true,gid:917};
  if(missing)throw Object.assign(Error('missing'),{code:'ENOENT'});
  return {isFile:()=>true,nlink:1,mode};
 },accessSync(){}};
 return smartxPreflight(fs,{getgroups:()=>groups,getegid:()=>12233});
}
assert.equal(preflight([903,905,12202],0o660),'PCM_SMARTX_GROUP_MISSING');
assert.equal(preflight([917],0o660,true),'PCM_CARLIFE_LOCK_MISSING');
assert.equal(preflight([917],0o640),'PCM_CARLIFE_LOCK_MODE');
assert.equal(preflight([917],0o660),null);
(async()=>{assert.equal(create({qualified:false}),null);const spec={usage:'music',allowed:()=>true};
 for(const f of [fixture([],0),fixture([{mainConnectionID:7,sourceID:111,sinkID:1024,connectionState:2}]),fixture([{mainConnectionID:7,sourceID:287,sinkID:999,connectionState:2}])]){await assert.rejects(f.port.acquire(spec));assert.deepEqual(f.writes,[]);}
 let f=fixture(),h=await f.port.acquire(spec);assert.equal(h.device,DEVICE);assert(h.owns());await h.release();assert.deepEqual(f.writes.map(x=>x[0]),['connect','disconnect']);
 f=fixture();h=await f.port.acquire(spec);f.replace([{mainConnectionID:41,sourceID:111,sinkID:1024,connectionState:2}]);await new Promise(r=>setTimeout(r,450));assert(!h.owns());await h.release();assert.equal(f.writes.length,1);
 f=fixture();h=await f.port.acquire(spec);f.block();assert(!h.owns());await h.release();assert.deepEqual(f.writes.map(x=>x[0]),['connect','disconnect']);
 console.log('CarLife qualification adapter: qualified grant required, unavailable/busy refused, owned-only cleanup and ID reuse verified.');
})().catch(e=>{console.error(e);process.exitCode=1;});
