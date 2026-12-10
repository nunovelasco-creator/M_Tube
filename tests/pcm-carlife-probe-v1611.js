'use strict';
const assert=require('node:assert/strict'),{EventEmitter}=require('node:events');
const {run}=require('../dist/m_tube_pcm/source/javascript/pcm-carlife-probe');
const {DEVICE}=require('../dist/m_tube_pcm/source/javascript/carlife-pcm-lease');
async function main(){
 let launches=0,releases=0,opens=0;
 const toy=(owns=true)=>({device:DEVICE,owns:()=>owns,release:async()=>{releases++;}});
 const o={allowed:()=>true,access:()=>{},route:{preflight:()=>null,acquire:async()=>{opens++;return toy();}},spawn:(bin,args)=>{
  launches++;assert.equal(bin,'/usr/bin/aplay');assert.equal(args[2],DEVICE);
  const c=new EventEmitter();c.stdin=new EventEmitter();c.stderr=new EventEmitter();
  c.stdin.end=b=>{assert.equal(b.length,48000);assert(b.some(x=>x!==0));queueMicrotask(()=>c.emit('close',0));};
  c.kill=()=>{};return c;
 }};
 assert.equal(await run(o),'PCM_SENT_CONFIRM_SOUND');assert.equal(releases,1);
 assert.equal(await run({...o,route:{...o.route,preflight:()=> 'PCM_SMARTX_GROUP_MISSING'}}),'PCM_SMARTX_GROUP_MISSING');
 assert.equal(await run({...o,route:{...o.route,acquire:async spec=>{spec.log('PCM_CARLIFE_OCCUPIED');throw Error();}}}),'PCM_CARLIFE_OCCUPIED');
 assert.equal(await run({...o,allowed:()=>false}),'CANCELLED');
 assert.equal(launches,1);assert.equal(opens,1);
}
main().catch(e=>{console.error(e);process.exitCode=1;});
