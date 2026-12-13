'use strict';
// Use the pinned original TubeHaus engine's search and player/parser functions.
// Only the WEB client and clear authorized URLs are admitted by the host.
const fs=require('fs'),path=require('path'),vm=require('vm'),net=require('./online-audio'),yt=require('./tubehaus-youtube'),resolver=require('./resolver');
const ID=/^[A-Za-z0-9_-]{11}$/,reasonTextCode=require('./technical-log').reasonTextCode;
function fail(code){return Object.assign(Error(code),{code,mediaResponse:true});}
function trace(o,code,level){if(typeof o.log==='function')try{o.log('TUBEHAUS_V13',code,level||'INFO');}catch(e){}}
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
var cachedCore=null;
function coreScript(){
 if(!cachedCore)cachedCore=new vm.Script(fs.readFileSync(path.join(__dirname,'tubehaus-core.js'),'utf8'),{filename:'tubehaus-core.js'});
 return cachedCore;
}
// Identities the bridge admits. WEB is no longer forced: the stream() chain
// needs the app-like clients that hand out clear, unciphered URLs.
var CLIENTS={WEB:1,VISIONOS:101,ANDROID_VR:28,ANDROID_KIDS:18,TVHTML5:7};
function delay(ms){return new Promise(function(r){setTimeout(r,ms);});}
// Classify without aborting: the engine retries the next identity on its own.
function inspectPlayer(data,id,o,op){
 var p=data&&data.playabilityStatus,v=data&&data.videoDetails||{},d=data&&data.streamingData||{};
 var status=p&&typeof p.status==='string'?p.status:null;
 var known=['OK','LOGIN_REQUIRED','AGE_CHECK_REQUIRED','CONTENT_CHECK_REQUIRED','UNPLAYABLE','ERROR','LIVE_STREAM_OFFLINE','UNAVAILABLE'];trace(o,'PLAYER_STATUS_'+(known.indexOf(status)>=0?status:status?'OTHER':'MISSING'));
 trace(o,reasonTextCode(typeof (p&&p.reason)==='string'?p.reason.slice(0,512):''));
 trace(o,'PLAYER_ERRORSCREEN_'+(p&&p.errorScreen?'1':'0'));
 var offered=(Array.isArray(d.adaptiveFormats)?d.adaptiveFormats:[]).concat(Array.isArray(d.formats)?d.formats:[]);
 function unlocked(f){return f&&!f.drmFamilies&&!f.licenseInfos&&!f.hasDrm;}
 function clear(f){return unlocked(f)&&f.url&&!f.signatureCipher&&!f.cipher;}
 var ciphered=offered.filter(function(f){return unlocked(f)&&(f.signatureCipher||f.cipher);}).length;
 var clearCount=offered.filter(clear).length;
 trace(o,'FORMATS_SUPPLIED_'+Math.min(999,offered.length)+'_CLEAR_'+Math.min(999,clearCount));
 trace(o,'FORMATS_CIPHERED_'+Math.min(999,ciphered));
 if(!status)reject(o,'tubehaus-player-status-missing');
 
 if(v.isPrivate===true)reject(o,'tubehaus-playback-denied-private');if(v.isLiveContent===true||v.isLive===true||v.isUpcoming===true){trace(o,'PLAYER_LIVE_1');if(op==='sabr')reject(o,'tubehaus-playback-denied-live');}if(status==='LIVE_STREAM_OFFLINE')reject(o,'tubehaus-playback-denied-live-offline');if(d.drmFamilies||d.licenseInfos)reject(o,'tubehaus-playback-denied-protected');
 if(status!=='OK'&&/private/i.test(String(p&&p.reason||'')))reject(o,'tubehaus-playback-denied-private');if(status==='LOGIN_REQUIRED'&&/\bage\b|\bidade\b|\b18\b/i.test(String(p&&p.reason||'')))reject(o,'tubehaus-playback-denied-age');if(status!=='OK'){var category=reasonCategory(p);trace(o,'PLAYER_REASON_'+category);if(status==='UNPLAYABLE'&&category!=='UNSPECIFIED')reject(o,'tubehaus-playback-denied-'+category.toLowerCase().replace(/_/g,'-'));if(status==='AGE_CHECK_REQUIRED'||status==='CONTENT_CHECK_REQUIRED')reject(o,'tubehaus-playback-denied-age');if(status==='ERROR')reject(o,'tubehaus-playback-denied-provider-error');trace(o,'PLAYER_NOT_ADMITTED');return d;}if(!data.streamingData)reject(o,'tubehaus-streaming-data-missing');if(v.videoId!==id)reject(o,v.videoId?'tubehaus-video-id-mismatch':'tubehaus-video-id-missing');
 if(op!=='sabr')for(var i=0;i<2;i++){var k=i?'formats':'adaptiveFormats';if(Array.isArray(d[k]))d[k]=d[k].filter(clear);}
 if(!clearCount&&ciphered>0){trace(o,'PLAYER_CIPHERED_ONLY');reject(o,'tubehaus-format-ciphered-only');}trace(o,'PLAYER_AUTHORIZED');
 return d;
}
function execute(op,args,o){
 if(!o||typeof o.allowed!=='function'||!o.allowed())throw fail('tubehaus-cancelled');
 var c=vm.createContext({});coreScript().runInContext(c,{timeout:1000});
 var hl=/^[a-z]{2}(?:-[A-Z]{2})?$/.test(o.language||'')?o.language:'en';
 var gl=/^[A-Z]{2}$/.test(o.region||'')?o.region:hl==='pt-PT'?'PT':'US';
 var closed=false,active=null,liveSource=false,terminal=null;
 function allowed(){return !closed&&o.allowed()===true;}
 c.ENV={hl:hl,gl:gl};
 var task;
 if(op==='search')task=c.OPS.search(args[0],null);
 else if(op==='stream'||op==='sabr'){
  if(typeof c.stream!=='function')throw fail('tubehaus-operation-unavailable');
  trace(o,'PLAYER_REQUEST_'+(op==='sabr'?'SABR':'DIRECT'));
  task=op==='sabr'?c.player(args[0],(typeof c.players==='function'&&c.players()[1])||c.WEB):(o.legacy?c.player(args[0],c.WEB):c.stream(args[0]));
 }else throw fail('tubehaus-operation-unavailable');
 var promise=(async function(){
  var settled=false,value,error;
  Promise.resolve(task).then(function(v){settled=true;value=v;},function(e){settled=true;error=e;});
  var end=Date.now()+32000;
  while(!settled&&allowed()&&Date.now()<end){
   var requests=JSON.parse(c.__drain());
   for(var qi=0;qi<requests.length;qi++){
    var q=requests[qi];
    if(!allowed())throw fail('tubehaus-cancelled');
    var reply=null;
    if(q.kind==='visitor'){reply={value:await (o.visitor||yt.visitor)(allowed)};trace(o,'PLAYER_VISITOR_'+(reply.value?1:0));}
    else if(q.kind==='reroll'){trace(o,'PLAYER_REROLL');reply={value:await (o.reroll||yt.reroll)(allowed)};}
    else if(q.kind==='sleep')await delay(Math.max(50,Math.min(4000,Number(q.ms)||1000)));
    else if(q.kind==='http'){
     var payload=null,hdr=q.headers||{};
     if(q.method==='POST'){
      payload=JSON.parse(q.body);
      var cli=payload&&payload.context&&payload.context.client;
      if(!cli||!Object.prototype.hasOwnProperty.call(CLIENTS,cli.clientName))reject(o,'tubehaus-client-denied');
      if(CLIENTS[cli.clientName]!==Number(hdr['X-YouTube-Client-Name']))reject(o,'tubehaus-client-header-mismatch');
      trace(o,'PLAYER_CLIENT_'+cli.clientName);
      payload.contentCheckOk=true;payload.racyCheckOk=true;
      if(q.url.indexOf('/player?')>=0){
       var sts=await (o.sts||yt.sts)(allowed);
       if(op==='sabr')payload.playbackContext={contentPlaybackContext:{signatureTimestamp:sts}};
       trace(o,'PLAYER_STS_'+(sts==null?'none':sts));
      }
     }
     try{active=(o.fetch||yt.fetchBytes)({url:q.url,method:q.method,headers:hdr,body:q.method==='POST'?JSON.stringify(payload):undefined,
      limit:op==='sabr'?6*1024*1024:4*1024*1024,timeout:9000,allowed:allowed,transport:o.transport});}catch(e){reject(o,'tubehaus-network-error');}
     var raw;
     try{raw=await active.promise;}
     catch(e){
      if(!allowed())throw fail('tubehaus-cancelled');
      var code=e&&e.code;
      if(typeof code==='string'&&/^HTTP_[1-5][0-9]{2}$/.test(code))reject(o,'tubehaus-http-'+code.slice(5));
      reject(o,code==='RESPONSE_FORMAT'?'tubehaus-response-format':'tubehaus-network-error');
     }finally{active=null;}
     var data;
     try{data=JSON.parse(raw.toString('utf8'));}catch(e){reject(o,'tubehaus-response-json-invalid');}
     if(!data||typeof data!=='object'||Array.isArray(data))reject(o,'tubehaus-response-json-invalid');
     if(q.url.indexOf('/player?')>=0){
      try{inspectPlayer(data,args[0],o,op);}catch(e){terminal=(e&&e.code)||'tubehaus-source-invalid';}
      var details=data.videoDetails||{};
      liveSource=details.isLiveContent===true||details.isLive===true||details.isUpcoming===true;
      if(op==='sabr'){
       var st=data.playabilityStatus&&data.playabilityStatus.status;if(terminal)reject(o,terminal);
       if(st&&st!=='OK'){c.__reply(q.rid,JSON.stringify({status:200,body:JSON.stringify(data)}));reject(o,st==='LOGIN_REQUIRED'?'tubehaus-playback-denied-login':st==='AGE_CHECK_REQUIRED'||st==='CONTENT_CHECK_REQUIRED'?'tubehaus-playback-denied-age':st==='ERROR'?'tubehaus-playback-denied-provider-error':st==='LIVE_STREAM_OFFLINE'?'tubehaus-playback-denied-live-offline':'tubehaus-playback-denied-unplayable');}
       if(terminal)reject(o,terminal);var selected;
       try{selected=require('./sabr-network').selectPlayer(data,args[0],o.quality,o.audioQuality,o);}
       catch(e){
        var codes={'SABR endpoint unavailable':'tubehaus-sabr-endpoint-missing','Invalid SABR endpoint':'tubehaus-sabr-endpoint-invalid','SABR configuration unavailable':'tubehaus-sabr-config-missing','Empty SABR configuration':'tubehaus-sabr-config-invalid','No compatible SABR picture and sound tracks':'tubehaus-sabr-format-unavailable'};
        reject(o,codes[e&&e.message]||'tubehaus-sabr-source-invalid');
       }
       trace(o,'SABR_SOURCE_READY');
       c.__reply(q.rid,JSON.stringify({status:200,body:JSON.stringify(data)}));
       if(terminal)reject(o,terminal);
       return selected;
      }
     }
     reply=q.url.indexOf('/generate_204')>=0?{status:204,body:'{}'}:{status:200,body:JSON.stringify(data)};
    }else{reject(o,'tubehaus-host-operation-denied');}
    if(reply)c.__reply(q.rid,JSON.stringify(reply));
    if(terminal)reject(o,terminal);
   }
   if(!settled)await new Promise(function(r){setImmediate(r);});
  }
  if(!allowed())throw fail('tubehaus-cancelled');
  if(!settled)reject(o,'tubehaus-engine-timeout');
  if(error){
   var kind=error.kind;
   reject(o,kind==='AGE'?'tubehaus-playback-denied-age':kind==='LOGIN'?'tubehaus-playback-denied-login':kind==='NETWORK'?'tubehaus-network-error':'tubehaus-playback-denied-unplayable');
  }
  if(op==='stream'&&liveSource&&value&&typeof value==='object')value=Object.assign({},value,{live:true});
  return value;
 })();
 return {promise:promise,cancel:function(){closed=true;if(active)active.cancel();}};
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
