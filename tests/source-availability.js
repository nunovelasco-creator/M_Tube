'use strict';
const assert=require('assert'),path=require('path'),base=path.resolve('dist/m_tube/source/javascript');
const resolver=require(path.join(base,'resolver')),player=require(path.join(base,'player-source'));
const {wait}=require(path.join(base,'source-availability'));
const id='abcdefghijk',url='https://r1.googlevideo.com/videoplayback?fixture=1';
const video={protocol:'https',ext:'mp4',vcodec:'avc1',acodec:'none',height:720,url,available_at:1010};
const audio={protocol:'https',ext:'m4a',vcodec:'none',acodec:'mp4a',url,available_at:1012};
const info={id,availability:'public',duration:180,formats:[video,audio]};
assert.equal(resolver.chooseAV(info,id,720).availableAt,1012);
assert.equal(resolver.chooseAudio(info,id).availableAt,1012);
assert.equal(resolver.choose({...info,formats:[{...video,acodec:'mp4a'}]},id).availableAt,1010);
let wall=1000000,elapsed=0,seq=0,queue=new Map(),events=[],allowed=true;
const clock={wall:()=>wall,mono:()=>elapsed,set(fn,ms){queue.set(++seq,{fn,at:elapsed+ms});return seq;},clear:id=>queue.delete(id)};
function advance(ms){elapsed+=ms;for(const [id,t] of Array.from(queue))if(t.at<=elapsed&&queue.delete(id))t.fn();}
(async()=>{
 let complete=false;const h=wait({availableAt:1012},{clock,allowed:()=>allowed,log:s=>events.push(s)});
 h.promise.then(()=>complete=true);await Promise.resolve();assert(!complete);
 advance(11999);await Promise.resolve();assert(!complete);advance(1);await h.promise;assert(complete);assert.deepEqual(events,['SOURCE_WAIT','SOURCE_AVAILABLE']);assert.equal(queue.size,0);
 const now=1000+elapsed/1000;wall=now*1000;
 let c=wait({availableAt:now+5},{clock,allowed:()=>allowed});const cancel=assert.rejects(c.promise,/cancelled/);c.cancel();await cancel;assert.equal(queue.size,0);
 c=wait({availableAt:now+5},{clock,allowed:()=>allowed});const revoke=assert.rejects(c.promise,/authorization-lost/);allowed=false;advance(100);await revoke;assert.equal(queue.size,0);allowed=true;
 await assert.rejects(wait({availableAt:now+121},{clock,allowed:()=>allowed}).promise,e=>e.code==='SOURCE_WAIT_LIMIT');
 const old=resolver.resolve;let calls=0;
 try{
  resolver.resolve=()=>{calls++;return {promise:Promise.reject(Object.assign(Error('HTTP 403'),{code:'HTTP_403'})),cancel(){}};};
  await assert.rejects(player.start(id,'av',{allowed:()=>true,availabilityClock:clock}).promise,e=>e.code==='HTTP_403');assert.equal(calls,1);assert.equal(queue.size,0);
 }finally{resolver.resolve=old;}
 console.log('Selected audio/video availability retained; bounded monotonic wait, cancellation, authorization and no retry on HTTP 403.');
})().catch(e=>{console.error(e);process.exitCode=1;});
