'use strict';
// A synthetic segmented source owned by the test. This exercises the actual
// installed Chromium runtime, not YouTube authentication or its SABR wire protocol.
const assert=require('assert'),cp=require('child_process'),fs=require('fs'),os=require('os'),path=require('path'),http=require('http');
const engine=require('../../apps/tubehaus_mgu_check/browser-engine');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-continuous-'));
const file=path.join(root,'fixture.mp4');
const binary=process.env.TUBEHAUS_CHROMIUM;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let browser=null,server=null,served=0,permit=true,release=false,sockets=new Set();
function fragments(data){
 const windows=[];let start=0,at=0;
 while(at<data.length){const n=data.readUInt32BE(at),type=data.toString('ascii',at+4,at+8);assert(n>=8&&at+n<=data.length);if(type==='moof'){if(at>start)windows.push(data.slice(start,at));start=at;}at+=n;}
 if(at>start)windows.push(data.slice(start,at));return windows;
}
async function until(fn,label,ms){const deadline=Date.now()+ms;while(Date.now()<deadline){const v=await fn();if(v)return v;await sleep(100);}throw Error(label);}
(async()=>{
 try{
  cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=480x270:rate=25','-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t','8','-c:v','libx264','-profile:v','baseline','-level','3.0','-preset','ultrafast','-g','25','-keyint_min','25','-sc_threshold','0','-pix_fmt','yuv420p','-c:a','aac','-b:a','96k','-movflags','+frag_keyframe+empty_moov+default_base_moof+skip_trailer','-f','mp4',file]);
  const all=fragments(fs.readFileSync(file));assert(all.length>=7);
  const init=all[0],avcc=init.indexOf(Buffer.from('avcC'));assert(avcc>0);
  const avc='avc1.'+init.slice(avcc+5,avcc+8).toString('hex');
  const mime='video/mp4; codecs="'+avc+', mp4a.40.2"';
  const page='<!doctype html><meta charset=utf-8><video id="tubehaus-media" controls></video><script>const v=document.getElementById("tubehaus-media");const ms=new MediaSource();v.src=URL.createObjectURL(ms);ms.addEventListener("sourceopen",async()=>{try{const sb=ms.addSourceBuffer('+JSON.stringify(mime)+');for(let i=0;i<'+all.length+';i++){if(i>=3)while(v.currentTime<(i-2)*0.7)await new Promise(r=>setTimeout(r,50));const res=await fetch("/segment/"+i);if(!res.ok)throw Error("segment "+res.status);const data=await res.arrayBuffer();await new Promise((ok,no)=>{sb.addEventListener("updateend",ok,{once:true});sb.addEventListener("error",no,{once:true});sb.appendBuffer(data);});}ms.endOfStream();}catch(e){document.title="segment failed";}});</script>';
  server=http.createServer((q,s)=>{
   if(q.url==='/player'){s.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; connect-src 'self'; media-src blob:"});s.end(page);return;}
   const m=/^\/segment\/([0-9]+)$/.exec(q.url||'');
   if(!m||Number(m[1])>=all.length){s.writeHead(404);s.end();return;}
   const i=Number(m[1]);const deliver=()=>{if(s.destroyed||!permit)return;served=Math.max(served,i+1);s.writeHead(200,{'Content-Type':'video/mp4','Content-Length':String(all[i].length),'Cache-Control':'no-store'});s.end(all[i]);};
   if(i>=3&&!release){s.writeHead(503);s.end();return;}deliver();
  });
  server.on('connection',s=>{sockets.add(s);s.on('close',()=>sockets.delete(s));});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  browser=engine.start({binary:binary,installedRuntime:true,root:root,url:'http://127.0.0.1:'+server.address().port+'/player',width:480,height:270,allowed:()=>permit,diagnostic:line=>process.stderr.write(line)});
  const ready=await browser.ready;
  await until(async()=>{const s=await browser.snapshot();return s&&s.width===480;},'initial media metadata',20000);
  assert(await browser.play());
  const first=await until(async()=>{const s=await browser.snapshot();return s&&s.position>0.15&&s.frames>2&&s.audioBytes>0&&s;},'first picture and decoded audio',15000);
  assert(served<=3&&served<all.length,'start before remaining segments');
  release=true;console.log(ready.engine+': first picture and sound at '+first.position.toFixed(2)+'s, '+served+'/'+all.length+' segments delivered.');
  const later=await until(async()=>{const s=await browser.snapshot();return s&&s.position>4&&s.audioBytes>first.audioBytes&&s.frames>first.frames&&s;},'continuous playback beyond startup buffer',20000);
  assert(served>3,'later media windows delivered');console.log('Same browser playback reached '+later.position.toFixed(2)+'s, '+served+'/'+all.length+' segments.');
  const end=await until(async()=>{const s=await browser.snapshot();return s&&s.ended&&s;},'end of complete media',20000);
  assert(served===all.length&&end.position>=7.8);console.log('PASS complete owned segmented video, '+end.frames+' frames, '+end.audioBytes+' decoded audio bytes, no restart.');
 }finally{if(browser)await browser.stop('test-finished');permit=false;for(const s of sockets)s.destroy();if(server)await new Promise(r=>server.close(r));try{fs.unlinkSync(file);fs.rmdirSync(root);}catch(e){}}
})().catch(e=>{console.error(e);process.exitCode=1;});
