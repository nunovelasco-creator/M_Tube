'use strict';
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),cp=require('child_process'),http=require('http'),E=require('events');
const cache=require('../dist/m_tube/source/javascript/muxed-local-cache'),aac=require('../dist/m_tube/source/javascript/aac-file');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-mux-test-'));
function get(url,range){return new Promise((yes,no)=>{const q=http.get(url,{headers:range?{Range:range}:{}},r=>{const chunks=[];r.on('data',b=>chunks.push(b));r.on('end',()=>yes({status:r.statusCode,body:Buffer.concat(chunks)}));r.on('error',no);});q.on('error',no);});}
(async()=>{try{
 const original=path.join(root,'fixture.mp4');
 cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','color=blue:s=320x180:r=15:d=5','-f','lavfi','-i','sine=frequency=440:duration=5','-c:v','libx264','-c:a','aac','-movflags','+faststart','-shortest',original]);
 const bytes=fs.readFileSync(original);let requests=0,logs=[];
 const transport={get(o,cb){requests++;assert(o.rejectUnauthorized);assert.equal(o.headers.Accept,'video/mp4');const q=new E();q.destroy=()=>{};process.nextTick(()=>{const r=new E();r.statusCode=200;r.headers={'content-type':'video/mp4','content-length':String(bytes.length)};r.destroy=()=>{};r.pause=()=>{};r.resume=()=>{};cb(r);r.emit('data',bytes);r.emit('end');});return q;}};
 const h=cache.start({root,url:'https://fixture.googlevideo.com/videoplayback',bytes:bytes.length,allowed:()=>true,transport,log:c=>logs.push(c)});
 try{
  const url=await h.ready;
  const full=await get(url),part=await get(url,'bytes=12-99');assert.equal(full.status,200);assert(full.body.equals(bytes));assert.equal(part.status,206);assert(part.body.equals(bytes.slice(12,100)));
  assert.equal((await get(url,'bytes=99999999-')).status,416);
  // Real FFmpeg reads the cached muxed stream and extracts AAC; another
  // consumer reads video independently, still only one upstream request.
  const extracted=path.join(root,'extracted.m4a');
  await new Promise((yes,no)=>cp.execFile('ffmpeg',['-v','error','-i',url,'-map','0:a:0','-c:a','copy','-movflags','+faststart',extracted],e=>e?no(e):yes()));
  assert(aac.infoFile(extracted).seconds>4);
  await new Promise((yes,no)=>cp.execFile('ffmpeg',['-v','error','-i',url,'-map','0:v:0','-f','null','-'],e=>e?no(e):yes()));
  assert.equal(requests,1);assert(logs.includes('MUXED_TRANSFER_DONE'));assert(logs.some(c=>/^MUXED_RATE_KBPS_/.test(c)));
  console.log('Combined MP4: one upstream request, exact cached ranges, real AAC extraction and video decoding.');
 }finally{await h.stop();}
 assert(!fs.readdirSync(root).some(n=>n.startsWith('mtube-mux-')));
 }finally{fs.rmSync(root,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
