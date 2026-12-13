'use strict';
// Use the pinned original TubeHaus engine's search and player/parser functions.
// Only the WEB client and clear authorized URLs are admitted by the host.
const fs=require('fs'),path=require('path'),vm=require('vm'),net=require('./online-audio'),resolver=require('./resolver');
const ID=/^[A-Za-z0-9_-]{11}$/,reasonTextCode=require('./technical-log').reasonTextCode;
function fail(code){return Object.assign(Error(code),{code,mediaResponse:true});}
function trace(o,code,level){if(typeof o.log==='function')try{o.log('TUBEHAUS_V12',code,level||'INFO');}catch(e){}}
function reject(o,code){trace(o,code,'ERROR');throw fail(code);}
// Classify provider explanations locally; never persist raw text or follow links.
function reasonCategory(p){
 const renderer=p&&p.errorScreen&&p.errorScreen.playerErrorMessageRenderer||{};
 function plain(v){if(typeof v==='string')return v.slice(0,512);if(!v||typeof v!=='object')return '';if(typeof v.simpleText==='string')return v.simpleText.slice(0,512);return Array.isArray(v.runs)?v.runs.slice(0,12).map(x=>x&&typeof x.text==='string'?x.text.slice(0,128):'').join('').slice(0,512):'';}
 const t=[plain(p&&p.reason),plain(renderer.reason),plain(renderer.subreason)].join(' ').toLowerCase();
 if(/sign in|log in|login required|iniciar sessão|inicia sessão|autentica|confirme que não é um robô|not a bot/.test(t))return 'AUTH_REQUIRED';
 if(/\bage[- ]restricted\b|verify your age|age verification|idade|over 18/.test(t))return 'AGE_RESTRICTED';
 if(/private video|video is private|vídeo privado/.test(t))return 'PRIVATE';
 if(/not available in your country|not available in your region|blocked in your country|indisponível no teu país|indisponível no seu país|não está disponível no teu país|não está disponível no seu país/.test(t))return 'REGION_RESTRICTED';
 if(/copyright|direitos de autor|rights holder/.test(t))return 'RIGHTS_RESTRICTED';
 if(/(?:not available|unavailable) on this (app|device|client)|not supported on this (app|device)|watch on youtube|watch this video on youtube|assiste no youtube|ver no youtube|nesta aplicação|neste dispositivo/.test(t))return 'CLIENT_UNSUPPORTED';
 if(/members.only|members only|join this channel|só para membros|apenas para membros|premium|purchase|rent this/.test(t))return 'ENTITLEMENT_REQUIRED';
 if(/removed|deleted|eliminado|removido/.test(t))return 'REMOVED';
 return 'UNSPECIFIED';
}
function verifyPlayer(data,id,o,op){
 const p=data&&data.playabilityStatus,v=data&&data.videoDetails||{},d=data&&data.streamingData||{};
 const known=['OK','LOGIN_REQUIRED','AGE_CHECK_REQUIRED','CONTENT_CHECK_REQUIRED','UNPLAYABLE','ERROR','LIVE_STREAM_OFFLINE','UNAVAILABLE'];
 const status=p&&typeof p.status==='string'?p.status:null;
 trace(o,'PLAYER_STATUS_'+(known.includes(status)?status:status?'OTHER':'MISSING'));
 // P1: bounded provider text, redacted before slugging.
 const reason=typeof (p&&p.reason)==='string'?p.reason.slice(0,512):'';
 trace(o,reasonTextCode(reason));
 trace(o,'PLAYER_ERRORSCREEN_'+(p&&p.errorScreen?'1':'0'));
 const offered=(Array.isArray(d.adaptiveFormats)?d.adaptiveFormats:[]).concat(Array.isArray(d.formats)?d.formats:[]);
 const clear=offered.filter(f=>f&&f.url&&!f.signatureCipher&&!f.cipher&&!f.drmFamilies&&!f.licenseInfos&&!f.hasDrm).length;
 const ciphered=offered.filter(f=>f&&(f.signatureCipher||f.cipher)).length;
 trace(o,'FORMATS_SUPPLIED_'+Math.min(999,offered.length)+'_CLEAR_'+Math.min(999,clear));
 trace(o,'FORMATS_CIPHERED_'+Math.min(999,ciphered));
 if(!status)reject(o,'tubehaus-player-status-missing');
 if(status!=='OK'){
  const category=reasonCategory(p);trace(o,'PLAYER_REASON_'+category);
  if(status==='UNPLAYABLE'&&category!=='UNSPECIFIED')reject(o,'tubehaus-playback-denied-'+category.toLowerCase().replace(/_/g,'-'));
  if(status==='AGE_CHECK_REQUIRED'||status==='CONTENT_CHECK_REQUIRED'||status==='LOGIN_REQUIRED'&&/\bage\b|\bidade\b|\b18\b/i.test(reason))reject(o,'tubehaus-playback-denied-age');
  if(status==='LOGIN_REQUIRED')reject(o,'tubehaus-playback-denied-login');
  if(status==='LIVE_STREAM_OFFLINE')reject(o,'tubehaus-playback-denied-live-offline');
  if(status==='UNPLAYABLE')reject(o,'tubehaus-playback-denied-unplayable');
  if(status==='ERROR')reject(o,'tubehaus-playback-denied-provider-error');
  reject(o,'tubehaus-playback-denied-unavailable');
 }
 if(v.videoId!==id)reject(o,v.videoId?'tubehaus-video-id-mismatch':'tubehaus-video-id-missing');
 if(v.isPrivate===true)reject(o,'tubehaus-playback-denied-private');
 if(v.isLiveContent===true||v.isLive===true||v.isUpcoming===true){
  trace(o,'PLAYER_LIVE_1');
  // Preserve existing SABR behavior. Direct metadata may continue, not live playback.
  if(op==='sabr')reject(o,'tubehaus-playback-denied-live');
 }
 if(d.drmFamilies||d.licenseInfos)reject(o,'tubehaus-playback-denied-protected');
 if(!data.streamingData)reject(o,'tubehaus-streaming-data-missing');
 trace(o,'PLAYER_AUTHORIZED');
 return d;
}
var cachedCore=null;
function coreScript(){
 if(!cachedCore)cachedCore=new vm.Script(fs.readFileSync(path.join(__dirname,'tubehaus-core.js'),'utf8'),{filename:'tubehaus-core.js'});
 return cachedCore;
}
function execute(op,args,o){
 if(!o||typeof o.allowed!=='function'||!o.allowed())throw fail('tubehaus-cancelled');
 const c=vm.createContext({});coreScript().runInContext(c,{timeout:1000});
 const hl=/^[a-z]{2}(?:-[A-Z]{2})?$/.test(o.language||'')?o.language:'en';
 const gl=/^[A-Z]{2}$/.test(o.region||'')?o.region:hl==='pt-PT'?'PT':'US';
 let closed=false,active=null,liveSource=false;
 const allowed=()=>!closed&&o.allowed()===true;
 c.ENV={hl,gl,players:[c.WEB]};let task;
 // Current host always replies null to visitor. Log presence, not identity.
 trace(o,'PLAYER_VISITOR_0');
 // Call the original single WEB player function, not the multi-client retry orchestration.
 // A valid authorized response is parsed by the upstream parser; never try another identity.
 if(op==='search')task=c.OPS.search(args[0],null);
 else if(op==='stream'||op==='sabr'){trace(o,'PLAYER_REQUEST_'+(op==='sabr'?'SABR':'DIRECT'));trace(o,'PLAYER_CLIENT_WEB');task=c.player(args[0],c.WEB);}
 else throw fail('tubehaus-operation-unavailable');
 const promise=(async()=>{
  let settled=false,value,error;Promise.resolve(task).then(v=>{settled=true;value=v;},e=>{settled=true;error=e;});
  const end=Date.now()+20000;
  while(!settled&&allowed()&&Date.now()<end){
   const requests=JSON.parse(c.__drain());
   for(const q of requests){
    if(!allowed())throw fail('tubehaus-cancelled');
    let reply;
    if(q.kind==='visitor')reply={value:null};
    else if(q.kind==='http'&&q.method==='POST'&&/^https:\/\/www\.youtube\.com\/youtubei\/v1\/(search|player)\?prettyPrint=false$/.test(q.url)){
     const payload=JSON.parse(q.body);if(!payload.context||!payload.context.client||payload.context.client.clientName!=='WEB')throw fail('tubehaus-client-denied');
     if(q.url.indexOf('/player?')>=0){
      const playback=payload.playbackContext,content=playback&&playback.contentPlaybackContext,sts=content&&content.signatureTimestamp;
      trace(o,'PLAYER_STS_'+(Number.isSafeInteger(sts)&&sts>0&&sts<=999999999?String(sts):'none'));
     }
     delete payload.contentCheckOk;delete payload.racyCheckOk;
     active=(o.fetch||net.fetchBytes)({url:q.url,mime:['application/json'],limit:4*1024*1024,timeout:12000,allowed,transport:o.transport,userAgent:q.headers['User-Agent'],body:JSON.stringify(payload),tubehausWeb:true});
     let raw;try{raw=await active.promise;}catch(e){if(!allowed())throw fail('tubehaus-cancelled');const code=e&&e.code;if(typeof code==='string'&&/^HTTP_[1-5][0-9]{2}$/.test(code))reject(o,'tubehaus-http-'+code.slice(5));reject(o,code==='RESPONSE_FORMAT'?'tubehaus-response-format':'tubehaus-network-error');}finally{active=null;}
     let data;try{data=JSON.parse(raw.toString('utf8'));}catch(e){reject(o,'tubehaus-response-json-invalid');}
     if(!data||typeof data!=='object'||Array.isArray(data))reject(o,'tubehaus-response-json-invalid');
     if(q.url.indexOf('/player?')>=0){
      const d=verifyPlayer(data,args[0],o,op);
      const details=data.videoDetails||{};
      liveSource=details.isLiveContent===true||details.isLive===true||details.isUpcoming===true;
      if(op==='sabr'){
       try{const selected=require('./sabr-network').selectPlayer(data,args[0],o.quality,o.audioQuality,o);trace(o,'SABR_SOURCE_READY');return selected;}
       catch(e){const codes={'SABR endpoint unavailable':'tubehaus-sabr-endpoint-missing','Invalid SABR endpoint':'tubehaus-sabr-endpoint-invalid','SABR configuration unavailable':'tubehaus-sabr-config-missing','Empty SABR configuration':'tubehaus-sabr-config-invalid','No compatible SABR picture and sound tracks':'tubehaus-sabr-format-unavailable'};reject(o,codes[e&&e.message]||'tubehaus-sabr-source-invalid');}
      }
      // Count locked metadata separately; never pass locked URLs or cipher payloads to the parser.
      const offered=(Array.isArray(d.adaptiveFormats)?d.adaptiveFormats:[]).concat(Array.isArray(d.formats)?d.formats:[]);
      const unlocked=f=>f&&!f.drmFamilies&&!f.licenseInfos&&!f.hasDrm;
      const clear=f=>unlocked(f)&&f.url&&!f.signatureCipher&&!f.cipher;
      const ciphered=offered.filter(f=>unlocked(f)&&(f.signatureCipher||f.cipher)).length;
      const clearCount=offered.filter(clear).length;
      for(const k of ['adaptiveFormats','formats'])if(Array.isArray(d[k]))d[k]=d[k].filter(clear);
      const admitted=Array.isArray(d.adaptiveFormats)?d.adaptiveFormats.length:0;
      if(!admitted){
       if(ciphered>0&&clearCount===0)reject(o,'tubehaus-format-ciphered-only');
       if(liveSource)reject(o,'tubehaus-live-playback-unsupported');
       reject(o,'tubehaus-format-unavailable');
      }
     }
     reply={status:200,body:JSON.stringify(data)};
    }else throw fail('tubehaus-host-operation-denied');
    c.__reply(q.rid,JSON.stringify(reply));
   }
   if(!settled)await new Promise(r=>setImmediate(r));
  }
  if(!allowed())throw fail('tubehaus-cancelled');
  if(!settled)reject(o,'tubehaus-engine-timeout');
  if(error)reject(o,error.kind==='LOGIN'?'tubehaus-playback-denied-login':error.kind==='AGE'?'tubehaus-playback-denied-age':'tubehaus-engine-parse-error');
  if(op==='stream'&&liveSource&&value&&typeof value==='object')value=Object.assign({},value,{live:true});
  return value;
 })();
 return {promise,cancel:()=>{closed=true;if(active)active.cancel();}};
}
function rows(result){return Array.from(result&&result.items||[]).filter(v=>v&&v.type==='video'&&ID.test(v.id)&&v.title&&!v.members).slice(0,40).map(v=>({id:v.id,title:String(v.title).slice(0,110),author:String(v.author||'').slice(0,70),authorId:v.channelId||'',seconds:Number(v.lengthSec)||0,provider:'tubehaus'}));}
function select(v,id,kind,quality,maxQuality,options){
 const codecs=require('./tubehaus-codecs'),admitted=kind==='av'?codecs.admitted(options):['h264'];
 const requested=Math.min(720,resolver.qualityLimit(quality)),ceiling=Math.min(720,resolver.qualityLimit(maxQuality===undefined?quality:maxQuality));
 if(v&&v.live)throw fail('tubehaus-live-playback-unsupported');
 if(!v||v.id!==id||!Number.isFinite(v.lengthSec)||v.lengthSec<=0)throw fail('tubehaus-metadata-unavailable');
 const formats=[];
 for(const f of Array.from(v.video||[]).concat(Array.from(v.audio||[]))){
  if(!f||!f.url)continue;let url;try{url=resolver.streamURL(f.url);}catch(e){continue;}
  const a=f.mime==='audio/mp4'&&/^mp4a\.40\.(2|5|29)$/.test(f.codecs),p=['video/mp4','video/webm'].includes(f.mime)&&admitted.includes(codecs.codec(f.codecs))&&(f.mime!=='video/webm'||codecs.codec(f.codecs)!=='h264')&&f.height>=90&&f.height<=ceiling&&f.fps<=30;
  if(!a&&!p)continue;
  const bytes=Number(f.contentLength);if(a&&(!Number.isSafeInteger(bytes)||bytes<=0||bytes>require('./audio-spool').MAX_BYTES))continue;
  formats.push({url,protocol:'https',ext:a?'m4a':f.mime==='video/webm'?'webm':'mp4',vcodec:a?'none':f.codecs,acodec:a?f.codecs:'none',height:f.height,width:f.width,fps:f.fps||30,filesize:bytes>0?bytes:undefined,abr:a?f.bitrate/1000:undefined,tbr:f.bitrate/1000});
 }
 const audios=formats.filter(f=>f.ext==='m4a').sort((a,b)=>b.abr-a.abr),videos=formats.filter(f=>f.ext==='mp4'||f.ext==='webm').sort((a,b)=>b.height-a.height||codecs.rank(codecs.codec(a.vcodec))-codecs.rank(codecs.codec(b.vcodec))||b.tbr-a.tbr);
 if(!audios.length||kind==='av'&&!videos.length)throw fail('tubehaus-format-unavailable');
 if(kind==='audio')return resolver.shape({id,duration:v.lengthSec,formats:[audios[0]]},id,kind,quality);
 const shape=f=>resolver.shape({id,duration:v.lengthSec,formats:[f,audios[0]]},id,'av',ceiling,{videoCodecs:admitted});
 const preferred=videos.find(f=>f.height<=requested);if(!preferred)throw fail('tubehaus-format-unavailable');
 const primary=shape(preferred),variants=[];
 for(const h of [360,480,720]){const f=videos.find(x=>x.height===h);if(f)variants.push(shape(f));}
 return Object.assign(primary,{variants});
}
function start(id,kind,o){if(!ID.test(id)||!['audio','av'].includes(kind))throw fail('tubehaus-invalid-id');const h=execute('stream',[id],o);return {cancel:h.cancel,promise:h.promise.then(v=>{try{const source=select(v,id,kind,o.quality,o.maxQuality,o);trace(o,'DIRECT_SOURCE_READY');return source;}catch(e){if(e&&e.mediaResponse===true)reject(o,e.code);reject(o,'tubehaus-source-invalid');}})};}
function search(q,o){const h=execute('search',[String(q).slice(0,120)],o);return {cancel:h.cancel,promise:h.promise.then(rows)};}
module.exports={start,search,select,execute,reasonCategory};
