'use strict';
const assert=require('assert'),ring=require('../apps/m_tube/bube-ring-port'),session=require('../apps/m_tube/bube-native-clock');
const original=ring.create,id='DemoVideo01';
(async()=>{
 let commands=[],state='idle',frames=0,audible=false,closed=false,unblock,log=[],audioOpened=false,decoderOpened=false;
 ring.create=()=>({read:()=>({seq:1}),draw:()=>true,unpresent(){},close(){}});
 const decoder={file:'/fixture',source:{},command:async line=>{commands.push(line);if(line.startsWith('play '))state='buffering';if(line==='pause'){state='paused';frames=1;}if(line==='resume')state='playing';return line==='status'?{ok:true,id,state,frames,pos:0.1,dur:30}:{ok:true};},close:async()=>{closed=true;}};
 const handle=session.start({id,engine:{verified:true,audioMode:'oap-file',open:async spec=>{spec.onSourceReady(decoder.source);assert(audioOpened,'audio transfer starts before decoder readiness');assert(!audible,'native playback waits for the video prebuffer');await new Promise(r=>setTimeout(r,25));decoderOpened=true;return decoder;}},presentationVerified:true,allowed:()=>true,audioAllowed:()=>true,record:{},log:(s,c)=>log.push(c),openAudio:o=>{
   assert(!decoderOpened,'audio is prepared concurrently with decoder startup');audioOpened=true;
   const done=new Promise(r=>{unblock=r;});Promise.resolve().then(()=>o.beforePlay()).then(()=>{assert(decoderOpened&&log.includes('BUBE_PREBUFFER_READY'));audible=true;},()=>{unblock({reason:'failed'});});
   return {done,stop:r=>unblock({reason:r}),position:()=>audible?0.1:null,duration:()=>30,ownsAudioFocus:()=>audible};
 }});
 try{const until=Date.now()+3000;while(handle.phase()!=='playing'&&Date.now()<until)await new Promise(r=>setTimeout(r,20));
 assert.equal(handle.phase(),'playing');assert(commands.indexOf('pause')<commands.indexOf('resume'));assert(log.indexOf('OAP_TRANSFER_PARALLEL_START')<log.indexOf('BUBE_PREBUFFER_READY'));assert(log.indexOf('BUBE_PREBUFFER_READY')<log.indexOf('OAP_CLOCK_ACTIVE'));assert(log.some(c=>c.startsWith('OAP_START_TOTAL_MS_')));assert(handle.draw({},{}));assert(log.includes('BUBE_FRAME_PRESENTED'));
 }finally{handle.stop('test');await handle.done;ring.create=original;}
 assert(closed);console.log('First frame held before native audio, resumed against audio clock; display confirmation and cleanup passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
