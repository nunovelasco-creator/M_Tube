'use strict';
const fs=require('fs');
const path=require('path');
const URL=require('url').URL;
const LIMIT=256*1024;
function httpsUrl(v){if(typeof v!=='string'||v.length>2048)throw Error('Invalid media URL');const u=new URL(v);if(u.protocol!=='https:'||u.username||u.password||u.hash)throw Error('HTTPS required');return u.href;}
// Explicitly supplied, authorized media sources only. Catalog metadata cannot grant a stream URL.
function readSources(dir){
 const file=path.join(dir,'authorized-media.json');
 let raw;
 try{if(fs.statSync(file).size>LIMIT)throw Error('Media source file too large');raw=JSON.parse(fs.readFileSync(file,'utf8'));}
 catch(e){if(e.code==='ENOENT')return [];throw e;}
 if(!raw||raw.schema!==1||!Array.isArray(raw.items)||raw.items.length>200)throw Error('Invalid media source catalog');
 const seen=new Set();
 return raw.items.map(v=>{
  if(!v||typeof v.id!=='string'||!/^[A-Za-z0-9_-]{11}$/.test(v.id)||seen.has(v.id)||typeof v.title!=='string'||!v.title.trim())throw Error('Invalid or duplicate media item');
  seen.add(v.id);
  let video=null,audio=null,audioUrl=null,videoFormat='mp4';
  if(v.audioUrl!==undefined){audioUrl=httpsUrl(v.audioUrl);audio=audioUrl;}
  if(v.videoTs!==undefined){if(v.video!==undefined||!audioUrl)throw Error('Portable clip requires paired audioUrl');video=httpsUrl(v.videoTs);videoFormat='ts';}
  if(v.video!==undefined){
   if(typeof v.video!=='string'||v.video.length>2048)throw Error('Invalid media URL');
   const u=new URL(v.video);
   if(u.protocol!=='https:'||u.username||u.password||u.hash)throw Error('HTTPS video URL required');
   video=u.href;
  }
  if(v.audio!==undefined){
   if(audioUrl)throw Error('Ambiguous audio source');
   if(typeof v.audio!=='string'||!(/^[A-Za-z0-9_-]{1,100}\.(mp3|m4a|flac|wav|ogg)$/i.test(v.audio)))throw Error('Invalid audio filename');
   audio=v.audio;
  }
  if(!video&&!audio)throw Error('No media source');
  return {id:v.id,title:v.title.slice(0,110),author:typeof v.author==='string'?v.author.slice(0,70):'',seconds:Number.isFinite(v.seconds)?Math.max(0,Math.min(v.seconds,864000)):0,video:video,audio:audio,audioUrl:audioUrl,videoFormat:videoFormat};
 });
}
module.exports={readSources:readSources};
