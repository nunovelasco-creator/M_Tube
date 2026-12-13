'use strict';
// Consume an authorized audio source through the same bounded local relay
// used by the Bube video decoder. Remux, don't transcode. OAP receives only
// separately validated immutable AAC files via the existing head adapter.
const fs=require('fs'),cp=require('child_process'),relayFactory=require('./media-relay');
const MAX=64*1024*1024;
function start(o){
 if(typeof o.ffmpeg!=='string'||typeof o.allowed!=='function'||o.allowed()!==true)throw Error('audio-converter-unavailable');
 const started=Date.now();let relay,proc,watch,closed=false,ending=false,received=0,last=0,activity=started,first=null,reason=null,resolve,reject;
 const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
 const allowed=()=>{try{return !closed&&!ending&&o.allowed()===true;}catch(e){return false;}};
 const trace=(c,l)=>{if(o.log)try{o.log(c,l||'INFO');}catch(e){}};
 function size(){try{return fs.statSync(o.file).size;}catch(e){return 0;}}
 function progress(){const n=size();return {stage:'transfer',received:n,total:null,percent:null,bytesPerSecond:Math.round(n*1000/Math.max(1,Date.now()-started)),etaSeconds:null,firstByteMs:first,elapsedMs:Date.now()-started};}
 function finish(error){
  if(closed)return;closed=true;clearInterval(watch);if(relay)relay.stop();
  if(error){try{fs.unlinkSync(o.file);}catch(e){}trace(error.message,'ERROR');reject(error);}
  else{trace('AUDIO_FFMPEG_TRANSFER_DONE');trace('AUDIO_FFMPEG_RATE_KBPS_'+Math.min(999999,Math.round(size()*1000/Math.max(1,Date.now()-started)/1024)));resolve({bytes:size()});}
 }
 function stop(code){if(closed||ending)return;ending=true;reason=code;if(relay)relay.stop();if(proc){try{proc.kill('SIGKILL');}catch(e){}}else finish(Error(code));}
 trace('AUDIO_CLIENT_FFMPEG');
 (async()=>{try{
  relay=relayFactory.start({url:o.url,allowed,transport:o.transport,userAgent:o.userAgent,measure:true,log:o.log});
  const address=await relay.ready;if(!allowed())return stop('audio-cancelled');
  // Local relay only; never hand the decoder provider credentials or a direct URL.
  // Single clear AAC track, one-second completed fragments, no external data refs.
  proc=cp.spawn(o.ffmpeg,['-nostdin','-hide_banner','-loglevel','error','-xerror','-protocol_whitelist','http,tcp','-enable_drefs','0','-use_absolute_path','0','-f','mov','-i',address,'-map','0:a:0','-vn','-sn','-dn','-c:a','copy','-map_metadata','-1','-movflags','empty_moov+default_base_moof','-frag_duration','1000000','-flush_packets','1','-fs',String(MAX),'-f','mp4','-n',o.file],{stdio:['ignore','ignore','ignore']});
  proc.once('error',()=>finish(Error(reason||'audio-ffmpeg-launch')));
  proc.once('close',code=>{
   const failure=relay&&relay.failure();
   if(reason||failure||code!==0||size()<64||size()>=MAX)finish(Error(reason||(failure?'audio-'+failure:'audio-ffmpeg-transfer')));
   else finish(null);
  });
  watch=setInterval(()=>{
   if(!allowed()){stop('audio-cancelled');return;}
   const now=Date.now(),n=size();if(n>received){received=n;activity=now;if(first===null){first=now-started;trace('AUDIO_FFMPEG_FIRST_BYTES_MS_'+Math.min(999999,first));}}
   if(n>=MAX||now-started>900000){stop('audio-storage-limit');return;}
   if(now-activity>30000){stop('audio-network-timeout');return;}
   if(now-last>=250){last=now;if(o.onProgress)try{o.onProgress(progress());}catch(e){}}
  },100);
 }catch(e){finish(Error(reason||'audio-ffmpeg-transfer'));}})();
 return {promise,progress,cancel:()=>stop('audio-cancelled')};
}
module.exports={start};
