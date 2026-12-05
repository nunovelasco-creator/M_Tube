'use strict';
// Genuine sandboxed Chromium; generated H.264/AAC; no YouTube or BMW required.
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),http=require('http'),cp=require('child_process');
const engine=require('../../apps/tubehaus_mgu_check/browser-engine');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-browser-'));
const fixture=path.join(root,'media.mp4');
cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=480x270:rate=25','-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t','16','-c:v','libx264','-preset','ultrafast','-g','25','-pix_fmt','yuv420p','-c:a','aac','-b:a','96k','-movflags','frag_keyframe+empty_moov+default_base_moof','-f','mp4',fixture]);
const data=fs.readFileSync(fixture),timers=new Set(),sockets=new Set();let sent=0,complete=false,permit=true,session;
const server=http.createServer((q,s)=>{
 if(q.url==='/player'){s.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; media-src 'self'; style-src 'unsafe-inline'"});return s.end('<!doctype html><meta charset=utf-8><style>body{margin:0;background:#000}video{width:100vw;height:100vh;object-fit:contain}</style><video id="tubehaus-media" controls preload="auto" src="/media"></video>');}
 if(q.url!=='/media'){s.writeHead(404);return s.end();}
 s.writeHead(200,{'Content-Type':'video/mp4','Content-Length':String(data.length),'Cache-Control':'no-store'});
 let at=0;const chunk=Math.ceil(data.length/100);
 const t=setInterval(()=>{if(at>=data.length){complete=true;s.end();clearInterval(t);timers.delete(t);return;}const end=Math.min(data.length,at+chunk);s.write(data.slice(at,end));at=end;sent=Math.max(sent,at);},120);
 timers.add(t);s.on('close',()=>{clearInterval(t);timers.delete(t);});
});
server.on('connection',s=>{sockets.add(s);s.on('close',()=>sockets.delete(s));});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label){const end=Date.now()+15000;while(Date.now()<end){const v=await fn();if(v)return v;await wait(100);}throw Error(label);}
(async()=>{
 try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const binary=process.env.TUBEHAUS_CHROMIUM||'/usr/bin/google-chrome';
  const o={binary,root,url:'http://127.0.0.1:'+server.address().port+'/player',allowed:()=>permit,diagnostic:line=>process.stderr.write(line)};
  assert.throws(()=>engine.start({...o,url:'https://example.com/player'}),/not-owned/);
  session=engine.start(o);const ready=await session.ready;assert(/Chrome|Chromium/.test(ready.engine));
  await until(async()=>{const x=await session.snapshot();return x&&x.width===480;},'video metadata');
  assert(await session.play());
  const state=await until(async()=>{const s=await session.snapshot();return s&&s.position>.25&&s.frames>2&&s.audioBytes>0&&s;},'real advancing video and AAC decode');
  assert(!complete&&sent<data.length,'playback must start before full download');
  const image=await session.capture();assert(image&&image.length>1000,'real browser image');
  assert(await session.pause());assert((await session.snapshot()).paused);
  assert(await session.play());
  permit=false;assert.deepStrictEqual(await session.done,{reason:'browser-permission-revoked'});
  assert.deepStrictEqual(fs.readdirSync(root),['media.mp4']);
  console.log(ready.engine+': progressive H.264/AAC, '+state.frames+' frames, '+state.audioBytes+' decoded audio bytes, started before full download, JPEG captured, browser closed and private profile removed.');
 }finally{if(session)await session.stop('cleanup');for(const t of timers)clearInterval(t);for(const s of sockets)s.destroy();await new Promise(r=>server.close(r));fs.rmSync(root,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
