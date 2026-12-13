'use strict';
// A single authorized HTTPS transfer with bounded asynchronous disk staging.
// BMW's playFile still requires a complete validated file. This buffer decouples
// network reception from disk writes; it is not a progressive playback port.
const fs=require('fs'),https=require('https'),URL=require('url').URL,uplink=require('./uplink');
const MAX_BYTES=64*1024*1024,HIGH=2*1024*1024,LOW=512*1024,HARD=4*1024*1024,BATCH=256*1024;
function start(o){
 const u=new URL(o.url),registered=require('./tubehaus-server-media').admitted(u.href),transport=require('./media-redirect').wrap(o.transport||(!registered&&o.client==='python'?require('./audio-python-transport').create({allowed:o.allowed}):https),o.allowed,o.log);
 if(u.protocol!=='https:'||(!registered&&u.port)||u.username||u.password||u.hash||typeof o.allowed!=='function'||o.allowed()!==true||
    (!registered&&!o.transport&&(!/^(?:[a-z0-9-]+\.)+googlevideo\.com$/i.test(u.hostname)||u.pathname!=='/videoplayback')))
  throw Error('Invalid audio source');
 const trace=(code,level)=>{if(o.log)try{o.log(code,level||'INFO');}catch(e){}};
 trace(o.client==='python'&&!o.transport&&!registered?'AUDIO_CLIENT_PYTHON':'AUDIO_CLIENT_NODE');
 const expected=o.bytes,started=Date.now();
 if(expected!==undefined&&(!Number.isSafeInteger(expected)||expected<1||expected>MAX_BYTES))throw Error('audio-storage-limit');
 let fd=fs.openSync(o.file,'wx',0o600),req=null,res=null,closed=false,terminating=false,error=null,total=0,accepted=0,declared=null,watch=null,idle=null,deadline=null,resolve,reject;
 let firstAt=0,lastReport=0,writeMs=0,writes=0,peak=0,pauseAt=0,pauseMs=0,writing=false,scheduled=false,ended=false;
 const queue=[];
 const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
 function allowed(){try{return o.allowed()===true;}catch(e){return false;}}
 function fault(code){return Error(code);}
 function progress(){
  const size=declared===null?(expected===undefined?null:expected):declared,now=Date.now(),elapsed=Math.max(1,now-(firstAt||started));
  const rate=Math.round(accepted*1000/elapsed);
  return {stage:'transfer',received:total,total:size,percent:size?Math.min(100,Math.floor(total*100/size)):null,bytesPerSecond:rate,etaSeconds:size&&rate>0?Math.ceil(Math.max(0,size-total)/rate):null,
   writeMs,elapsedMs:now-started,networkReceived:accepted,queuedBytes:accepted-total,peakBuffered:peak,backpressureMs:pauseMs+(pauseAt?now-pauseAt:0),writeCalls:writes,firstByteMs:firstAt?firstAt-started:null};
 }
 function measure(){
  if(!accepted||!firstAt)return;const p=progress(),elapsed=Math.max(1,Date.now()-firstAt);
  trace('AUDIO_RATE_KBPS_'+Math.min(999999,Math.round(p.bytesPerSecond/1024)));
  trace('AUDIO_WRITE_WAIT_PCT_'+Math.min(100,Math.round(writeMs*100/elapsed)));
  trace('AUDIO_BACKPRESSURE_PCT_'+Math.min(100,Math.round(p.backpressureMs*100/elapsed)));
  trace('AUDIO_BUFFER_PEAK_KB_'+Math.min(4096,Math.ceil(peak/1024)));
  trace('AUDIO_TTFB_MS_'+Math.min(999999,p.firstByteMs));
 }
 function report(force){
  const now=Date.now();if(!force&&now-lastReport<1000)return;lastReport=now;
  if(accepted>0&&firstAt&&now-firstAt>=5000&&!report.sampled){report.sampled=true;measure();}
  if(accepted>0&&firstAt&&now-firstAt>=15000&&total<Math.max(1,declared||expected||0)){const p=progress();if(p.etaSeconds!==null&&p.etaSeconds>180&&!report.slow){report.slow=true;trace('AUDIO_SLOW_TRANSFER','INFO');measure();}}
  if(o.onProgress)try{o.onProgress(progress());}catch(e){}
 }
 function stopTimers(){clearInterval(watch);clearTimeout(idle);clearTimeout(deadline);}
 function closeTransport(){if(res)try{res.destroy();}catch(e){}if(req)try{req.destroy();}catch(e){}}
 function finalize(){
  if(closed||writing)return;closed=true;stopTimers();closeTransport();
  if(pauseAt){pauseMs+=Date.now()-pauseAt;pauseAt=0;}
  try{fs.closeSync(fd);}catch(e){if(!error)error=fault('audio-write-failed');}fd=null;
  if(error){const code=String(error.message||'');trace(/^audio-[a-z-]+$/.test(code)?code:error.code&&/^HTTP_[345]\d\d$/.test(error.code)?error.code:'audio-transfer-io','ERROR');try{fs.unlinkSync(o.file);}catch(e){}reject(error);}
  else{trace('AUDIO_TRANSFER_DONE');measure();report(true);resolve({bytes:total});}
 }
 function finish(e){
  if(closed||terminating)return;
  terminating=true;error=e||null;stopTimers();
  if(e){queue.length=0;closeTransport();}
  finalize();
 }
 function activity(){clearTimeout(idle);idle=setTimeout(()=>finish(fault('audio-network-timeout')),30000);}
 function complete(){
  if(closed||terminating||writing||queue.length||!ended)return;
  if(!allowed()||!total||accepted!==total||declared!==null&&total!==declared||expected!==undefined&&total!==expected)finish(fault('audio-incomplete-transfer'));else finish();
 }
 function schedule(){
  if(closed||terminating||writing||scheduled)return;
  if(!queue.length){complete();return;}
  scheduled=true;setImmediate(()=>{scheduled=false;pump();});
 }
 function pump(){
  if(closed||terminating||writing)return;
  if(!allowed()){finish(fault('audio-cancelled'));return;}
  if(!queue.length){complete();return;}
  const blocks=[queue.shift()];let length=blocks[0].length;
  while(queue.length&&length+queue[0].length<=BATCH){const block=queue.shift();blocks.push(block);length+=block.length;}
  const block=blocks.length===1?blocks[0]:Buffer.concat(blocks,length);
  writing=true;const writeStarted=Date.now();let offset=0;
  function written(err,n){
   if(!err&&(!Number.isInteger(n)||n<=0||n>block.length-offset))err=fault('audio-write-failed');
   if(!err)offset+=n;
   if(!err&&offset<block.length&&!terminating){try{writes++;fs.write(fd,block,offset,block.length-offset,null,written);return;}catch(e){err=e;}}
   writing=false;writeMs+=Date.now()-writeStarted;
   if(terminating){finalize();return;}
   if(err){finish(fault('audio-write-failed'));return;}
   total+=offset;
   if(pauseAt&&accepted-total<=LOW&&!ended){pauseMs+=Date.now()-pauseAt;pauseAt=0;activity();try{res.resume();}catch(e){finish(fault('audio-transfer-io'));return;}}
   report(false);schedule();
  }
  try{writes++;fs.write(fd,block,0,block.length,null,written);}catch(e){writing=false;finish(fault('audio-write-failed'));}
 }
 watch=setInterval(()=>{if(!allowed())finish(fault('audio-cancelled'));},100);
 // A slow but active download may finish during progressive OAP playback.
 // Retain the independent 30-second idle timeout and storage bounds.
 deadline=setTimeout(()=>finish(fault('audio-transfer-deadline')),900000);activity();
 try{
  const headers={Accept:o.muxed===true?'video/mp4':'audio/mp4, audio/x-m4a','Accept-Encoding':'identity'};
  const agent=uplink.userAgent(o.userAgent);if(agent)headers['User-Agent']=agent;
  req=transport.get(uplink.addTrustedCA({hostname:u.hostname,port:u.port||443,path:u.pathname+u.search,headers,agent:false,rejectUnauthorized:true,lookup:uplink.lookup,method:'GET'}),r=>{
   res=r;if(closed||terminating){r.destroy();return;}if(!allowed()){finish(fault('audio-cancelled'));return;}
   trace('HTTP_'+r.statusCode);
   if(r.statusCode!==200){finish(Object.assign(Error('Audio HTTP refusal'),{code:'HTTP_'+r.statusCode}));return;}
   const mime=String(r.headers['content-type']||'').split(';')[0].trim().toLowerCase();
   if((o.muxed===true?['video/mp4']:['audio/mp4','audio/x-m4a']).indexOf(mime)<0||r.headers['content-encoding']&&r.headers['content-encoding']!=='identity'){finish(fault('audio-response-format'));return;}
   if(r.headers['content-length']!==undefined){
    const value=String(r.headers['content-length']);declared=Number(value);
    if(!/^\d+$/.test(value)||!Number.isSafeInteger(declared)||declared<1||declared>MAX_BYTES||expected!==undefined&&expected!==declared){finish(fault('audio-length-mismatch'));return;}
   }
   activity();report(true);
   r.on('data',chunk=>{
    if(closed||terminating)return;
    if(!allowed()){finish(fault('audio-cancelled'));return;}
    if(!Buffer.isBuffer(chunk)||accepted+chunk.length>MAX_BYTES||declared!==null&&accepted+chunk.length>declared||expected!==undefined&&accepted+chunk.length>expected){finish(fault('audio-length-mismatch'));return;}
    if(!chunk.length)return;
    if(accepted-total+chunk.length>HARD){finish(fault('audio-backpressure-failed'));return;}
    if(!accepted){firstAt=Date.now();trace('AUDIO_FIRST_BYTES');}
    accepted+=chunk.length;queue.push(chunk);peak=Math.max(peak,accepted-total);activity();
    if(!pauseAt&&accepted-total>=HIGH){
     if(typeof r.pause!=='function'||typeof r.resume!=='function'){finish(fault('audio-backpressure-failed'));return;}
     pauseAt=Date.now();r.pause();
    }
    schedule();
   });
   r.on('error',finish);r.on('aborted',()=>finish(fault('audio-incomplete-transfer')));
   r.on('end',()=>{ended=true;clearTimeout(idle);schedule();});
  });
  req.on('error',finish);if(closed||terminating)req.destroy();
 }catch(e){finish(e);}
 return {promise:promise,progress:progress,cancel:()=>finish(fault('audio-cancelled'))};
}
module.exports={start:start,MAX_BYTES:MAX_BYTES};
