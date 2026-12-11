'use strict';
const assert=require('assert/strict');
const {createSession}=require('../dist/m_tube/source/javascript/session');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
 const opens=[],logs=[];
 const native={verified:true,allowed:()=>true,open:(item,o)=>{
  let finish;const h={item,requested:o.position,pos:o.position,done:new Promise(r=>{finish=r}),stop:reason=>finish({reason}),position:()=>h.pos,fail:reason=>finish({reason})};
  opens.push(h);return h;
 }};
 const session=createSession({openAudio:native.open,nativePresentation:native,log:(stage,code)=>logs.push(code)});
 try{
  const v={id:'video1',seconds:120};
  assert(await session.play([v],v.id,'video',21));
  opens[0].pos=28;opens[0].fail('audio-network-timeout');await tick();
  assert.equal(opens.length,2);assert.equal(opens[1].requested,28);
  assert(logs.includes('STREAM_RETRY_ONCE'));
  opens[1].fail('audio-network-timeout');await tick();
  assert.equal(opens.length,2);assert.equal(session.snapshot().error,'audio-network-timeout');
  assert(await session.play([v],v.id,'video',40));
  opens[2].fail('audio-http-403');await tick();
  assert.equal(opens.length,3);assert.equal(session.snapshot().error,'audio-http-403');
  assert(await session.play([v],v.id,'video',0));
  const stop=session.shutdown();opens[3].fail('audio-network-timeout');await stop;await tick();
  assert.equal(opens.length,4);assert(session.snapshot().closed);
  console.log('OAP recovery: one retry at latest checkpoint; no retry on HTTP 403 or Shutdown.');
 }finally{await session.shutdown();}
})().catch(e=>{console.error(e);process.exitCode=1;});
