'use strict';
// Repackage ordinary, authorized independent tracks, without a complete file.
// Local-only, single reader, no upstream authentication or identity changes.
// A fragmented MP4 stream is not seekable until a future indexed source exists.
const fs=require('fs'),path=require('path'),http=require('http'),cp=require('child_process'),crypto=require('crypto');
const relay=require('./media-relay'),page=require('./browser-media-page');
function start(o){
 if(!o||typeof o.allowed!=='function'||o.allowed()!==true||typeof o.ffmpeg!=='string'||!path.isAbsolute(o.ffmpeg))throw Error('adaptive-runtime-unavailable');
 const source=o.source;
 if(!source||source.url===source.audioUrl||typeof source.audioUrl!=='string'||['h264','vp9','av1'].indexOf(source.codec)<0||['mp4','webm'].indexOf(source.container)<0)throw Error('adaptive-source-invalid');
 fs.accessSync(o.ffmpeg,fs.constants.X_OK);
 const token='/'+crypto.randomBytes(24).toString('hex'),sockets=new Set();let video,audio,server,child=null,used=false,closed=false,timer,reason='adaptive-stopped',rejectReady,finish;
 const done=new Promise(r=>{finish=r;});
 const allowed=()=>{try{return !closed&&o.allowed()===true;}catch(e){return false;}};
 function transferFailure(){const a=audio&&audio.failure(),v=video&&video.failure();return a?'audio-'+a:v?'video-'+v:null;}
 function stop(r){
  if(closed)return;closed=true;reason=r||reason;clearInterval(timer);
  if(rejectReady){rejectReady(Error(reason));rejectReady=null;}
  if(child)try{child.kill('SIGKILL');}catch(e){}
  if(video)video.stop();if(audio)audio.stop();
  sockets.forEach(s=>s.destroy());if(server)server.close();
  if(!child)finish({reason:reason});
 }
 const ready=new Promise((yes,no)=>{
  rejectReady=no;
  try{
   video=relay.start({url:source.url,allowed:allowed,transport:o.transport,userAgent:source.userAgent});
   video.ready.catch(()=>{});
   audio=relay.start({url:source.audioUrl,allowed:allowed,transport:o.transport,userAgent:source.audioUserAgent});
   audio.ready.catch(()=>{});
   Promise.all([video.ready,audio.ready]).then(urls=>{
    if(!allowed())throw Error('adaptive-cancelled');
    server=http.createServer((q,s)=>{
     if(!allowed()||q.method!=='GET'){s.writeHead(403);s.end();return;}
     if(q.url==='/player'+token||q.url===token+'/player.js'){
      const html=q.url==='/player'+token;
      s.writeHead(200,{'Content-Type':html?'text/html; charset=utf-8':'application/javascript; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; media-src 'self'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff'});
      s.end(html?page.html(token,token+'/player.js'):page.javascript);return;
     }
     if(q.url!==token||used){s.writeHead(404);s.end();return;}
     if(q.headers.range!==undefined&&q.headers.range!=='bytes=0-'){s.writeHead(416);s.end();return;}
     used=true;
     const demux=source.container==='webm'?'matroska':'mov';
     try{
      child=cp.spawn(o.ffmpeg,['-nostdin','-hide_banner','-loglevel','error','-protocol_whitelist','http,tcp','-rw_timeout','30000000','-f',demux,'-i',urls[0],'-rw_timeout','30000000','-f','mov','-i',urls[1],'-map','0:v:0','-map','1:a:0','-sn','-dn','-c','copy','-movflags','+frag_keyframe+empty_moov+default_base_moof','-frag_duration','500000','-flush_packets','1','-f','mp4','pipe:1'],{stdio:['ignore','pipe','pipe']});
      const p=child;let sent=false;
      p.stderr.on('data',()=>{});
      p.stdout.on('error',()=>stop('adaptive-output-error'));
      p.stdout.once('data',b=>{
       if(!allowed()){stop('adaptive-cancelled');return;}
       sent=true;s.writeHead(200,{'Content-Type':'video/mp4','Cache-Control':'no-store','Accept-Ranges':'none','Connection':'close'});
       p.stdout.pause();
       if(s.write(b)){p.stdout.pipe(s,{end:false});p.stdout.resume();}
       else s.once('drain',()=>{if(allowed()){p.stdout.pipe(s,{end:false});p.stdout.resume();}});
      });
      p.once('error',()=>{if(!s.headersSent)s.writeHead(502);s.end();stop('adaptive-start-failed');});
      p.once('close',code=>{
       child=null;
       if(closed){finish({reason:reason});return;}
       if(code!==0||!sent){if(!s.headersSent)s.writeHead(502);s.destroy();stop(transferFailure()||'adaptive-remux-failed');return;}
       s.end(); // Keep page/session alive until the browser has played the tail.
       video.stop();audio.stop();
      });
      s.on('close',()=>{if(child)stop('adaptive-reader-closed');});
     }catch(e){if(!s.headersSent)s.writeHead(502);s.end();stop('adaptive-start-failed');}
    });
    server.on('connection',s=>{sockets.add(s);s.on('close',()=>sockets.delete(s));s.on('error',()=>s.destroy());if(!allowed()||sockets.size>6)s.destroy();});
    server.once('error',()=>stop('adaptive-listen-failed'));
    server.listen(0,'127.0.0.1',()=>{if(!allowed()){stop('adaptive-cancelled');return;}rejectReady=null;yes('http://127.0.0.1:'+server.address().port+'/player'+token);});
   }).catch(()=>stop('adaptive-source-unavailable'));
  }catch(e){stop('adaptive-source-unavailable');}
 });
 if(!closed)timer=setInterval(()=>{if(!allowed())stop('adaptive-cancelled');else if(transferFailure())stop(transferFailure());},100);
 return {ready:ready,stop:stop,done:done,failure:transferFailure};
}
module.exports={start:start};
