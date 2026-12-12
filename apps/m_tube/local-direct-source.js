'use strict';
// Local metadata acquisition, inspired by TubeHaus' device-side architecture.
// No upstream code copied, remote scripts, credentials, proxy or alternate identity.
const web=require('./public-media'),net=require('./online-audio'),resolver=require('./resolver');
const ID=/^[A-Za-z0-9_-]{11}$/;
function failure(code,message){return Object.assign(Error(message),{code,mediaResponse:true});}
function select(html,id,kind,quality){
 const p=web.jsonAssignment(html,'ytInitialPlayerResponse');
 if(!p.videoDetails||p.videoDetails.videoId!==id||!p.playabilityStatus||p.playabilityStatus.status!=='OK'||p.videoDetails.isLiveContent===true||p.videoDetails.isPrivate===true||p.videoDetails.isLive===true||p.videoDetails.isUpcoming===true)
  throw failure('DIRECT_NOT_PLAYABLE','Direct source: playback unavailable');
 const duration=Number(p.videoDetails.lengthSeconds);
 if(!Number.isFinite(duration)||duration<=0)throw failure('DIRECT_METADATA','Direct source: invalid duration');
 const d=p.streamingData||{};
 if(d.drmFamilies||d.licenseInfos)throw failure('DIRECT_NOT_PLAYABLE','Direct source: protected media');
 const formats=(Array.isArray(d.formats)?d.formats:[]).concat(Array.isArray(d.adaptiveFormats)?d.adaptiveFormats:[]);
 const mapped=[];
 for(const f of formats.slice(0,1000)){
  if(!f||typeof f.url!=='string'||f.signatureCipher||f.cipher||f.drmFamilies||f.licenseInfos||f.hasDrm)continue;
  const mime=String(f.mimeType||'');
  const sound=/^audio\/mp4;\s*codecs="(mp4a\.40\.(?:2|5|29))"$/i.exec(mime);
  const picture=/^video\/mp4;\s*codecs="(avc1\.[0-9a-f]+)(?:,\s*(mp4a\.40\.(?:2|5|29)))?"$/i.exec(mime);
  if(!sound&&!picture)continue;
  if(picture&&(!Number.isInteger(f.height)||f.height<90||f.height>720||Number(f.fps||30)>30))continue;
  let url;try{url=resolver.streamURL(f.url);}catch(e){continue;}
  const bytes=Number(f.contentLength);
  if(sound&&(!Number.isSafeInteger(bytes)||bytes<=0||bytes>require('./audio-spool').MAX_BYTES))continue;
  mapped.push({url,protocol:'https',ext:sound?'m4a':'mp4',vcodec:sound?'none':picture[1],acodec:sound?sound[1]:picture[2]||'none',height:Number(f.height)||undefined,width:Number(f.width)||undefined,fps:Number(f.fps)||30,filesize:Number.isSafeInteger(bytes)&&bytes>0?bytes:undefined,abr:sound?Number(f.bitrate)/1000:undefined,tbr:Number(f.bitrate)/1000});
 }
 const data={id,duration,formats:mapped};
 try{return kind==='audio'?resolver.chooseAudio(data,id):resolver.chooseAV(data,id,Math.min(720,resolver.qualityLimit(quality)));}
 catch(e){throw failure('DIRECT_FORMAT_UNAVAILABLE','Direct source: compatible format unavailable');}
}
function start(id,kind,o){
 if(!ID.test(id)||!['audio','av'].includes(kind)||!o||typeof o.allowed!=='function'||o.allowed()!==true)throw Error('direct-source-unavailable');
 const stage=kind==='audio'?'AUDIO_SOURCE':'VIDEO_SOURCE';
 const log=(code,level)=>{if(o.log)try{o.log(stage,code,level||'INFO');}catch(e){}};
 let closed=false;
 const active=()=>!closed&&o.allowed()===true;
 log('LOCAL_DIRECT_START');
 const h=net.fetchBytes({url:web.watchUrl(id),mime:['text/html'],limit:4*1024*1024,timeout:14000,allowed:active,transport:o.transport});
 const promise=h.promise.then(b=>{if(!active())throw Error('authorization-lost');const result=select(b.toString('utf8'),id,kind,o.quality);log('LOCAL_DIRECT_READY');return result;},e=>{log('LOCAL_DIRECT_HTTP_FAILED','ERROR');throw e;});
 return {promise,cancel:()=>{closed=true;h.cancel();}};
}
module.exports={select,start};
