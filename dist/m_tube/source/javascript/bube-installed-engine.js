'use strict';
// A single app-owned decoder. No privileged daemon, system configuration,
// provider credential transfer, account relay or direct network in the decoder.
const fs=require('fs'),path=require('path'),os=require('os'),crypto=require('crypto'),cp=require('child_process'),net=require('net');
const resolver=require('./resolver'),source=require('./player-source'),relay=require('./media-relay');
const TOOL='/var/opt/m-tube-player/current';
function create(o){
 o=o||{};const binary=o.binary||path.join(TOOL,'m-tube-ytplay'),helper=o.helper||path.join(__dirname,'bube-local-resolver.py');
 const deps=resolver.dependencies(o.dependencies),root=o.tempRoot||os.tmpdir(),shm=o.shmRoot||'/dev/shm';
 function available(){try{if(o.continuous===true){if(!o.audioRoute||o.audioRoute.verified!==true||typeof o.audioRoute.acquire!=='function'||!o.audioHelper)return false;fs.accessSync(o.audioHelper,fs.constants.X_OK);}if(process.getuid&&process.getuid()===0&&!o.bench)return false;fs.accessSync(binary,fs.constants.X_OK);fs.accessSync(helper,fs.constants.R_OK);return resolver.ready(o.dependencies);}catch(e){return false;}}
 const continuous=o.continuous===true;
 const route=o.audioRoute;
 let busy=false;
 async function open(spec){
  if(busy||!available()||!spec||!/^[-_A-Za-z0-9]{11}$/.test(spec.id)||typeof spec.allowed!=='function'||spec.allowed()!==true)throw Error('bube-runtime-unavailable');
  busy=true;
  let dir,file,socket,descriptor,child,request,transfer,audioTransfer,muxedCache,sabrPort,lease,monitor,closed=false,exited=false,cleanup;
  const allowed=()=>{try{return !closed&&spec.allowed()===true;}catch(e){return false;}};
  const check=()=>{if(!allowed())throw Error('bube-authorization-lost');};
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const trace=(stage,code,level)=>{const log=spec.log||o.log;if(log)try{log(stage,code,level);}catch(e){}};
  function close(){
   if(cleanup)return cleanup;closed=true;clearInterval(monitor);
   if(request)try{request.cancel();}catch(e){}
   if(transfer)try{transfer.stop();}catch(e){}
   if(sabrPort)try{sabrPort.session.stop();}catch(e){}
   if(audioTransfer)try{audioTransfer.stop();}catch(e){}
   cleanup=(async()=>{
    if(muxedCache)try{await muxedCache.stop();}catch(e){}
    if(child&&!exited){try{child.kill('SIGTERM');}catch(e){}for(let i=0;i<30&&!exited;i++)await sleep(50);if(!exited){try{child.kill('SIGKILL');}catch(e){}for(let i=0;i<20&&!exited;i++)await sleep(50);}}
    for(const f of [file,socket,descriptor])if(f)try{fs.unlinkSync(f);}catch(e){}
    if(dir)try{fs.rmdirSync(dir);}catch(e){}
    try{if(lease)await lease.release();}finally{busy=false;}
   })();return cleanup;
  }
  function command(line){
   if(!allowed()||exited||typeof line!=='string'||!(/^(status|stop|pause|resume|sound off|sound quiet|quality (360|480|720)|seek \d+(\.\d{1,3})?|play [-_A-Za-z0-9]{11} \d+(\.\d{1,3})?)$/.test(line)))return Promise.reject(Error('bube-command-denied'));
   if(line.startsWith('play ')&&line.split(' ')[1]!==spec.id)return Promise.reject(Error('bube-track-mismatch'));
   return new Promise((resolve,reject)=>{
    let buf='',done=false;const s=net.connect(socket),timer=setTimeout(()=>end(Error('bube-command-timeout')),3000);
    function end(e,v){if(done)return;done=true;clearTimeout(timer);s.destroy();e?reject(e):resolve(v);}
    s.setEncoding('utf8');s.on('error',()=>end(Error('bube-socket-error')));s.on('end',()=>end(Error('bube-socket-ended')));
    s.on('connect',()=>{if(!allowed())end(Error('bube-authorization-lost'));else s.write(line+'\n');});
    s.on('data',d=>{buf+=d;if(buf.length>32768){end(Error('bube-reply-limit'));return;}const i=buf.indexOf('\n');if(i>=0){try{end(null,JSON.parse(buf.slice(0,i)));}catch(e){end(Error('bube-invalid-reply'));}}});
   });
  }
  try{
   monitor=setInterval(()=>{if(!allowed()||(lease&&lease.owns()!==true))close().catch(()=>{});},100);
   if(continuous&&typeof route.preflight==='function'){const issue=route.preflight();if(issue){trace('AUDIO_ROUTE',issue,'INFO');throw Error('bube-audio-route-unavailable');}}
   const q=Number(spec.quality),cap=q===360||q===480?q:720;
   // Select input compatible with the 720p target decoder, rather than downloading a 4K source to downscale it.
   const preferMuxed=!continuous&&spec.preferMuxed===true;
   trace('VIDEO_SOURCE',preferMuxed?'MUXED_MODE_REQUESTED':'MUXED_MODE_STANDARD','INFO');
   let media;
   if(!continuous&&!preferMuxed&&spec.preparedSource&&spec.preparedSource.id===spec.id&&!spec.preparedSource.muxed){media=spec.preparedSource;trace('VIDEO_SOURCE','NEXT_SOURCE_USED','INFO');}
   else{request=(o.resolve||source.start)(spec.id,'av',Object.assign({},o.dependencies,{root:o.root,allowed,quality:cap,log:trace,preferMuxed,bubeApi:continuous||o.bubeApi===true}));media=await request.promise;request=null;}
   check();
   trace('VIDEO_SOURCE','SOURCE_READY','INFO');
   const metric=(stage,key,n)=>{if(Number.isFinite(n)&&n>0)trace(stage,key+Math.min(999999,Math.round(n)),'INFO');};
   metric('VIDEO_SOURCE','SOURCE_DURATION_S_',media.duration);
   metric('VIDEO_SOURCE','SOURCE_BITRATE_KBPS_',media.videoBitrate);
   metric('AUDIO_SOURCE','SOURCE_BITRATE_KBPS_',media.audioBitrate);
   metric('AUDIO_SOURCE','SOURCE_SIZE_KB_',media.bytes/1024);
   if(media.id!==spec.id||!Number.isFinite(media.duration)||media.duration<=0||!Number.isFinite(media.height))throw Error('bube-source-metadata');
   sabrPort=media.sabrLive===true?require('./sabr-direct-live').port(media):null;
   if(sabrPort){if(continuous||preferMuxed||!sabrPort.claim(allowed))throw Error('sabr-player-mode-invalid');}else{resolver.streamURL(media.url);resolver.streamURL(media.audioUrl);}
   // Notify the existing OAP adapter immediately after validated source metadata.
   // Its transfer can overlap video relay setup and decoder startup. The muxed
   // experiment must wait for its local cache and uses the existing late path.
   if(!continuous&&!preferMuxed&&typeof spec.onSourceReady==='function'){spec.onSourceReady(media);check();}
   let url;
   if(preferMuxed){
    const unavailable=muxedTrialReason(media);
    if(unavailable){trace('AUDIO_SOURCE','MUXED_TRIAL_UNAVAILABLE','INFO');trace('AUDIO_SOURCE',unavailable,'ERROR');throw Error('video-'+unavailable.toLowerCase().replace(/_/g,'-'));}
   }
   if(preferMuxed){
    trace('AUDIO_SOURCE','MUXED_TRIAL_SELECTED','INFO');
    metric('VIDEO_SOURCE','MUXED_HEIGHT_',media.height);
    muxedCache=require('./muxed-local-cache').start({root,url:media.url,bytes:media.muxedBytes,userAgent:media.userAgent,allowed,transport:o.transport,onProgress:spec.onProgress,log:(code,level)=>trace('AUDIO_SOURCE',code,level)});
    url=await muxedCache.ready;check();media.muxedLocalUrl=url;
   }else if(sabrPort){transfer=sabrPort.session;url=sabrPort.url;check();}
   else{
    transfer=relay.start({url:media.url,allowed,transport:o.transport,userAgent:media.userAgent,measure:true,log:(code,level)=>trace('VIDEO_SOURCE',code,level)});url=await transfer.ready;check();
   }
   let audioUrl;
   if(continuous){
    const acquired=await route.acquire({allowed,usage:'music',log:code=>trace('AUDIO_ROUTE',code,'INFO')});
    if(!allowed()){if(acquired&&typeof acquired.release==='function')await acquired.release();check();}
    lease=acquired;
    if(!lease||lease.device!=='plug:smartx:CarLifeMedia_CF_48_STEREO'||typeof lease.owns!=='function'||typeof lease.release!=='function'||lease.owns()!==true)throw Error('bube-audio-route-unavailable');
    audioTransfer=relay.start({url:media.audioUrl,allowed:()=>allowed()&&lease.owns()===true,transport:o.transport,userAgent:media.audioUserAgent||media.userAgent,measure:true,log:(code,level)=>trace('AUDIO_SOURCE',code,level)});audioUrl=await audioTransfer.ready;check();
   }
   dir=fs.mkdtempSync(path.join(root,'mtube-'));fs.chmodSync(dir,0o700);
   socket=path.join(dir,'ctl');descriptor=path.join(dir,'source.json');
   file=path.join(shm,'mgu-video-m-tube-'+crypto.randomBytes(12).toString('hex'));
   const height=Math.max(16,Math.min(4320,Math.round(media.height))),width=Math.max(16,Math.min(7680,Math.round(Number(media.width)||height*16/9)));
   fs.writeFileSync(descriptor,JSON.stringify({ok:true,id:spec.id,url,audio_url:audioUrl,width,height,fps:Math.min(30,Math.max(1,Number(media.fps)||30)),duration:media.duration,live:false}),{flag:'wx',mode:0o600});
   if([deps.python,helper,descriptor].some(x=>!/^[A-Za-z0-9_./-]+$/.test(x)))throw Error('bube-runtime-path');
   const args=['--ctl',socket,'--ring',file,'--ffmpeg',deps.ffmpeg,'--resolver',[deps.python,helper,descriptor].join(' ')];
   const env={PATH:'/usr/bin:/bin',HOME:dir,LANG:'C',PYTHONNOUSERSITE:'1'};
   if(!continuous)env.MTUBE_VIDEO_CACHE_FRAMES=['12','24','36','48'].includes(String(spec.videoCacheFrames))?String(spec.videoCacheFrames):'24';
   if(continuous){args.push('--audio-helper',o.audioHelper);env.MTUBE_PCM_DEVICE=lease.device;if(o.bench===true)Object.assign(env,o.benchEnvironment||{});}
   child=cp.spawn(binary,args,{stdio:['ignore','ignore','pipe'],env});
   // Only classified events leave the decoder stderr stream. Do not retain
   // arbitrary stderr or try to identify secrets by their length.
   let tail='';
   child.stderr.on('data',chunk=>{
    const lines=(tail+String(chunk)).split('\n');tail=lines.pop().slice(-256);
    for(const line of lines){
     if(/ffmpeg.*(?:failed|error)|decoder.*(?:failed|error)/i.test(line))trace('DECODER','DECODER_PROCESS_ERROR','ERROR');
    }
   });
   child.once('exit',code=>{exited=true;if(code!==0&&!closed)trace('DECODER','DECODER_PROCESS_EXIT','ERROR');});child.once('error',()=>{exited=true;trace('DECODER','DECODER_PROCESS_ERROR','ERROR');});
   for(let i=0;i<60&&!fs.existsSync(socket);i++){check();if(exited)throw Error('bube-decoder-exited');await sleep(50);}
   check();if(exited||!fs.existsSync(socket))throw Error('bube-socket-timeout');
   trace('DECODER','DECODER_READY','INFO');
   if(!(await command('quality '+cap)).ok)throw Error('bube-quality-failed');
   if(continuous&&!(await command('sound quiet')).ok)throw Error('bube-audio-command-failed');
   return {file,source:media,command,close,ownsAudioFocus:()=>!!(continuous&&allowed()&&lease&&lease.owns()===true),failure:()=>transfer&&transfer.failure()||audioTransfer&&audioTransfer.failure()};
  }catch(e){await close();throw e;}
 }
 return {verified:true,audioMode:continuous?'pcm':'oap-file',available,open};
}
function muxedTrialReason(media){if(!media||!Number.isFinite(media.duration)||media.duration>180)return 'MUXED_DURATION_LIMIT';if(media.muxed!==true||media.muxedTrial!==true)return 'MUXED_FORMAT_UNAVAILABLE';return null;}
module.exports={create:create,muxedTrialReason};
