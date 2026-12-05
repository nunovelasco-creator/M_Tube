/* QuickJS only: read public playback metadata as data. Never execute page scripts. */
'use strict';
const input=JSON.parse(std.in.readAsString());
const source=input.html, id=input.id;
const key=/(?:\bvar\s+ytInitialPlayerResponse|\bytInitialPlayerResponse)\s*=\s*(\{)/.exec(source);
let value=null, result={kind:'metadata-missing'};
if(key){
 const from=key.index+key[0].length-1;
 let depth=0,quote=false,escaped=false;
 for(let i=from;i<source.length&&i-from<1024*1024;i++){
  const c=source[i];
  if(quote){
   if(escaped)escaped=false;
   else if(c==='\\')escaped=true;
   else if(c==='"')quote=false;
  }else if(c==='"')quote=true;
  else if(c==='{')depth++;
  else if(c==='}'&&--depth===0){
   try{value=JSON.parse(source.slice(from,i+1));}catch(e){}
   break;
  }
 }
}
if(value){
 if(!value.videoDetails||value.videoDetails.videoId!==id)result={kind:'different-video'};
 else if(!value.playabilityStatus||value.playabilityStatus.status!=='OK')result={kind:'not-publicly-playable'};
 else{
  const d=value.streamingData||{};
  const all=(Array.isArray(d.formats)?d.formats:[]).concat(Array.isArray(d.adaptiveFormats)?d.adaptiveFormats:[]);
  const isDirect=f=>f&&typeof f.url==='string'&&/^https:\/\/[a-z\d-]+\.googlevideo\.com\/videoplayback[?]/i.test(f.url);
  const links=all.filter(isDirect);
  const mime=f=>typeof f.mimeType==='string'?f.mimeType:'';
  const picture=f=>/^video\/(mp4|webm)\b/i.test(mime(f))&&/\b(avc1|h264|vp09|vp9|av01|av1)\b/i.test(mime(f));
  const sound=f=>/^audio\/mp4\b/i.test(mime(f))&&/\bmp4a\b/i.test(mime(f));
  const combined=f=>/^video\/mp4\b/i.test(mime(f))&&/\b(avc1|h264)\b/i.test(mime(f))&&/\bmp4a\b/i.test(mime(f));
  const complete=links.some(combined)||(links.some(picture)&&links.some(sound));
  const segmented=typeof d.serverAbrStreamingUrl==='string';
  result={kind:complete?'direct-metadata':segmented?'segmented-metadata':links.length?'direct-metadata':'no-direct-format',
   formats:Math.min(all.length,1000)};
 }
}
print(JSON.stringify(result));
