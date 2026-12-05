'use strict';
// On-demand read-only MGU report. No connection or layer allocation,
// no vehicle motion signals, and no inferred presentation permission.
const fs=require('fs'),catalog=require('./pcm-audio-catalog');
const CHROME='/var/opt/mgu-browser-engine/versions/0.1.0/engine/chromium';
const SANDBOX='/var/opt/mgu-browser-engine/versions/0.1.0/engine/chrome-sandbox';
const CLUSTER='/var/opt/cluster-render/current/cluster_render_client.js';
const AM='org.genivi.am.commandinterface.CommandControl';
function inspect(o){
 const io=o.fs||fs,ctx=o.ctx||{};
 function test(file,mode){try{io.accessSync(file,mode);return true;}catch(e){return false;}}
 const chrome=test(CHROME,fs.constants.X_OK);
 let sandbox=false;
 try{const s=io.statSync(SANDBOX);sandbox=s.isFile()&&s.uid===0&&(s.mode&0o4777)===0o4755;}catch(e){}
 let renderer='-';
 try{const g=ctx.display&&ctx.display.gpu;renderer=g&&g.ready===true&&g.native===true?(g.info&&g.info.video===true?'V':'R'):'-';}catch(e){}
 const c=test(CLUSTER,fs.constants.R_OK);
 const display=o.displayPort||o.oemSurface;
 const v=!!(display&&display.verified===true&&typeof display.canPresentVideo==='function');
 const h=!!(o.clusterPorts&&(o.clusterPorts.verified===true&&typeof o.clusterPorts.grant==='function'||o.clusterPorts.serviceProtocol===1&&typeof o.clusterPorts.request==='function'));
 let deps=false;
 try{deps=(o.dependenciesReady||require('./resolver').ready)()===true;}catch(e){}
 return {renderer:renderer,chromium:chrome,sandbox:sandbox,cluster:c,player:deps,videoPort:v,clusterPort:h};
}
async function readAudio(ctx){
 const sig=ctx&&ctx.signals;
 if(!sig||typeof sig.proxy!=='function'||typeof sig.call!=='function')return '?';
 let am;
 const limit=(work)=>new Promise((resolve,reject)=>{
  const t=setTimeout(()=>reject(Error('timeout')),2500);
  Promise.resolve(work).then(v=>{clearTimeout(t);resolve(v);},e=>{clearTimeout(t);reject(e);});
 });
 const rows=catalog.rows;
 try{
  am=await limit(sig.proxy(AM,'1'));
  // Some ID7 providers are not available immediately after proxy initialization.
  if(typeof sig.onAvailable==='function')await new Promise((resolve,reject)=>{
   let finished=false;const timer=setTimeout(()=>end(Error('AudioManager unavailable')),5000);
   function end(e){if(finished)return;finished=true;clearTimeout(timer);e?reject(e):resolve();}
   try{Promise.resolve(sig.onAvailable(am,on=>{if(on===true)end();})).catch(end);}catch(e){end(e);}
  });
  const sources=rows(await limit(sig.call(am,'getListMainSources',{},2000)));
  const sinks=rows(await limit(sig.call(am,'getListMainSinks',{},2000)));
  if(!sources.some(catalog.source)||!sinks.some(catalog.sink))return '-';
  const car=sources.find(catalog.source);
  const connections=await limit(catalog.connections(am,method=>sig.call(am,method,{},2000)));
  return connections.some(x=>x&&x.sourceID===car.sourceID)?'B':'+';
 }catch(e){return '?';}
 finally{if(am&&typeof am.shutdown==='function')try{await limit(am.shutdown());}catch(e){}}
}
async function report(o){
 const s=inspect(o),audio=await readAudio(o.ctx),bit=v=>v?'+':'-';
 return 'R:'+s.renderer+' P:'+bit(s.player)+' C:'+bit(s.chromium)+' S:'+bit(s.sandbox)+' K:'+bit(s.cluster)+' A:'+audio+' V:'+bit(s.videoPort)+' H:'+bit(s.clusterPort);
}
module.exports={inspect:inspect,report:report,CHROME:CHROME,SANDBOX:SANDBOX,CLUSTER:CLUSTER};
