'use strict';
// Independent public-web metadata client. Never runs remote JS, impersonates another
// client, solves challenges, or retries a restricted video through a different identity.
const net=require('./online-audio');
const URL=require('url').URL;
const ORIGIN='https://www.youtube.com',ID=/^[A-Za-z0-9_-]{11}$/;
const LIMIT=4*1024*1024;
function clean(v,n){return typeof v==='string'?v.replace(/[\x00-\x1f\x7f]/g,' ').slice(0,n):'';}
function txt(v){if(!v||typeof v!=='object')return '';if(typeof v.simpleText==='string')return v.simpleText;return Array.isArray(v.runs)?v.runs.map(r=>typeof r.text==='string'?r.text:'').join(''):'';}
function jsonAssignment(html,name){
 if(typeof html!=='string'||html.length>LIMIT)throw Error('Invalid public page');
 const markers=['var '+name+' =','var '+name+'=','window["'+name+'"] =','window["'+name+'"]='];
 let i=-1;
 for(const marker of markers){const p=html.indexOf(marker);if(p>=0&&(i<0||p<i))i=p+marker.length;}
 if(i<0)throw Error('Public metadata unavailable');
 while(/\s/.test(html[i]||'')&&i<html.length)i++;
 if(html[i]!=='{')throw Error('Unexpected public metadata');
 const start=i;let depth=0,quote=false,escaped=false;
 for(;i<html.length;i++){
  const c=html[i];
  if(quote){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"')quote=false;continue;}
  if(c==='"'){quote=true;continue;}
  if(c==='{'||c==='['){if(++depth>100)throw Error('Metadata nesting limit');}
  else if(c==='}'||c===']'){if(--depth===0)return JSON.parse(html.slice(start,i+1));}
 }
 throw Error('Incomplete public metadata');
}
function duration(v){
 const a=txt(v).split(':');if(!a.length||a.length>3||a.some(x=>!/^\d{1,4}$/.test(x)))return 0;
 const t=a.reduce((s,x)=>s*60+Number(x),0);return Math.min(t,864000);
}
function parseResults(html){return parseSearchData(jsonAssignment(html,'ytInitialData'));}
const thumbnail=require('./thumbnail-source');
function resultThumbnail(v,id){
 const a=v&&v.thumbnail&&v.thumbnail.thumbnails;
 if(!Array.isArray(a))return null;
 return a.slice(0,12).filter(x=>x&&Number.isFinite(x.width)&&x.width>=120&&x.width<=640).sort((a,b)=>Math.abs(a.width-320)-Math.abs(b.width-320)).map(x=>thumbnail.safeURL(x.url,id)).find(Boolean)||null;
}
function parseSearchData(data){
 const root=data&&data.contents,rows=[],seen=new Set(),stack=[root];let visited=0;
 while(stack.length&&rows.length<40){
  const n=stack.pop();if(!n||typeof n!=='object')continue;if(++visited>60000)throw Error('Metadata traversal limit');
  if(n.videoRenderer){
   const v=n.videoRenderer,id=v.videoId,title=clean(txt(v.title),110),runs=v.ownerText&&v.ownerText.runs,owner=runs&&runs[0],nav=owner&&owner.navigationEndpoint&&owner.navigationEndpoint.browseEndpoint,authorId=nav&&nav.browseId;
   if(ID.test(id)&&title&&!seen.has(id)){seen.add(id);rows.push({id:id,title:title,author:clean(txt(v.ownerText||v.longBylineText),70),authorId:typeof authorId==='string'&&/^UC[A-Za-z0-9_-]{22}$/.test(authorId)?authorId:'',seconds:duration(v.lengthText),provider:'youtube-public',thumbnail:resultThumbnail(v,id)});}
   continue;
  }
  const children=Array.isArray(n)?n:Object.keys(n).map(k=>n[k]);
  for(let i=children.length-1;i>=0;i--)if(children[i]&&typeof children[i]==='object')stack.push(children[i]);
 }
 if(!root)throw Error('Public search unavailable');
 return rows;
}
function searchUrl(query){const q=String(query).trim();if(!q||q.length>120)throw Error('Invalid search');const u=new URL('/results',ORIGIN);u.searchParams.set('search_query',q);return u.href;}
function watchUrl(id){if(typeof id!=='string'||!ID.test(id))throw Error('Invalid video id');const u=new URL('/watch',ORIGIN);u.searchParams.set('v',id);return u.href;}
function getPage(url,allowed,transport){return net.fetchBytes({url:url,mime:['text/html'],limit:LIMIT,allowed:allowed,transport:transport});}
function search(query,allowed,transport,locale,regionOverride){const q=String(query).trim();if(!q||q.length>120)throw Error('Invalid search');
 const lang=typeof locale==='string'&&/^[a-z]{2}(?:-[A-Z]{2})?$/.test(locale)?locale:'en';
 const region=typeof regionOverride==='string'&&/^[A-Z]{2}$/.test(regionOverride)?regionOverride:lang==='pt-PT'?'PT':'US';
 const h=net.fetchBytes({url:ORIGIN+'/youtubei/v1/search?prettyPrint=false',mime:['application/json'],limit:LIMIT,allowed:allowed,transport:transport,body:JSON.stringify({context:{client:{clientName:'WEB',clientVersion:'2.20260708.00.00',hl:lang,gl:region}},query:q})});
 return {cancel:h.cancel,promise:h.promise.then(b=>{let data;try{data=JSON.parse(b.toString('utf8'));}catch(e){throw Object.assign(Error('Invalid search response'),{code:'JSON_PARSE'});}return parseSearchData(data);})};}
function mediaUrl(value){
 if(typeof value!=='string'||value.length>8192)throw Error('No direct public URL');
 const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.hash||u.port||!(/^(?:[a-z0-9-]+\.)+googlevideo\.com$/i.test(u.hostname))||u.pathname!=='/videoplayback')throw Error('Unexpected media origin');
 return u.href;
}
// The public response may advertise an adaptive session rather than file URLs.
// Never forward the session URL to the MP4 downloader or log its query string.
function missingMedia(p,fallback){
 const d=p&&p.streamingData;
 if(d&&typeof d.serverAbrStreamingUrl==='string'){
  try{mediaUrl(d.serverAbrStreamingUrl);return Object.assign(Error('public-adaptive-stream-unsupported'),{code:'PUBLIC_SABR_UNSUPPORTED'});}catch(e){}
 }
 return Error(fallback);
}
function selectAudio(html,id){
 const p=jsonAssignment(html,'ytInitialPlayerResponse');
 if(!p.videoDetails||p.videoDetails.videoId!==id||!p.playabilityStatus||p.playabilityStatus.status!=='OK'||p.videoDetails.isLiveContent===true)throw Error('Public playback unavailable');
 const a=p.streamingData&&Array.isArray(p.streamingData.adaptiveFormats)?p.streamingData.adaptiveFormats:[];
 // Only an already supplied, unencrypted, AAC audio-only URL; no deciphering or fallback identity.
 const candidates=a.filter(f=>f&&typeof f.url==='string'&&!f.signatureCipher&&!f.cipher&&!f.drmFamilies&&!f.licenseInfos&&typeof f.mimeType==='string'&&/^audio\/mp4;\s*codecs="mp4a\.40\.(?:2|5|29)"$/.test(f.mimeType)&&/^\d+$/.test(String(f.contentLength||''))&&Number(f.contentLength)>0&&Number(f.contentLength)<=16*1024*1024);
 candidates.sort((a,b)=>(Number(b.bitrate)||0)-(Number(a.bitrate)||0));
 for(const f of candidates){try{return {id:id,audio:mediaUrl(f.url),audioUrl:mediaUrl(f.url),audioFormat:'m4a',bytes:Number(f.contentLength)};}catch(e){}}
 // Some public watch pages only provide a direct progressive MP4.
 // Keep the existing HTTPS/DRM checks and demux only its AAC track on the host.
 let muxed;
 try{muxed=selectVideo(html,id,720);}catch(e){throw missingMedia(p,'audio-source-unavailable');}
 return {id:id,audio:muxed.url,audioUrl:muxed.url,audioFormat:'mp4',muxed:true};
}
// Prefer a single muxed stream (H.264/AAC) so audio and video share a media timeline.
// Only direct, unencrypted, publicly supplied media URLs are accepted.
function selectVideo(html,id,maxHeight){
 const p=jsonAssignment(html,'ytInitialPlayerResponse');
 if(!p.videoDetails||p.videoDetails.videoId!==id||!p.playabilityStatus||p.playabilityStatus.status!=='OK'||p.videoDetails.isLiveContent===true)throw Error('Public playback unavailable');
 const a=p.streamingData&&p.streamingData.formats;if(!Array.isArray(a))throw missingMedia(p,'Public muxed video unavailable');
 const limit=[360,480,720,1080].indexOf(Number(maxHeight))>=0?Number(maxHeight):720;
 const candidates=a.filter(f=>f&&typeof f.url==='string'&&!f.signatureCipher&&!f.cipher&&!f.drmFamilies&&!f.licenseInfos&&typeof f.mimeType==='string'&&/^video\/mp4;\s*codecs="avc1\.[0-9a-f]+,\s*mp4a\.40\.(?:2|5|29)"$/i.test(f.mimeType)&&Number.isInteger(f.height)&&f.height>=90&&f.height<=limit&&(!f.fps||Number(f.fps)<=30));
 candidates.sort((a,b)=>b.height-a.height||(Number(b.bitrate)||0)-(Number(a.bitrate)||0));
 for(const f of candidates){try{const u=mediaUrl(f.url);return {id:id,url:u,video:u,videoFormat:'mp4',height:f.height,duration:Number(p.videoDetails.lengthSeconds)||0,muxed:true};}catch(e){}}
 throw missingMedia(p,'No compatible unprotected muxed H264/AAC stream');
}
function resolveVideo(id,allowed,transport,maxHeight){const h=getPage(watchUrl(id),allowed,transport);return {cancel:h.cancel,promise:h.promise.then(b=>selectVideo(b.toString('utf8'),id,maxHeight))};}
function resolveAudio(id,allowed,transport){const h=getPage(watchUrl(id),allowed,transport);return {cancel:h.cancel,promise:h.promise.then(b=>selectAudio(b.toString('utf8'),id))};}
module.exports={jsonAssignment:jsonAssignment,parseResults:parseResults,parseSearchData:parseSearchData,searchUrl:searchUrl,watchUrl:watchUrl,search:search,selectAudio:selectAudio,resolveAudio:resolveAudio,selectVideo:selectVideo,resolveVideo:resolveVideo};
