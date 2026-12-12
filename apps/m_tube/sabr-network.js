'use strict';
// Bounded first-response request. No session credentials, alternate identities,
// redirects, retries, or interpretation of server protection messages.
const media=require('./public-media'),net=require('./online-audio'),URL=require('url').URL;
const quickjs=require('./quickjs-public-page');
const LIMIT=16*1024*1024,PAGE=4*1024*1024;
function field(n,type){return integer(String(n*8+type));}
function integer(s){
 if(typeof s!=='string'||!/^(?:0|[1-9][0-9]{0,19})$/.test(s)||s.length===20&&s>'18446744073709551615')throw Error('Invalid SABR number');
 // Decimal division preserves uint64 timestamps with the ID7's Node runtime.
 const out=[];
 do{
  let rem=0,q='';
  for(let i=0;i<s.length;i++){const value=rem*10+Number(s[i]),d=Math.floor(value/128);if(q||d)q+=d;rem=value%128;}
  out.push(rem+(q?128:0));s=q;
 }while(s);
 return Buffer.from(out);
}
function uint(n,s){return Buffer.concat([field(n,0),integer(s)]);}
function bytes(n,value){return Buffer.concat([field(n,2),integer(String(value.length)),value]);}
function format(f){
 const a=[uint(1,String(f.itag))];
 if(f.lastModified!==undefined)a.push(uint(2,String(f.lastModified)));
 if(f.xtags!==undefined){
  if(typeof f.xtags!=='string'||f.xtags.length>512||!/^[ -~]*$/.test(f.xtags))throw Error('Invalid SABR format');
  a.push(bytes(3,Buffer.from(f.xtags,'utf8')));
 }
 return Buffer.concat(a);
}
// Builds a continuation only from an already-verified contiguous A/V range.
// Used offline until the real provider's multi-window response is validated.
function continuation(audio,video,config,duration,ranges){
 if(!Array.isArray(ranges)||ranges.length!==2||!Number.isSafeInteger(duration)||duration<1)
  throw Error('SABR continuation needs a complete pair of buffered ranges');
 function range(track){
  const found=ranges.filter(s=>s&&s.itag===track.itag);
  const x=found[0],natural=n=>Number.isSafeInteger(n)&&n>=0;
  if(found.length!==1||!natural(x.start)||!natural(x.end)||!natural(x.first)||!natural(x.last)||
     x.start!==0||x.end<=x.start||x.end>duration+3000||x.last<x.first||x.last>0x7fffffff)
   throw Error('Invalid SABR buffered range');
  return x;
 }
 const ar=range(audio),vr=range(video);
 const cursor=Math.min(ar.end,vr.end);
 if(cursor>=duration)return null;
 const pair=(x,f)=>bytes(3,Buffer.concat([
  bytes(1,format(f)),uint(2,String(x.start)),uint(3,String(x.end-x.start)),
  uint(4,String(x.first)),uint(5,String(x.last))
 ]));
 return Buffer.concat([bytes(1,uint(28,String(cursor))),pair(ar,audio),pair(vr,video),uint(4,String(cursor)),
  bytes(5,config),bytes(16,format(audio)),bytes(17,format(video))]);
}
function select(html,id,quality){return selectPlayer(media.jsonAssignment(html,'ytInitialPlayerResponse'),id,quality);}
function selectPlayer(p,id,quality,audioQuality,options){
 const codecs=require('./tubehaus-codecs'),admitted=codecs.admitted(options);
 const limit=[360,480].includes(quality)?quality:720;
 const d=p.streamingData||{};
 if(!p.videoDetails||p.videoDetails.videoId!==id||p.videoDetails.isLiveContent===true||p.videoDetails.isLive===true||p.videoDetails.isUpcoming===true||p.videoDetails.isPrivate===true||d.drmFamilies||d.licenseInfos||!p.playabilityStatus||p.playabilityStatus.status!=='OK')throw Error('Public video not available');
 const raw=d.serverAbrStreamingUrl;
 if(typeof raw!=='string'||raw.length>8192)throw Error('SABR endpoint unavailable');
 const u=new URL(raw);
 if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||!/^(?:[a-z0-9-]+\.)+googlevideo\.com$/i.test(u.hostname)||u.pathname!=='/videoplayback')throw Error('Invalid SABR endpoint');
 const pc=p.playerConfig,common=pc&&pc.mediaCommonConfig,rc=common&&common.mediaUstreamerRequestConfig,encoded=rc&&rc.videoPlaybackUstreamerConfig;
 if(typeof encoded!=='string'||!encoded||encoded.length>44000||!/^[A-Za-z0-9_+/-]+={0,2}$/.test(encoded))throw Error('SABR configuration unavailable');
 const formats=Array.isArray(d.adaptiveFormats)?d.adaptiveFormats.slice(0,200).filter(f=>f&&Number.isInteger(f.itag)&&f.itag>0&&!f.drmFamilies&&!f.licenseInfos&&!f.hasDrm&&!f.cipher&&!f.signatureCipher):[];
 const v=formats.filter(f=>/^video\/mp4;\s*codecs="(?:avc1|vp09|av01)\.[0-9a-z.]+"$/i.test(f.mimeType)&&admitted.includes(codecs.codec((/codecs="([^"]+)"/.exec(f.mimeType)||[])[1]||''))&&Number.isInteger(f.height)&&f.height>=90&&f.height<=limit&&Number.isInteger(f.fps)&&f.fps>0&&f.fps<=30).sort((a,b)=>b.height-a.height||codecs.rank(codecs.codec(a.mimeType.split('"')[1]))-codecs.rank(codecs.codec(b.mimeType.split('"')[1])))[0];
 const aud=formats.filter(f=>/^audio\/mp4;\s*codecs="mp4a\.40\.(?:2|5|29)"$/.test(f.mimeType)&&!f.isDrc&&(!f.audioTrack||f.audioTrack.audioIsDefault===true));
 const a=audioQuality==='high'?aud.slice().sort((x,y)=>(Number(y.bitrate)||0)-(Number(x.bitrate)||0))[0]:aud[0];
 if(!v||!a||v.itag===a.itag)throw Error('No compatible SABR picture and sound tracks');
 const config=Buffer.from(encoded.replace(/-/g,'+').replace(/_/g,'/'),'base64');
 if(!config.length)throw Error('Empty SABR configuration');
 const seconds=Number(p.videoDetails.lengthSeconds);
 const sabrDuration=Number.isSafeInteger(seconds)&&seconds>0&&seconds<=604800?seconds:null;
 return {endpoint:u.href,body:Buffer.concat([uint(4,'0'),bytes(5,config),bytes(16,format(a)),bytes(17,format(v))]),
  continuation:ranges=>continuation(a,v,config,sabrDuration&&sabrDuration*1000,ranges),
  source:{sabrVideoId:id,sabrDuration:sabrDuration,sabrTracks:{video:v.itag,audio:a.itag},height:v.height,width:v.width,fps:v.fps,container:'mp4',codec:codecs.codec(v.mimeType.split('"')[1]),sabrSizes:{video:Number(v.contentLength)||0,audio:Number(a.contentLength)||0}}};
}
function start(id,o,withWindows){
 if(withWindows&&(!o.transport||typeof o.transport.get!=='function'||typeof o.transport.request!=='function'))
  throw Error('SABR prebuffer bench requires an injected transport');
 let cancelled=false,current=null;
 const allowed=()=>!cancelled&&o.allowed()===true;
 const promise=(async()=>{
  let html;
  if(o.quickjs===true){
   current=quickjs.start(id,{allowed:allowed,transport:o.transport,dependencies:o.dependencies,includePage:true});
   const metadata=await current.promise;
   if(metadata.kind!=='segmented-metadata'||!Buffer.isBuffer(metadata.page))
    throw Object.assign(Error('No public segmented route'),{code:'SEGMENTED_ROUTE_MISSING',metadataKind:metadata.kind});
   html=metadata.page;
  }else{
   current=net.fetchBytes({url:media.watchUrl(id),mime:['text/html'],limit:PAGE,timeout:12000,allowed:allowed,transport:o.transport});
   html=await current.promise;
  }
  if(!allowed())throw Error('SABR request cancelled');
  const selected=select(html.toString('utf8'),id,o.quality);
  async function fetchWindow(body){
   if(!allowed())throw Error('SABR request cancelled');
   current=net.fetchBytes({url:selected.endpoint,body:body,sabr:true,mime:['application/vnd.yt-ump'],limit:LIMIT,timeout:15000,allowed:allowed,transport:o.transport});
   const payload=await current.promise;current=null;
   if(!allowed())throw Error('SABR request cancelled');
   return [payload];
  }
  const first=await fetchWindow(selected.body);
  if(!withWindows)return Object.assign(selected.source,{sabrResponse:first});
  return require('./sabr-window-collector').collect({selection:selected,first:first,allowed:allowed,request:fetchWindow});
 })().then(v=>{current=null;return v;},e=>{current=null;throw e;});
 return {promise:promise,cancel:()=>{cancelled=true;if(current)current.cancel();}};
}
// The normal entry point still uses only the first response.
module.exports={startup:(id,o)=>start(id,o,false),select:select,
 startupPrebufferBench:(id,o)=>start(id,o,true),selectPlayer};
