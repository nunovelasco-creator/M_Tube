'use strict';
// Desktop test only. Real H.264/AAC and the shipped decoder; no MGU renderer or vehicle connection.
const assert=require('assert'),path=require('path'),fs=require('fs'),os=require('os'),cp=require('child_process');
const stream=require('stream'),EventEmitter=require('events');
const av=require(path.resolve('dist/tubehaus_mgu_check/source/javascript/av-session.js'));
const root=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-av-desktop-')), file=path.join(root,'sample.mp4');
async function run(){
 cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=320x180:rate=25','-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t','2','-c:v','libx264','-c:a','aac','-movflags','+faststart',file]);
 const fixture=fs.readFileSync(file);
 let draws=0,opens=0,ready=0,gate=true,served=0,signalResolve;
 const firstAdvance=new Promise(r=>{signalResolve=r;});
 const registered=new Map();
 let pos=0,playerDone;
 const transport={get:(opts,receive)=>{
  const req=new EventEmitter();req.setTimeout=()=>{};req.destroy=()=>{};
  process.nextTick(()=>{
   const value=opts.headers.Range,start=value?Number(value.slice(6).split('-')[0]):0;
   const body=fixture.slice(start),res=new stream.PassThrough();
   res.statusCode=value?206:200;res.headers={'content-type':'video/mp4','content-length':String(body.length)};
   if(value)res.headers['content-range']='bytes '+start+'-'+(fixture.length-1)+'/'+fixture.length;
   served+=body.length;receive(res);res.end(body);res.once('end',()=>req.emit('close'));
  });
  return req;
 }};
 const session=av.start({root,shmRoot:root,ffmpeg:path.resolve('native/tubehaus-player/tubehaus-ffmpeg'),
  allowed:()=>gate,blockedReason:()=>gate?'':'display-no-longer-available',transport,
  resolve:()=>({promise:Promise.resolve({url:'https://test.googlevideo.com/videoplayback?track=picture',audioUrl:'https://test.googlevideo.com/videoplayback?track=sound',height:360,fps:25,container:'mp4',codec:'h264'}),cancel:()=>{}}),
  record:{videoById:registered,setVideo(id,p,w,h){registered.set(id,p);ready++;assert.strictEqual(w,640);assert.strictEqual(h,360);}},
  redraw:()=>{
   if(!registered.size)return;
   const p=Array.from(registered.values())[0];
   let header;try{const fd=fs.openSync(p,'r');try{header=Buffer.alloc(64);fs.readSync(fd,header,0,64,0);}finally{fs.closeSync(fd);}}catch(e){return;}
   if(header.readUInt32LE(16)>1)signalResolve();
  },
  openAudio(opts){opens++;assert.strictEqual(ready,1,'first rendered frame precedes audio focus');assert(opts.audioOnly(opts.file));assert(fs.statSync(opts.file).size>500);
   return {done:new Promise(r=>{playerDone=r;}),stop:r=>playerDone({reason:r}),position:()=>pos};}
 });
 const start=Date.now();
 try {
  while(!opens&&Date.now()-start<5000)await new Promise(r=>setTimeout(r,25));
  assert.strictEqual(opens,1,'audio pipeline did not open');
  assert(session.draw({video:()=>{draws++;}},{x:0,y:0,w:640,h:360}));
  pos=.2;
  let timeout;try{await Promise.race([firstAdvance,new Promise((_,no)=>{timeout=setTimeout(()=>no(Error('video did not advance')),3000);})]);}finally{clearTimeout(timeout);}
  assert.strictEqual(draws,1);assert(served>=fixture.length*2);
  gate=false;
  assert.deepStrictEqual(await session.done,{reason:'display-no-longer-available'});
  assert.strictEqual(registered.size,0);
  assert(!session.draw({video:()=>{throw Error('draw after gate withdrawn');}},{x:0,y:0,w:640,h:360}));
  console.log('Real H.264/AAC to TubeHaus: '+served+' bytes relayed, first image then audio handoff, picture advances, no output after gate withdrawal.');
 }finally{session.stop('test-end');await session.done;}
}
run().catch(e=>{console.error(e);process.exitCode=1;}).then(()=>{
 try{fs.unlinkSync(file);}catch(e){}try{fs.rmdirSync(root);}catch(e){}
});
