'use strict';
// A documented ID7 PCM route. It never takes over another client's audio,
// changes source availability, edits SmartX locks, or modifies system permissions.
// The trusted platform must supply a qualified executable/runtime and audio grant.
const fs=require('fs'),path=require('path'),cp=require('child_process');
const catalog=require('./pcm-audio-catalog');
const AM='org.genivi.am.commandinterface.CommandControl',DEVICE='plug:smartx:CarLifeMedia_CF_48_STEREO';
function alsaError(message){
 const s=String(message||'');
 if(/permission denied|access denied|operation not permitted/i.test(s))return 'PCM_ALSA_DENIED';
 if(/device or resource busy|resource temporarily unavailable/i.test(s))return 'PCM_ALSA_BUSY';
 if(/no such file|no such device|unknown pcm/i.test(s))return 'PCM_ALSA_DEVICE_UNAVAILABLE';
 if(/invalid argument|sample format.*not available|channels count.*not available|rate.*not available/i.test(s))return 'PCM_ALSA_FORMAT_REJECTED';
 if(/broken pipe|underrun/i.test(s))return 'PCM_ALSA_PIPE';
 return s.trim()?'PCM_ALSA_OTHER':'';
}
function alsaSink(binary,device,log){
 if(typeof binary!=='string'||!path.isAbsolute(binary)||device!==DEVICE)throw Error('PCM runtime unavailable');
 fs.accessSync(binary,fs.constants.X_OK);
 const child=cp.spawn(binary,['-q','-D',device,'-t','raw','-f','S16_LE','-c','2','-r','48000'],{stdio:['pipe','ignore','pipe']});
 let stopped=false,ended=false,reason='pcm-exited',queued=0,kill,finish;
 const done=new Promise(r=>{finish=r;});
 let detail='';
 child.stderr.on('data',chunk=>{
  if(detail.length<2048)detail+=chunk.toString('utf8',0,Math.min(chunk.length,2048-detail.length));
 });
 function finishChild(code){
  if(ended)return;ended=true;clearTimeout(kill);
  if(!stopped||reason==='pcm-pipe-failed'){
   const label=alsaError(detail)||(reason==='pcm-start-failed'?'PCM_ALSA_START_FAILED':code!==0?'PCM_ALSA_EXIT_ERROR':'');
   if(label&&typeof log==='function')try{log(label,'WARN');}catch(e){}
  }
  detail='';finish({reason:reason});
 }
 child.once('close',finishChild);child.once('error',()=>{reason='pcm-start-failed';finishChild();});
 child.stdin.on('error',()=>stop('pcm-pipe-failed'));
 function stop(r){
  if(stopped||ended)return;stopped=true;reason=r||'stopped';
  try{child.stdin.destroy();child.kill('SIGTERM');}catch(e){}
  kill=setTimeout(()=>{if(!ended)try{child.kill('SIGKILL');}catch(e){}},500);
 }
 function write(bytes){
  if(stopped||ended||!Buffer.isBuffer(bytes)||bytes.length%4||queued+bytes.length>192000)return false;
  queued+=bytes.length;
  try{child.stdin.write(bytes,e=>{queued-=bytes.length;if(e)stop('pcm-pipe-failed');});return true;}catch(e){queued-=bytes.length;stop('pcm-pipe-failed');return false;}
 }
 return {done:done,write:write,stop:stop};
}
function create(o){
 if(!o||o.verified!==true||!o.sig||typeof o.sig.proxy!=='function'||typeof o.sig.call!=='function'||typeof o.allowed!=='function')return null;
 const sink=o.openSink||(()=>alsaSink(o.binary,DEVICE,o.log));
 function isAllowed(){try{return o.allowed()===true;}catch(e){return false;}}
 const rows=catalog.rows;
 function id(n){return Number.isInteger(n)&&n>=0&&n<=65535;}
 let busy=false;
 async function open(spec){
  if(busy||!isAllowed()||!spec||spec.sampleRate!==48000||spec.channels!==2||spec.format!=='s16le'||typeof spec.allowed!=='function'||spec.allowed()!==true)throw Error('PCM audio authorization unavailable');
  busy=true;
  let am=null,conn=null,source=null,dest=null,device=null,stopped=false,lost=false,stamp=0,watch=null,checking=false,why='stopped',cleanup=null,finish;
  const done=new Promise(r=>{finish=r;});
  const allowed=()=>{try{return !stopped&&isAllowed()&&spec.allowed()===true;}catch(e){return false;}};
  const check=()=>{if(!allowed())throw Error('PCM audio authorization lost');};
  const call=(method,args)=>o.sig.call(am,method,args||{},2500);
  async function current(){return catalog.connections(am,call);}
  function same(x){return x&&x.mainConnectionID===conn&&x.sourceID===source&&x.sinkID===dest;}
  function connected(x){return same(x)&&(x.connectionState==='CS_CONNECTED'||x.connectionState===2);}
  function owns(){return allowed()&&!lost&&conn!==null&&stamp>0&&Date.now()-stamp<=1250;}
  function stop(reason){
   if(stopped)return cleanup||done;stopped=true;why=reason||'stopped';stamp=0;clearInterval(watch);
   cleanup=(async()=>{
    try{
     if(device){try{device.stop(why);}catch(e){}await Promise.resolve(device.done).catch(()=>{});}
     // Re-read identity before disconnect. Never disconnect a disappeared
     // or reused connection ID, or anything after loss of ownership.
     if(am&&conn!==null&&!lost){
      try{const c=await current();if(c.some(same))await call('disconnect',{mainConnectionID:conn});}catch(e){why='pcm-release-unverified';}
     }
    }finally{
     if(am&&typeof am.shutdown==='function')try{await am.shutdown();}catch(e){}
     conn=null;busy=false;finish({reason:why});
    }
   })();return cleanup;
  }
  async function poll(){
   if(stopped||checking)return;
   if(!allowed()){stop('pcm-authorization-lost');return;}
   checking=true;
   try{const list=await current();if(stopped)return;
    if(!list.some(connected)){lost=true;stamp=0;stop('pcm-audio-focus-lost');return;}
    stamp=Date.now();
   }catch(e){if(!stopped){lost=true;stamp=0;stop('pcm-audio-state-unavailable');}}
   finally{checking=false;}
  }
  try{
   check();am=await o.sig.proxy(AM,'1');check();
   if(typeof o.sig.onAvailable==='function')await new Promise((resolve,reject)=>{
    let done=false;const timer=setTimeout(()=>end(Error('PCM audio service unavailable')),5000);
    function end(e){if(done)return;done=true;clearTimeout(timer);e?reject(e):resolve();}
    try{Promise.resolve(o.sig.onAvailable(am,on=>{if(on===true)end();})).catch(end);}catch(e){end(e);}
   });
   check();
   const sources=rows(await call('getListMainSources'));check();const sinks=rows(await call('getListMainSinks'));check();
   const s=sources.find(catalog.source),d=sinks.find(catalog.sink);
   if(!s||!d||!id(s.sourceID)||!id(d.sinkID))throw Error('PCM audio route not advertised');
   source=s.sourceID;dest=d.sinkID;
   const existing=await current();check();
   if(existing.some(x=>x&&x.sourceID===source))throw Error('PCM audio route already occupied');
   const answer=await call('connect',{sourceID:source,sinkID:dest});
   if(!answer||(answer.amError!==0&&answer.amError!=='E_OK')||!id(answer.mainConnectionID))throw Error('PCM audio route refused');
   conn=answer.mainConnectionID;check();
   const until=Date.now()+4000;
   for(;;){
    check();const list=await current();check();
    if(list.some(x=>x&&x.mainConnectionID===conn&&!same(x))){lost=true;throw Error('PCM connection identity changed');}
    if(list.some(connected)){stamp=Date.now();break;}
    if(Date.now()>until)throw Error('PCM audio connection not active');
    await new Promise(r=>setTimeout(r,150));
   }
   device=sink(DEVICE);check();
   if(!device||typeof device.write!=='function'||typeof device.stop!=='function'||!device.done||typeof device.done.then!=='function')throw Error('PCM output invalid');
   device.done.then(()=>{if(!stopped)stop('pcm-output-ended');},()=>{if(!stopped)stop('pcm-output-failed');});
   watch=setInterval(()=>poll(),200);
   return {done:done,stop:stop,ownsAudioFocus:owns,write(bytes){
    if(!owns()||!Buffer.isBuffer(bytes)||bytes.length%4||bytes.length>192000)return false;
    try{return device.write(bytes)===true;}catch(e){return false;}
   }};
  }catch(e){await stop(String(e&&e.message||'PCM audio route failed'));throw e;}
 }
 return {verified:true,open:open};
}
module.exports={create:create,DEVICE:DEVICE};
