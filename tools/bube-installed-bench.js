'use strict';
// Real app-owned derivative, actual relay, descriptor helper, socket and frame
// ring; only remote media response and physical BMW services are simulated.
const fs=require('fs'),os=require('os'),path=require('path'),assert=require('assert'),cp=require('child_process'),stream=require('stream'),EventEmitter=require('events');
const engine=require('../apps/m_tube/bube-installed-engine'),ring=require('../apps/m_tube/bube-ring-port');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-test-')),clip=path.join(root,'sample.mp4');
const id='DemoVideo01',video='https://test.googlevideo.com/videoplayback?track=video',audio='https://test.googlevideo.com/videoplayback?track=audio';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function run(){
 let h,port,active=true,resolves=0,requests=0,refuse=false;
 cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','testsrc2=size=320x180:rate=25:duration=5','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',clip]);
 const data=fs.readFileSync(clip);
 const transport={get(opts,receive){
  assert(opts.rejectUnauthorized===true);assert.equal(opts.hostname,'test.googlevideo.com');assert.equal(opts.path,'/videoplayback?track=video');requests++;
  const req=new EventEmitter();req.setTimeout=()=>{};req.destroy=()=>{};
  process.nextTick(()=>{
   const res=new stream.PassThrough();
   const range=opts.headers.Range,start=range?Number(range.slice(6).split('-')[0]):0,b=data.slice(start);
   res.statusCode=refuse?403:range?206:200;res.headers={'content-type':'video/mp4','content-length':String(b.length)};
   if(range)res.headers['content-range']='bytes '+start+'-'+(data.length-1)+'/'+data.length;
   receive(res);res.end(refuse?Buffer.alloc(0):b);res.once('end',()=>req.emit('close'));
  });return req;
 }};
 const e=engine.create({bench:true,binary:path.resolve('local-bube-host/m-tube-ytplay'),root,tempRoot:root,shmRoot:root,
  dependencies:{python:cp.execFileSync('which',['python3'],{encoding:'utf8'}).trim(),ffmpeg:cp.execFileSync('which',['ffmpeg'],{encoding:'utf8'}).trim(),qjs:'/usr/bin/true',ydl:clip,ca:clip},transport,
  resolve(media,kind,opts){resolves++;assert.equal(media,id);assert.equal(kind,'av');assert(opts.allowed());return {promise:Promise.resolve({id,url:video,audioUrl:audio,height:180,width:320,fps:25,duration:5}),cancel(){}};}});
 try{
  assert(e.available());h=await e.open({id,allowed:()=>active,quality:720,videoCacheFrames:'36'});assert.equal(h.source.audioUrl,audio);assert.equal(resolves,1);
  assert((await h.command('sound off')).ok);assert((await h.command('play '+id+' 0.000')).ok);
  let s;for(let i=0;i<100;i++){s=await h.command('status');if(s.state==='playing'&&s.frames>2)break;await wait(50);}
  assert(s.state==='playing'&&s.frames>2,JSON.stringify(s));assert.equal(s.id,id);assert.equal(s.dur,5);if(process.env.MTUBE_ADAPTIVE_BENCH==='1'){assert.equal(s.cacheMax,36);assert(s.cacheFrames>=12&&s.cacheFrames<=36);assert(s.buffered>=0&&s.buffered<=36/s.fps+.01);console.log('Player 1.2 real decoder status: '+JSON.stringify({frames:s.frames,dropped:s.dropped,buffered:s.buffered,cacheFrames:s.cacheFrames,cacheMax:s.cacheMax}));}
  const rec={videoById:new Map(),setVideo(i,f){this.videoById.set(i,f);}};
  port=ring.create({file:h.file,record:rec,allowed:()=>active,drop(){}});
  assert(port.draw({video(){}},{x:0,y:0,w:640,h:360}));const p=h.file;
  active=false;assert(!port.draw({video(){}},{x:0,y:0,w:640,h:360}));await h.close();assert(!fs.existsSync(p));h=null;port.close();port=null;
  active=true;refuse=true;const before=requests;h=await e.open({id,allowed:()=>active,quality:360});assert((await h.command('play '+id+' 0.000')).ok);
  for(let i=0;i<100;i++){s=await h.command('status');if(s.state==='error')break;await wait(50);}
  assert.equal(s.state,'error');assert.equal(h.failure(),'media-http-403');assert.equal(requests-before,1);assert.equal(resolves,2);
  await h.close();h=null;assert.deepEqual(fs.readdirSync(root),['sample.mp4']);
  console.log('Installed engine: selected pair, private relay, actual decoder frames, cleanup and HTTP 403 without retry passed.');
 }finally{if(port)port.close();if(h)await h.close();fs.rmSync(root,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
