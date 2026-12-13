'use strict';
// A single transient next-track cache. No second decoder or BMW audio route.
// Uses the same authorized resolver/HTTPS transfer as normal playback.
const fs=require('fs'),path=require('path'),os=require('os'),MAX=8*1024*1024,TTL=60000;
function create(o){
 let job=null;
 const clock=o.now||Date.now;
 const trace=(code,level)=>{if(o.log)try{o.log(code,level||'INFO');}catch(e){}};
 function key(item,kind,opts){return [item.id,kind,String(opts.quality||'auto'),opts.preferMuxed===true,opts.streamEngine||'current'].join(':');}
 function cancel(){const j=job;job=null;if(!j)return;j.cancelled=true;if(j.req)try{j.req.cancel();}catch(e){}if(j.transfer)try{j.transfer.cancel();}catch(e){}if(j.timer)clearTimeout(j.timer);if(j.source&&j.source.sabrLive){const p=require('./sabr-direct-live').port(j.source);if(p)p.session.stop();}j.source=null;j.audio=null;}
 function prepare(item,kind,opts){
  if(!item||item.localProbe||!['audio','video'].includes(kind)||opts.preferMuxed||typeof opts.allowed!=='function'||!opts.allowed())return;
  const k=key(item,kind,opts);if(job&&job.key===k)return;cancel();
  const j={key:k,cancelled:false,source:null,audio:null,created:clock(),req:null,transfer:null,timer:null};job=j;
  const allowed=()=>job===j&&!j.cancelled&&opts.allowed()===true&&clock()-j.created<TTL;
  j.timer=setTimeout(()=>{if(job===j)cancel();},TTL);if(j.timer.unref)j.timer.unref();
  (async()=>{let dir,file;try{
   trace('NEXT_PREBUFFER_START');
   j.req=o.resolve(item,kind,opts,allowed);const source=await j.req.promise;j.req=null;
   if(!allowed()||!source||source.id!==item.id||source.muxed===true||!Number.isFinite(source.duration)||source.duration<=0){if(source&&source.sabrLive){const p=require('./sabr-direct-live').port(source);if(p)p.session.stop();}return;}
   j.source=source;trace('NEXT_SOURCE_READY');
   if(source.sabrLive===true){trace('NEXT_SABR_WARMING');return;}
   // Only download a bounded, known-size clear AAC source. Unknown sizes
   // use metadata warming alone and the normal transfer on selection.
   if(!Number.isSafeInteger(source.bytes)||source.bytes<1||source.bytes>MAX)return;
   dir=fs.mkdtempSync(path.join(o.root||os.tmpdir(),'mtube-next-'));file=path.join(dir,'next.m4a');
   j.transfer=o.transfer({url:source.audioUrl,file,bytes:source.bytes,userAgent:source.audioUserAgent||source.userAgent,allowed,client:'node'});
   await j.transfer.promise;j.transfer=null;if(!allowed())return;
   const stat=fs.statSync(file);if(stat.size!==source.bytes||stat.size>MAX)return;
   const info=o.validate(file);if(!info||!Number.isFinite(info.seconds)||Math.abs(info.seconds-source.duration)>Math.max(1.5,source.duration*.02))return;
   j.audio=fs.readFileSync(file);trace('NEXT_AUDIO_READY');
  }catch(e){if(allowed())trace('NEXT_PREBUFFER_UNAVAILABLE','INFO');}
  finally{j.req=null;j.transfer=null;if(file)try{fs.unlinkSync(file);}catch(e){}if(dir)try{fs.rmdirSync(dir);}catch(e){}}})();
 }
 function take(item,kind,opts){
  const j=job;if(!j||j.key!==key(item,kind,opts)||clock()-j.created>=TTL||!j.source)return null;
  if(j.source.sabrLive===true){const p=require('./sabr-direct-live').port(j.source);if(!p||!p.reserve()){cancel();return null;}const source=j.source;job=null;clearTimeout(j.timer);j.source=null;trace('NEXT_SABR_REUSED');return source;}
  // A warmed URL is never used beyond its declared expiry, when present.
  try{for(const u of [j.source.url,j.source.audioUrl].filter(Boolean)){const expiry=Number(new (require('url').URL)(u).searchParams.get('expire'));if(expiry>0&&expiry*1000<=clock()+5000){cancel();return null;}}}catch(e){cancel();return null;}
  const source=Object.assign({},j.source,j.audio?{preparedAudio:j.audio}:{});trace(j.audio?'NEXT_AUDIO_REUSED':'NEXT_SOURCE_REUSED');cancel();return source;
 }
 return {prepare,take,cancel};
}
module.exports={create,MAX,TTL};
