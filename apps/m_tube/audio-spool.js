'use strict';
// A direct authorized media download, incrementally staged on disk rather than
// retained in RAM. BMW's playFile still requires a complete validated file.
const fs=require('fs'),https=require('https'),URL=require('url').URL,uplink=require('./uplink');
const MAX_BYTES=64*1024*1024;
function start(o){
 const u=new URL(o.url),transport=require('./media-redirect').wrap(o.transport||https,o.allowed,o.log);
 if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||typeof o.allowed!=='function'||o.allowed()!==true||
    (!o.transport&&(!/^(?:[a-z0-9-]+\.)+googlevideo\.com$/i.test(u.hostname)||u.pathname!=='/videoplayback')))
  throw Error('Invalid audio source');
 const trace=(code,level)=>{if(o.log)try{o.log(code,level||'INFO');}catch(e){}};
 const expected=o.bytes,started=Date.now();let lastReport=0,firstAt=0,writeMs=0,writeStarted=0,writing=false,ended=false,closing=false,pendingError=null;
 function progress(){const size=declared===null?(expected===undefined?null:expected):declared;return {stage:'transfer',received:total,total:size,percent:size?Math.min(100,Math.floor(total*100/size)):null,bytesPerSecond:Math.round(total*1000/Math.max(1,Date.now()-started)),etaSeconds:size&&total>0?Math.ceil(Math.max(0,size-total)*Math.max(1,Date.now()-started)/total/1000):null,writeMs:writeMs,elapsedMs:Date.now()-started};}
 function measure(){if(!total||!firstAt)return;const elapsed=Math.max(1,Date.now()-firstAt);trace('AUDIO_RATE_KBPS_'+Math.min(999999,Math.round(total*1000/elapsed/1024)));trace('AUDIO_WRITE_WAIT_PCT_'+Math.min(100,Math.round(writeMs*100/elapsed)));}
 function report(force){const now=Date.now();if(!force&&now-lastReport<1000)return;lastReport=now;if(total>0&&firstAt&&now-firstAt>=15000&&total<Math.max(1,declared||expected||0)){const p=progress();if(p.etaSeconds!==null&&p.etaSeconds>180&&!report.slow){report.slow=true;trace('AUDIO_SLOW_TRANSFER','INFO');measure();}}if(o.onProgress)try{o.onProgress(progress());}catch(e){}}
 function fault(code){return Error(code);}
 if(expected!==undefined&&(!Number.isSafeInteger(expected)||expected<1||expected>MAX_BYTES))throw Error('audio-storage-limit');
 let fd=fs.openSync(o.file,'wx',0o600),req=null,res=null,closed=false,total=0,declared=null,watch=null,idle=null,deadline=null,resolve,reject;
 const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
 function allowed(){try{return o.allowed()===true;}catch(e){return false;}}
 function finish(e){
  if(closed||closing&&!writing&&e===undefined)return;if(writing){if(closing)return;closing=true;pendingError=e||null;clearInterval(watch);clearTimeout(idle);clearTimeout(deadline);if(res)try{res.destroy();}catch(x){}if(req)try{req.destroy();}catch(x){}return;}closed=true;clearInterval(watch);clearTimeout(idle);clearTimeout(deadline);
  if(res)try{res.destroy();}catch(x){}if(req)try{req.destroy();}catch(x){}
  try{fs.closeSync(fd);}catch(x){if(!e)e=x;}fd=null;
  if(e){const code=String(e.message||'');trace(/^audio-[a-z-]+$/.test(code)?code:e.code&&/^HTTP_[345]\d\d$/.test(e.code)?e.code:'audio-transfer-io','ERROR');try{fs.unlinkSync(o.file);}catch(x){}reject(e);}else{report(true);resolve({bytes:total});}
 }
 function activity(){clearTimeout(idle);idle=setTimeout(()=>finish(Error('audio-network-timeout')),30000);}
 watch=setInterval(()=>{if(!allowed())finish(Error('audio-cancelled'));},100);
 deadline=setTimeout(()=>finish(Error('audio-transfer-deadline')),300000);activity();
 try{
  const headers={Accept:'audio/mp4, audio/x-m4a','Accept-Encoding':'identity'};
  const agent=uplink.userAgent(o.userAgent);if(agent)headers['User-Agent']=agent;
  req=transport.get(uplink.addTrustedCA({hostname:u.hostname,port:443,path:u.pathname+u.search,headers,agent:false,rejectUnauthorized:true,lookup:uplink.lookup,method:'GET'}),r=>{
   res=r;if(closed){r.destroy();return;}if(!allowed()){finish(Error('audio-cancelled'));return;}
   trace('HTTP_'+r.statusCode);
   if(r.statusCode!==200){finish(Object.assign(Error('Audio HTTP refusal'),{code:'HTTP_'+r.statusCode}));return;}
   const mime=String(r.headers['content-type']||'').split(';')[0].trim().toLowerCase();
   if(['audio/mp4','audio/x-m4a'].indexOf(mime)<0||r.headers['content-encoding']&&r.headers['content-encoding']!=='identity'){finish(fault('audio-response-format'));return;}
   if(r.headers['content-length']!==undefined){
    const value=String(r.headers['content-length']);declared=Number(value);
    if(!/^\d+$/.test(value)||!Number.isSafeInteger(declared)||declared<1||declared>MAX_BYTES||expected!==undefined&&expected!==declared){finish(fault('audio-length-mismatch'));return;}
   }
   activity();report(true);
   function complete(){if(closed||closing||writing||!ended)return;if(!allowed()||!total||declared!==null&&total!==declared||expected!==undefined&&total!==expected)finish(fault('audio-incomplete-transfer'));else{trace('AUDIO_TRANSFER_DONE');measure();finish();}}
   r.on('data',chunk=>{
    if(closed||closing)return;
    if(!allowed()){finish(fault('audio-cancelled'));return;}if(!Buffer.isBuffer(chunk)||total+chunk.length>MAX_BYTES||declared!==null&&total+chunk.length>declared||expected!==undefined&&total+chunk.length>expected){finish(fault('audio-length-mismatch'));return;}
    if(!chunk.length)return;
    if(writing){finish(fault('audio-backpressure-failed'));return;}
    if(total===0){firstAt=Date.now();trace('AUDIO_FIRST_BYTES');}
    if(typeof r.pause==='function')r.pause();
    writing=true;writeStarted=Date.now();let offset=0;
    function written(err,n){
     if(!err&&(!Number.isInteger(n)||n<=0))err=Error('Short audio write');
     if(!err)offset+=n;
     if(!err&&offset<chunk.length&&!closing){try{fs.write(fd,chunk,offset,chunk.length-offset,null,written);return;}catch(e){err=e;}}
     writing=false;writeMs+=Date.now()-writeStarted;
     if(closing){finish(pendingError||fault('audio-cancelled'));return;}
     if(err){finish(fault('audio-write-failed'));return;}
     total+=offset;activity();report(false);
     if(ended)complete();else if(typeof r.resume==='function')r.resume();
    }
    try{fs.write(fd,chunk,0,chunk.length,null,written);}catch(e){writing=false;finish(fault('audio-write-failed'));}
   });
   r.on('error',finish);r.on('aborted',()=>finish(fault('audio-incomplete-transfer')));
   r.on('end',()=>{ended=true;complete();});
  });
  req.on('error',finish);if(closed)req.destroy();
 }catch(e){finish(e);}
 return {promise:promise,progress:progress,cancel:()=>finish(Error('audio-cancelled'))};
}
module.exports={start:start,MAX_BYTES:MAX_BYTES};
