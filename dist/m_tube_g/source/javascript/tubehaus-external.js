'use strict';
// A user-configured HTTPS TubeHaus instance. No implicit public servers,
// credential forwarding, redirects, or provider identity switching.
const URL=require('url').URL,net=require('./online-audio'),direct=require('./tubehaus-direct-engine');
const ID=/^[A-Za-z0-9_-]{11}$/,media=require('./tubehaus-server-media');
function validOrigin(v){try{if(typeof v!=='string'||v.length>250)return false;const u=new URL(v);return u.protocol==='https:'&&!!u.hostname&&!u.username&&!u.password&&!u.search&&!u.hash&&(u.pathname==='/'||u.pathname==='')&&u.origin===v.replace(/\/$/,'');}catch(e){return false;}}
function trace(o,code,level){if(typeof o.log==='function')try{o.log('TUBEHAUS_SERVER',code,level||'INFO');}catch(e){}}
function failure(o,code){trace(o,code,'ERROR');return Object.assign(Error(code),{code,mediaResponse:true});}
function request(o,path){if(!validOrigin(o.server))throw Error('tubehaus-server-not-configured');return (o.fetch||require('./tubehaus-host').request)({server:o.server,url:o.server.replace(/\/$/,'')+path,mime:['application/json'],limit:4*1024*1024,timeout:12000,allowed:o.allowed,transport:o.transport,tubehausServer:true});}
function json(h,convert,o){return {cancel:h.cancel,promise:h.promise.then(b=>{let d;try{d=JSON.parse(b.toString('utf8'));}catch(e){throw failure(o,'tubehaus-server-response-invalid');}return convert(d);},e=>{if(!o.allowed())throw failure(o,'tubehaus-cancelled');const c=e&&e.code;if(c==='HTTP_401')throw failure(o,'tubehaus-server-auth-required');throw failure(o,typeof c==='string'&&/^HTTP_[1-5][0-9]{2}$/.test(c)?'tubehaus-server-http-'+c.slice(5):'tubehaus-server-network-error');})};}
function health(o){return json(request(o,'/api/p/health'),d=>{if(!d||typeof d!=='object'||Array.isArray(d)||d.error)throw failure(o,'tubehaus-server-health-invalid');trace(o,'SERVER_HEALTH_OK');return true;},o);}
function search(q,o){const p='/api/v1/search?q='+encodeURIComponent(String(q).slice(0,120))+'&type=video';return json(request(o,p),d=>{if(!Array.isArray(d))throw Error('tubehaus-server-search-invalid');return d.filter(v=>v&&ID.test(v.videoId)&&v.title&&v.type==='video').slice(0,40).map(v=>({id:v.videoId,title:String(v.title).slice(0,110),author:String(v.author||'').slice(0,70),authorId:v.authorId||'',seconds:Number(v.lengthSeconds)||0,provider:'tubehaus-server'}));},o);}
function start(id,kind,o){if(!ID.test(id)||!['audio','av'].includes(kind))throw Error('tubehaus-invalid-id');trace(o,'SERVER_REQUEST');return json(request(o,'/api/v1/videos/'+id),d=>{
 if(!d||Array.isArray(d)||typeof d!=='object')throw failure(o,'tubehaus-server-response-invalid');
 if(d.playabilityStatus&&d.playabilityStatus.status!=='OK'||d.error||d.videoId!==id||d.liveNow||d.isUpcoming||d.isLive||d.isPrivate||d.isFamilyFriendly===false||d.paid||d.premium||d.hasDrm||d.drmFamilies||d.licenseInfos)throw failure(o,'tubehaus-server-playback-denied');
 media.configure(new URL(o.server).origin);
 const formats=(Array.isArray(d.adaptiveFormats)?d.adaptiveFormats:[]).filter(f=>f&&f.url&&!f.signatureCipher&&!f.cipher&&!f.drmFamilies&&!f.licenseInfos&&!f.hasDrm).map(f=>{const type=String(f.type||f.mimeType||'');const mime=type.split(';')[0],codec=/codecs="([^"]+)"/.exec(type),height=Number(f.height)||Number(String(f.resolution||'').replace(/p.*$/,''))||0;let url=f.url;let isSabr=false;try{isSabr=new URL(url,o.server).pathname==='/companion/sabr';if(isSabr!==!!o.sabrTransport)return null;url=media.register(url,new URL(o.server).origin,{id,itag:f.itag});}catch(e){if(isSabr||o.sabrTransport)return null;}return {url,mime,codecs:codec?codec[1]:String(f.encoding||''),width:Number(f.width)||0,height,fps:Number(f.fps)||30,bitrate:Number(f.bitrate)||0,contentLength:Number(f.clen||f.contentLength)||0};}).filter(Boolean);
 // Only clear direct URLs and exact registered companion URLs are admitted.
 trace(o,'SERVER_FORMATS_'+Math.min(999,formats.length));
 try{const source=direct.select({id,lengthSec:Number(d.lengthSeconds),video:formats.filter(f=>['video/mp4','video/webm'].includes(f.mime)),audio:formats.filter(f=>f.mime==='audio/mp4')},id,kind,o.quality,o.maxQuality,o);trace(o,'SERVER_SOURCE_READY');return source;}
 catch(e){throw failure(o,'tubehaus-server-format-unavailable');}
 },o);}
module.exports={validOrigin,health,search,start};
