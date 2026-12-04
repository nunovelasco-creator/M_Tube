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
  const direct=all.some(f=>f&&typeof f.url==='string'&&/^https:\/\/[a-z\d-]+\.googlevideo\.com\/videoplayback[?]/i.test(f.url));
  result={kind:direct?'direct-metadata':typeof d.serverAbrStreamingUrl==='string'?'segmented-metadata':'no-direct-format',
   formats:Math.min(all.length,1000)};
 }
}
print(JSON.stringify(result));
