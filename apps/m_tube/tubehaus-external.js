'use strict';
// A user-configured HTTPS TubeHaus instance. No implicit public servers,
// credential forwarding, redirects, or provider identity switching.
const URL=require('url').URL,net=require('./online-audio'),direct=require('./tubehaus-direct-engine');
const ID=/^[A-Za-z0-9_-]{11}$/,media=require('./tubehaus-server-media');
function validOrigin(v){try{if(typeof v!=='string'||v.length>250)return false;const u=new URL(v);return u.protocol==='https:'&&!!u.hostname&&!u.username&&!u.password&&!u.search&&!u.hash&&(u.pathname==='/'||u.pathname==='')&&u.origin===v.replace(/\/$/,'');}catch(e){return false;}}
function request(o,path){if(!validOrigin(o.server))throw Error('tubehaus-server-not-configured');return (o.fetch||net.fetchBytes)({url:o.server.replace(/\/$/,'')+path,mime:['application/json'],limit:4*1024*1024,timeout:12000,allowed:o.allowed,transport:o.transport,tubehausServer:true});}
function json(h,convert){return {cancel:h.cancel,promise:h.promise.then(b=>convert(JSON.parse(b.toString('utf8'))))};}
function health(o){return json(request(o,'/api/p/health'),d=>{if(!d||typeof d!=='object'||Array.isArray(d)||d.error)throw Error('tubehaus-server-health-invalid');return true;});}
function search(q,o){const p='/api/v1/search?q='+encodeURIComponent(String(q).slice(0,120))+'&type=video';return json(request(o,p),d=>{if(!Array.isArray(d))throw Error('tubehaus-server-search-invalid');return d.filter(v=>v&&ID.test(v.videoId)&&v.title&&v.type==='video').slice(0,40).map(v=>({id:v.videoId,title:String(v.title).slice(0,110),author:String(v.author||'').slice(0,70),authorId:v.authorId||'',seconds:Number(v.lengthSeconds)||0,provider:'tubehaus-server'}));});}
function start(id,kind,o){if(!ID.test(id)||!['audio','av'].includes(kind))throw Error('tubehaus-invalid-id');return json(request(o,'/api/v1/videos/'+id),d=>{
 if(!d||d.error||d.videoId!==id||d.liveNow||d.isUpcoming||d.isLive||d.isPrivate||d.isFamilyFriendly===false||d.paid||d.premium||d.hasDrm)throw Error('tubehaus-server-playback-denied');
 media.configure(new URL(o.server).origin);
 const formats=(Array.isArray(d.adaptiveFormats)?d.adaptiveFormats:[]).filter(f=>f&&f.url&&!f.signatureCipher&&!f.cipher&&!f.drmFamilies&&!f.licenseInfos&&!f.hasDrm).map(f=>{const type=String(f.type||f.mimeType||'');const mime=type.split(';')[0],codec=/codecs="([^"]+)"/.exec(type),height=Number(f.height)||Number(String(f.resolution||'').replace(/p.*$/,''))||0;let url=f.url;let isSabr=false;try{isSabr=new URL(url,o.server).pathname==='/companion/sabr';if(isSabr!==!!o.sabrTransport)return null;url=media.register(url,new URL(o.server).origin,{id,itag:f.itag});}catch(e){if(isSabr||o.sabrTransport)return null;}return {url,mime,codecs:codec?codec[1]:String(f.encoding||''),width:Number(f.width)||0,height,fps:Number(f.fps)||30,bitrate:Number(f.bitrate)||0,contentLength:Number(f.clen||f.contentLength)||0};}).filter(Boolean);
 // Only clear direct URLs and exact registered companion URLs are admitted.
 return direct.select({id,lengthSec:Number(d.lengthSeconds),video:formats.filter(f=>['video/mp4','video/webm'].includes(f.mime)),audio:formats.filter(f=>f.mime==='audio/mp4')},id,kind,o.quality,o.maxQuality,o);
 });}
module.exports={validOrigin,health,search,start};
