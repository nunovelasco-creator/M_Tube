'use strict';
// Standalone app-owned resolver and decoder, not a Bube client.
// Runs only with the app's normal uid and the Store's internet lease.
const fs=require('fs'),path=require('path'),child=require('child_process'),URL=require('url').URL;
const proxy=require('./stream-proxy'),network=require('./uplink');
const TOOL='/var/opt/m-tube-player/current',PY='/var/opt/mgu-python/current/bin/python3',CA='/var/opt/mgu-python/current/ssl/cacert.pem';
const ID=/^[A-Za-z0-9_-]{11}$/;
function dependencies(o){
 o=o||{};
 return {python:o.python||PY,ydl:o.ydl||path.join(TOOL,'yt-dlp'),ffmpeg:o.ffmpeg||path.join(TOOL,'m-tube-ffmpeg'),qjs:o.qjs||path.join(TOOL,'m-tube-qjs'),ca:o.ca||CA};
}
function ready(o){
 const d=dependencies(o);
 try{for(const k of ['python','ffmpeg','qjs'])fs.accessSync(d[k],fs.constants.X_OK);for(const k of ['ydl','ca'])fs.accessSync(d[k],fs.constants.R_OK);return true;}catch(e){return false;}
}
function streamURL(value){
 if(typeof value!=='string'||value.length>16384)throw Error('Missing stream URL');
 if(require('./tubehaus-server-media').admitted(value))return new URL(value).href;
 const u=new URL(value);if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||!/(^|\.)googlevideo\.com$/i.test(u.hostname)||u.pathname!=='/videoplayback')throw Error('Invalid public stream');
 return u.href;
}
// Preserve provider-declared availability for the selected streams.
function availability(info,formats){
 const times=[info].concat(formats).map(f=>f&&f.available_at).filter(t=>typeof t==='number'&&Number.isFinite(t)&&t>0);
 return times.length?Math.max.apply(null,times):0;
}
function choose(v,id){
 if(!v||v.id!==id||v.is_live||v.live_status==='is_live'||v.availability&&v.availability!=='public'&&v.availability!=='unlisted'||v.age_limit>18||v.has_drm)throw Error('Restricted or unsupported video');
 const list=Array.isArray(v.formats)?v.formats:[v];
 const usable=list.filter(f=>f&&!f.has_drm&&f.protocol==='https'&&f.ext==='mp4'&&/^(?:avc1|h264)/.test(f.vcodec||'')&&/^(?:mp4a|aac)/.test(f.acodec||'')&&Number.isFinite(f.height)&&f.height<=720&&f.height>=90&&Number(f.fps||30)<=30);
 usable.sort((a,b)=>b.height-a.height);
 for(const f of usable){try{return {id:id,url:streamURL(f.url),height:f.height,duration:Number(v.duration)||0,availableAt:availability(v,[f])};}catch(e){}}
 throw Error('No compatible unprotected H264/AAC stream');
}
function agent(v,f){
 const h=f.http_headers||v.http_headers||{};
 return network.userAgent(h['User-Agent']||h['user-agent']);
}
function chooseAudio(v,id){
 if(!v||v.id!==id||v.is_live||v.live_status==='is_live'||v.availability&&v.availability!=='public'&&v.availability!=='unlisted'||v.age_limit>18||v.has_drm)throw Error('Restricted or unsupported audio');
 const list=Array.isArray(v.formats)?v.formats:[v],limit=require('./audio-spool').MAX_BYTES;
 const usable=list.filter(f=>f&&!f.has_drm&&f.protocol==='https'&&f.ext==='m4a'&&f.vcodec==='none'&&/^(?:mp4a|aac)/.test(f.acodec||'')&&(!Number.isFinite(f.filesize)||(f.filesize>0&&f.filesize<=limit))&&(!Number.isFinite(f.filesize_approx)||f.filesize_approx<=limit));
 usable.sort((a,b)=>(Number(b.abr)||0)-(Number(a.abr)||0));
 for(const f of usable){try{const u=streamURL(f.url),size=Number.isSafeInteger(f.filesize)&&f.filesize>0?f.filesize:undefined;return {id:id,audio:u,audioUrl:u,audioFormat:'m4a',bytes:size,duration:Number(v.duration)||0,audioBitrate:Number(f.abr)||undefined,userAgent:agent(v,f),availableAt:availability(v,[f])};}catch(e){}}
 const muxed=list.filter(f=>f&&!f.has_drm&&f.protocol==='https'&&f.ext==='mp4'&&codec(f)&&/^(?:mp4a|aac)/.test(f.acodec||''));
 muxed.sort((a,b)=>(Number(a.filesize||a.filesize_approx)||Infinity)-(Number(b.filesize||b.filesize_approx)||Infinity)||(Number(a.height)||0)-(Number(b.height)||0));
 for(const f of muxed){try{const u=streamURL(f.url);return {id:id,audio:u,audioUrl:u,audioFormat:'mp4',muxed:true,duration:Number(v.duration)||0,userAgent:agent(v,f),availableAt:availability(v,[f])};}catch(e){}}
 throw Error('No compatible unprotected AAC audio stream');
}
function qualityLimit(q){const n=Number(q);return [360,480,720,1080,1440,2160].indexOf(n)>=0?n:2160;}
function codec(f){const c=String(f.vcodec||'');return /^(av01|av1)/i.test(c)?'av1':/^(vp09|vp9)/i.test(c)?'vp9':/^(avc1|h264)/i.test(c)?'h264':null;}
function chooseAV(v,id,quality){
 if(!v||v.id!==id||v.is_live||v.live_status==='is_live'||v.availability&&v.availability!=='public'&&v.availability!=='unlisted'||v.age_limit>18||v.has_drm)throw Error('Restricted or unsupported video');
 const list=(Array.isArray(v.requested_formats)?v.requested_formats:[]).concat(Array.isArray(v.formats)?v.formats:[v]);
 const limit=qualityLimit(quality);
 const videos=list.filter(f=>f&&!f.has_drm&&f.protocol==='https'&&['mp4','webm'].indexOf(f.ext)>=0&&codec(f)&&f.acodec==='none'&&Number.isFinite(f.height)&&f.height<=limit&&f.height>=90).sort((a,b)=>b.height-a.height||(codec(a)==='vp9'?-1:codec(a)==='h264'?0:1)-(codec(b)==='vp9'?-1:codec(b)==='h264'?0:1)||(Number(b.fps)||0)-(Number(a.fps)||0));
 const audios=list.filter(f=>f&&!f.has_drm&&f.protocol==='https'&&f.ext==='m4a'&&f.vcodec==='none'&&/^(?:mp4a|aac)/.test(f.acodec||'')).sort((a,b)=>(Number(b.abr)||0)-(Number(a.abr)||0));
 // Rank both valid transport shapes by picture quality; an independent pair
 // must not win merely because it was offered separately at a lower resolution.
 const combined=list.filter(f=>f&&!f.has_drm&&f.protocol==='https'&&f.ext==='mp4'&&codec(f)==='h264'&&
  /^(?:mp4a|aac)/.test(f.acodec||'')&&Number.isFinite(f.height)&&f.height<=limit&&f.height>=90);
 const candidates=videos.map(f=>({f:f,separate:true})).concat(combined.map(f=>({f:f,separate:false})));
 const priority=f=>codec(f)==='vp9'?0:codec(f)==='h264'?1:2;
 candidates.sort((a,b)=>b.f.height-a.f.height||(Number(b.f.fps)||30)-(Number(a.f.fps)||30)||
  Number(b.separate)-Number(a.separate)||priority(a.f)-priority(b.f)||(Number(b.f.tbr)||0)-(Number(a.f.tbr)||0));
 for(const candidate of candidates){
  const video=candidate.f;
  if(candidate.separate){
   for(const audio of audios){try{return {id:id,url:streamURL(video.url),audioUrl:streamURL(audio.url),userAgent:agent(v,video),audioUserAgent:agent(v,audio),width:Number(video.width)||0,height:video.height,fps:Number(video.fps)||30,codec:codec(video),container:video.ext,duration:Number(v.duration)||0,availableAt:availability(v,[video,audio])};}catch(e){}}
  }else{
   try{const url=streamURL(video.url),ua=agent(v,video);
    return {id:id,url:url,audioUrl:url,muxed:true,userAgent:ua,audioUserAgent:ua,width:Number(video.width)||0,height:video.height,fps:Number(video.fps)||30,codec:'h264',container:'mp4',duration:Number(v.duration)||0,availableAt:availability(v,[video])};
   }catch(e){}
  }
 }
 throw Error('No compatible unprotected picture and AAC stream for '+limit+'p');
}
// Normalize the Python helper's already-selected formats with the existing
// defensive contract. Audio-only does not require a picture. Preserve the
// media's actual format, size, availability, and sanitized user-agent.
function shape(payload,id,kind,quality,options){
 const extra=options&&Array.isArray(options.videoCodecs)?options.videoCodecs:['h264'];
 if(!payload||payload.id!==id||!Number.isFinite(payload.duration)||payload.duration<=0)throw Error('Resolver: metadata incompleta');
 if(payload.has_drm||payload.is_live||payload.live_status==='is_live'||payload.age_limit>18||payload.availability&&!['public','unlisted'].includes(payload.availability))throw Error('Restricted or unsupported media');
 const list=payload.formats;
 if(!Array.isArray(list)||list.length<1||list.length>2||list.some(f=>!f||f.has_drm||f.protocol!=='https'))throw Error('No compatible unprotected stream');
 const cap=Math.min(720,qualityLimit(quality)),limit=require('./audio-spool').MAX_BYTES;
 const aac=f=>/^(?:mp4a|aac)/.test(f.acodec||'');
 const picture=f=>((f.ext==='mp4'&&extra.includes(codec(f)))||(f.ext==='webm'&&['vp9','av1'].includes(codec(f))&&extra.includes(codec(f))))&&Number.isFinite(f.height)&&f.height>=90&&f.height<=cap&&Number.isFinite(Number(f.fps||30))&&Number(f.fps||30)>0&&Number(f.fps||30)<=60;
 const audio=f=>f.ext==='m4a'&&f.vcodec==='none'&&aac(f)&&['filesize','filesize_approx'].every(k=>f[k]==null||Number.isFinite(f[k])&&f[k]>0&&f[k]<=limit);
 const mux=f=>f.ext==='mp4'&&codec(f)==='h264'&&picture(f)&&aac(f);
 const bitrate=(f,audioOnly)=>{const explicit=Number(audioOnly?f.abr:f.tbr);if(Number.isFinite(explicit)&&explicit>0)return explicit;const size=Number(f.filesize||f.filesize_approx);return Number.isFinite(size)&&size>0?size*8/payload.duration/1000:undefined;};
 const meta=(v,a)=>({id,duration:payload.duration,videoBitrate:bitrate(v,false),audioBitrate:v===a?undefined:bitrate(a,true),url:streamURL(v.url),audioUrl:streamURL(a.url),userAgent:agent(payload,v),audioUserAgent:agent(payload,a),width:Number(v.width)||0,height:v.height,fps:Number(v.fps||30),codec:codec(v),container:v.ext,availableAt:availability(payload,[v,a]),muxed:v===a});
 const bytes=f=>Number.isSafeInteger(f.filesize)&&f.filesize>0?f.filesize:undefined;
 if(kind==='audio'&&list.length===1&&(audio(list[0])||mux(list[0]))){
  const f=list[0],u=streamURL(f.url);
  return {id,duration:payload.duration,audio:u,audioUrl:u,audioFormat:f.ext,bytes:audio(f)?bytes(f):undefined,audioBitrate:audio(f)?bitrate(f,true):undefined,muxed:mux(f),userAgent:agent(payload,f),availableAt:availability(payload,[f])};
 }
 if(kind==='av'){
  if(list.length===1&&mux(list[0]))return Object.assign(meta(list[0],list[0]),{muxedBytes:bytes(list[0]),muxedTrial:payload.muxedTrial===true&&payload.duration<=180&&['filesize','filesize_approx'].every(k=>list[0][k]==null||Number.isFinite(list[0][k])&&list[0][k]>0&&list[0][k]<=limit)});
  if(list.length===2&&picture(list[0])&&list[0].acodec==='none'&&audio(list[1]))return Object.assign(meta(list[0],list[1]),{bytes:bytes(list[1])});
 }
 throw Error('No compatible unprotected picture and AAC stream');
}
// Keep provider and process failures distinct; never expose raw stdout,
// stderr, URLs, credentials or provider session data in the UI.
function processFailure(err,stderr){
 const s=typeof stderr==='string'?stderr.slice(0,65536):'';
 let code='RESOLVER_FAILED',message='Resolver: processo falhou';
 if(/sign in|not a bot|login required|authentication required/i.test(s)){code='PROVIDER_AUTH_REQUIRED';message='YouTube: autenticacao exigida';}
 else if(/HTTP Error 403|403 Forbidden/i.test(s)){code='HTTP_403';message='YouTube: HTTP 403';}
 else if(/HTTP Error 429|Too Many Requests/i.test(s)){code='HTTP_429';message='YouTube: HTTP 429';}
 else if(/certificate verify failed|SSL: CERTIFICATE_VERIFY_FAILED/i.test(s)){code='TLS_CERTIFICATE';message='Resolver: certificado TLS';}
 else if(/Requested format is not available|no video formats found/i.test(s)){code='FORMAT_UNAVAILABLE';message='Resolver: formato indisponivel';}
 else if(/No supported JavaScript runtime|challenge solving failed|JavaScript challenge/i.test(s)){code='JS_RUNTIME';message='Resolver: erro JavaScript';}
 else if(/requires Python|Unsupported Python|SyntaxError/i.test(s)){code='PYTHON_RUNTIME';message='Resolver: erro Python';}
 else if(err&&err.code==='ENOENT'){code='RESOLVER_EXEC_MISSING';message='Resolver: executavel em falta';}
 else if(/ProxyError|Tunnel connection failed|proxy connection/i.test(s)){code='PROXY_CONNECTION';message='Resolver: erro de ligacao proxy';}
 else if(err&&err.killed||/timed out|timeout/i.test(s)){code='RESOLVER_TIMEOUT';message='Resolver: tempo esgotado';}
 else if(/Temporary failure in name resolution|Name or service not known|getaddrinfo/i.test(s)){code='RESOLVER_DNS';message='Resolver: erro DNS';}
 return Object.assign(Error(message),{code:code,mediaResponse:true});
}
function resolve(id,o){
 if(typeof id!=='string'||!ID.test(id)||!o.allowed()||!ready(o))throw Error('M_Tube player dependencies unavailable');
 const d=dependencies(o),stage=o.kind==='audio'?'AUDIO_SOURCE':'VIDEO_SOURCE';
 const trace=(code,level)=>{if(o.log)try{o.log(stage,code,level);}catch(e){}};
 const bridge=(o.proxy||proxy).start(o.allowed,{log:trace});
 let proc=null,closed=false,reason='resolver-error',timer,guard,settle;
 function stop(r){if(closed)return;closed=true;reason=r||'cancelled';clearTimeout(timer);clearInterval(guard);bridge.stop();if(proc){try{proc.kill('SIGKILL');}catch(e){}}if(settle)settle(Error(reason));}
 const promise=new Promise((yes,no)=>{
  settle=no;timer=setTimeout(()=>stop('resolver-timeout'),95000);
  guard=setInterval(()=>{if(!o.allowed())stop('authorization-lost');},100);
  bridge.ready.then(address=>{
   if(closed||!o.allowed()){stop('authorization-lost');return;}
   const cache=o.kind==='av'&&typeof o.root==='string'&&path.isAbsolute(o.root)?['--cache-dir',path.join(o.root,'.m-tube-player-cache')]:['--no-cache-dir'];
   // The Store verifies the complete native component including the precompiled archive.
   const precompiled=o.precompiled===true||(!o.ydl&&fs.existsSync(path.join(TOOL,'yt-dlp-py312.zip')));
   const archive=precompiled&&!o.ydl?path.join(TOOL,'yt-dlp-py312.zip'):d.ydl;
   const cached=!precompiled&&typeof o.root==='string'&&path.isAbsolute(o.root);
   if(precompiled)trace('RESOLVER_PRECOMPILED','INFO');
   const args=(cached?[path.join(__dirname,'resolver-launch.py'),archive,o.root]:[archive]).concat(['--ignore-config',...cache,'--no-plugin-dirs','--no-cookies','--no-cookies-from-browser','--no-playlist','--no-warnings','--no-progress','--skip-download','--no-check-formats','--dump-single-json','--no-remote-components','--no-js-runtimes','--js-runtimes','quickjs:'+d.qjs,'--proxy',address,'--socket-timeout','12','--retries','0','--extractor-retries','0','--format',o.kind==='audio'?'bestaudio[ext=m4a][vcodec=none][acodec^=mp4a]/best[ext=mp4][vcodec^=avc1][acodec^=mp4a]':o.kind==='av'?('bestvideo[height<='+qualityLimit(o.quality)+'][vcodec~="^(avc1|h264|vp09|vp9|av01|av1)"]+bestaudio[ext=m4a][acodec^=mp4a]/best[ext=mp4][height<='+qualityLimit(o.quality)+'][vcodec^=avc1][acodec^=mp4a]'):'best[ext=mp4][height<=720][vcodec^=avc1][acodec^=mp4a]','--','https://www.youtube.com/watch?v='+id]);
   if(o.bubeApi===true){args.splice(0,args.length,path.join(__dirname,'bube-authorized-resolver.py'),archive,address,d.qjs,id,String(Math.min(720,qualityLimit(o.quality))),o.kind==='audio'?'audio':o.preferMuxed===true?'av-muxed':'av',typeof o.root==='string'&&path.isAbsolute(o.root)?o.root:'');}
   const env={PATH:'/usr/bin:/bin',HOME:o.root||'/tmp',SSL_CERT_FILE:d.ca,PYTHONNOUSERSITE:'1',LANG:'C.UTF-8'};
   proc=(o.execFile||child.execFile)(d.python,args,{env:env,timeout:90000,maxBuffer:2*1024*1024,killSignal:'SIGKILL'},(err,stdout,stderr)=>{
    proc=null;if(closed)return;
    closed=true;clearTimeout(timer);clearInterval(guard);bridge.stop();
    if(err||!o.allowed()){no(!o.allowed()?Error('authorization-lost'):processFailure(err,stderr));return;}
    try{const payload=JSON.parse(stdout);yes(o.bubeApi===true&&(o.kind==='audio'||o.kind==='av')?shape(payload,id,o.kind,o.quality):(o.kind==='audio'?chooseAudio:o.kind==='av'?chooseAV:choose)(payload,id,o.quality));}catch(e){no(e);}
   });
   // Only fixed stage markers emitted by the local launcher are persisted.
   if(proc&&proc.stderr&&typeof o.log==='function'){let tail='';proc.stderr.on('data',chunk=>{tail+=String(chunk);const lines=tail.split('\n');tail=lines.pop().slice(-256);for(const line of lines){const m=/^MTUBE_STAGE:(RESOLVER_CACHE_HIT|RESOLVER_CACHE_MISS|RESOLVER_PY_READY|RESOLVER_CACHE_FALLBACK|RESOLVER_STDLIB_READY|RESOLVER_STDLIB_FALLBACK|RESOLVER_PUBLIC_REQUEST|RESOLVER_PUBLIC_RESPONSE|RESOLVER_QUICK_REQUEST|RESOLVER_QUICK_FAILED|RESOLVER_LONG_WAY|RESOLVER_QUICK_OK|RESOLVER_LONG_OK|RESOLVER_(?:VISITOR|QUICK|LONG)_(?:OK|AUTH_REQUIRED|HTTP_403|HTTP_429|TLS|TIMEOUT|FORMAT|RESTRICTED|INVALID_RESPONSE|FAILED))$/.exec(line.trim());if(m)try{o.log(o.kind==='audio'?'AUDIO_SOURCE':'VIDEO_SOURCE',m[1],'INFO');}catch(e){}}});}
  },()=>stop('resolver-network'));
 });
 return {promise:promise,cancel:()=>stop('cancelled')};
}

module.exports={processFailure:processFailure,ready:ready,dependencies:dependencies,choose:choose,chooseAudio:chooseAudio,chooseAV:chooseAV,shape:shape,qualityLimit:qualityLimit,resolve:resolve,resolveAudio:(id,o)=>resolve(id,Object.assign({},o,{kind:'audio'})),streamURL:streamURL};
