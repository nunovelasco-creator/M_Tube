'use strict';
const assert=require('node:assert/strict'),ring=require('../apps/m_tube/bube-ring-port'),session=require('../apps/m_tube/bube-native-clock');
const original=ring.create,id='DemoVideo01',wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let commands=[],state='idle',seq=0,pos=0,clock=2.4,audible=false,closed=false,unblock,logs=[],resume=0,switching=false;
 ring.create=()=>({read:()=>({seq}),draw:()=>true,unpresent(){},close(){}});
 const decoder={file:'/fixture',source:{},command:async line=>{
  commands.push(line);
  if(line.startsWith('play '))state='buffering';
  if(line==='pause'){state='paused';seq=Math.max(seq,1);}
  if(line==='resume'){resume++;state=resume===1?'paused':'playing';if(resume>1)seq++;}
  if(line.startsWith('seek ')){pos=Number(line.split(' ')[1]);state='buffering';}
  return line==='status'?{ok:true,id,state,frames:seq,pos,dur:30}:{ok:true};
 },close:async()=>{closed=true;}};
 const handle=session.start({id,engine:{verified:true,audioMode:'oap-file',open:async spec=>{spec.onSourceReady(decoder.source);return decoder;}},presentationVerified:true,allowed:()=>true,audioAllowed:()=>true,record:{},log:(s,c)=>logs.push(c),openAudio:o=>{
  const done=new Promise(r=>{unblock=r;});Promise.resolve().then(()=>o.beforePlay()).then(()=>{audible=true;},()=>unblock({reason:'failed'}));
  return {done,stop:r=>unblock({reason:r}),position:()=>audible&&!switching?clock:null,duration:()=>30,ownsAudioFocus:()=>audible&&!switching,phase:()=>switching?'switching':audible?'playing':'audio'};
 }});
 async function until(fn){const end=Date.now()+6000;while(!fn()&&Date.now()<end)await wait(30);assert(fn());}
 try{
  await until(()=>handle.phase()==='playing');assert(commands.includes('seek 2.400'));assert(logs.includes('BUBE_SYNC_ATTEMPT_1'));assert(handle.draw({},{}));
  const seeks=commands.filter(c=>c.startsWith('seek ')).length;
  clock=3.45;await wait(700);assert(handle.draw({},{}),'moderate drift must not hide a presented frame');assert.equal(commands.filter(c=>c.startsWith('seek ')).length,seeks);
  switching=true;await until(()=>logs.includes('BUBE_OAP_HANDOFF_HOLD'));assert(handle.draw({},{}),'same-track handoff keeps the picture');assert.equal(handle.position(),null);assert.equal(handle.clusterPosition(),3.45);assert.equal(handle.ownsAudioFocus(),false);
  clock=2.5;switching=false;await until(()=>logs.includes('BUBE_OAP_HANDOFF_RESUME'));assert(handle.draw({},{}));assert.equal(commands.filter(c=>c.startsWith('seek ')).length,seeks,'small handoff does not seek');
  assert.equal(handle.clusterPosition(),2.5);
  clock=5;await wait(1600);assert(handle.draw({},{}),'brief larger clock drift does not flash loading');assert.equal(commands.filter(c=>c.startsWith('seek ')).length,seeks,'hysteresis and cooldown prevent repetitive seeks');
  assert.equal(commands.filter(c=>c.startsWith('play ')).length,1);assert(audible);
 }finally{handle.stop('test');await handle.done;ring.create=original;}
 assert(closed);console.log('First-frame recovery from a paused decoder and progressive OAP handoff uses a fresh synchronized frame without reopening audio.');
})().catch(e=>{console.error(e);process.exitCode=1;});
