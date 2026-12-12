'use strict';
// Use the pinned original TubeHaus engine's search and player/parser functions.
// Only the WEB client and clear authorized URLs are admitted by the host.
const fs=require('fs'),path=require('path'),vm=require('vm'),net=require('./online-audio'),resolver=require('./resolver');
const ID=/^[A-Za-z0-9_-]{11}$/;
function fail(code){return Object.assign(Error(code),{code,mediaResponse:true});}
function execute(op,args,o){
 if(!o||typeof o.allowed!=='function'||!o.allowed())throw fail('tubehaus-cancelled');
 const source=fs.readFileSync(path.join(__dirname,'tubehaus-core.js'),'utf8');
 const c=vm.createContext({});new vm.Script(source,{filename:'tubehaus-core.js'}).runInContext(c,{timeout:1000});
 const hl=/^[a-z]{2}(?:-[A-Z]{2})?$/.test(o.language||'')?o.language:'en';
 const gl=/^[A-Z]{2}$/.test(o.region||'')?o.region:hl==='pt-PT'?'PT':'US';
 let closed=false,active=null;
 const allowed=()=>!closed&&o.allowed()===true;
 c.ENV={hl,gl,players:[c.WEB]};let task;
 // Call the original stream orchestration for the permitted WEB path.
 // The host aborts on refusals and never services alternate identities or a solver.
 if(op==='search')task=c.OPS.search(args[0],null);
 else if(op==='stream'||op==='sabr')task=c.stream(args[0]);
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
     delete payload.contentCheckOk;delete payload.racyCheckOk;
     active=(o.fetch||net.fetchBytes)({url:q.url,mime:['application/json'],limit:4*1024*1024,timeout:12000,allowed,transport:o.transport,userAgent:q.headers['User-Agent'],body:JSON.stringify(payload),tubehausWeb:true});
     let raw;try{raw=await active.promise;}finally{active=null;}
     const data=JSON.parse(raw.toString('utf8'));
     if(q.url.indexOf('/player?')>=0){
      const v=data.videoDetails||{},d=data.streamingData||{};
      if(!data.playabilityStatus||data.playabilityStatus.status!=='OK'||v.videoId!==args[0]||v.isPrivate===true||v.isLiveContent===true||v.isLive===true||v.isUpcoming===true||d.drmFamilies||d.licenseInfos)throw fail('tubehaus-playback-denied');
      if(op==='sabr')return require('./sabr-network').selectPlayer(data,args[0],o.quality,o.audioQuality,o);
      for(const k of ['adaptiveFormats','formats'])if(Array.isArray(d[k]))d[k]=d[k].filter(f=>f&&f.url&&!f.signatureCipher&&!f.cipher&&!f.drmFamilies&&!f.licenseInfos&&!f.hasDrm);
     }
     reply={status:200,body:JSON.stringify(data)};
    }else throw fail('tubehaus-host-operation-denied');
    c.__reply(q.rid,JSON.stringify(reply));
   }
   if(!settled)await new Promise(r=>setImmediate(r));
  }
  if(!allowed()||!settled)throw fail('tubehaus-cancelled');
  if(error)throw fail(error.kind==='LOGIN'||error.kind==='AGE'?'tubehaus-playback-denied':'tubehaus-unavailable');
  return value;
 })();
 return {promise,cancel:()=>{closed=true;if(active)active.cancel();}};
}
function rows(result){return Array.from(result&&result.items||[]).filter(v=>v&&v.type==='video'&&ID.test(v.id)&&v.title&&!v.members).slice(0,40).map(v=>({id:v.id,title:String(v.title).slice(0,110),author:String(v.author||'').slice(0,70),authorId:v.channelId||'',seconds:Number(v.lengthSec)||0,provider:'tubehaus'}));}
function select(v,id,kind,quality,maxQuality,options){
 const codecs=require('./tubehaus-codecs'),admitted=kind==='av'?codecs.admitted(options):['h264'];
 const requested=Math.min(720,resolver.qualityLimit(quality)),ceiling=Math.min(720,resolver.qualityLimit(maxQuality===undefined?quality:maxQuality));
 if(!v||v.id!==id||v.live||!Number.isFinite(v.lengthSec)||v.lengthSec<=0)throw fail('tubehaus-metadata-unavailable');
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
function start(id,kind,o){if(!ID.test(id)||!['audio','av'].includes(kind))throw fail('tubehaus-invalid-id');const h=execute('stream',[id],o);return {cancel:h.cancel,promise:h.promise.then(v=>select(v,id,kind,o.quality,o.maxQuality,o))};}
function search(q,o){const h=execute('search',[String(q).slice(0,120)],o);return {cancel:h.cancel,promise:h.promise.then(rows)};}
module.exports={start,search,select,execute};
