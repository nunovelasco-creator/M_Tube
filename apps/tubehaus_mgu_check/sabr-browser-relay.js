'use strict';
// Private loopback MSE page. Consumes an existing authorized session only.
const http=require('http'),crypto=require('crypto'),page=require('./browser-media-page'),mse=require('./sabr-mse-page');
function start(o){
 const src=o.source;
 if(!src||src.kind!=='sabr-continuous'||typeof src.next!=='function'||typeof src.stop!=='function'||!src.mime||
 !/^video\/mp4;\s*codecs="avc1\.[0-9a-f]+"$/i.test(src.mime.video)||!/^audio\/mp4;\s*codecs="mp4a\.40\.(?:2|5|29)"$/.test(src.mime.audio)||!Number.isSafeInteger(src.sabrDuration)||src.sabrDuration<1||src.sabrDuration>604800)throw Error('SABR MSE source unavailable');
 const token='/'+crypto.randomBytes(24).toString('hex'),sockets=new Set();let server,watch,closed=false,busy=false,finish,rejectReady;
 const allowed=()=>{try{return !closed&&o.allowed()===true;}catch(e){return false;}};
 const done=new Promise(r=>{finish=r;});
 function stop(reason){if(closed)return;closed=true;clearInterval(watch);if(rejectReady)rejectReady(Error(reason||'SABR relay closed'));try{src.stop();}catch(e){}for(const s of sockets)s.destroy();if(server)server.close();finish({reason:reason||'stopped'});}
 const js=page.javascript+'\n'+mse.replace('VIDEO_MIME',JSON.stringify(src.mime.video)).replace('AUDIO_MIME',JSON.stringify(src.mime.audio)).replace('MEDIA_DURATION',String(src.sabrDuration)).replace('NEXT_PATH',JSON.stringify(token+'/next'));
 const ready=new Promise((yes,no)=>{
  rejectReady=no;
  server=http.createServer(async(q,s)=>{
   if(!allowed()||q.method!=='GET'){s.writeHead(403);s.end();return;}
   if(q.url==='/player'+token||q.url===token+'/player.js'){
    const html=q.url==='/player'+token;
    s.writeHead(200,{'Content-Type':html?'text/html; charset=utf-8':'application/javascript; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src 'self'; media-src blob:; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff'});
    s.end(html?'<!doctype html><meta charset="utf-8"><title>TubeHaus</title><video id="tubehaus-media" playsinline preload="auto"></video><script src="'+token+'/player.js"></script>':js);return;
   }
   if(q.url!==token+'/next'||busy){s.writeHead(403);s.end();return;}
   busy=true;
   try{
    const window=await src.next();if(!allowed())return;
    if(window===null){s.writeHead(204);s.end();return;}
    const h=Buffer.alloc(12);h.writeUInt32BE(window.video.length,0);h.writeUInt32BE(window.audio.length,4);h.writeUInt32BE(window.bufferedMs,8);
    const data=Buffer.concat([h,window.video,window.audio]);
    s.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':String(data.length),'Cache-Control':'no-store'});s.end(data);
   }catch(e){if(!closed)stop(String(e&&e.message||'SABR window failed').slice(0,120));}finally{busy=false;}
  });
  server.on('connection',s=>{sockets.add(s);s.on('close',()=>sockets.delete(s));s.on('error',()=>s.destroy());if(!allowed()||sockets.size>6)s.destroy();});
  server.once('error',e=>stop('SABR loopback unavailable'));
  server.listen(0,'127.0.0.1',()=>{if(!allowed()){stop('SABR relay closed');return;}rejectReady=null;yes('http://127.0.0.1:'+server.address().port+'/player'+token);});
  watch=setInterval(()=>{if(!allowed())stop('SABR session closed');},100);
 });
 return {ready:ready,stop:stop,done:done};
}
module.exports={start:start};
