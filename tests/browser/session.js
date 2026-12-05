'use strict';
// Real browser A/V to the TubeHaus session and actual shared frame writer.
// The PCM recipient and renderer stand in for the BMW-owned hardware ports.
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),cp=require('child_process'),stream=require('stream'),EventEmitter=require('events');
const appPath='../../apps/tubehaus_mgu_check/';
const {createSession}=require(appPath+'session'),{create}=require(appPath+'id7-video');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-browser-session-')),file=path.join(root,'media.mp4');
cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=480x270:rate=25','-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t','16','-c:v','libx264','-preset','ultrafast','-g','25','-pix_fmt','yuv420p','-c:a','aac','-b:a','96k','-movflags','frag_keyframe+empty_moov+default_base_moof','-f','mp4',file]);
const bytes=fs.readFileSync(file);const spans=[];function coverage(a,b){spans.push([a,b]);spans.sort((x,y)=>x[0]-y[0]);let end=0,total=0;for(const x of spans){if(x[1]>end){total+=x[1]-Math.max(x[0],end);end=x[1];}}return total;}
let served=0,perm=true,routeOpen=false,routeStops=0,pcm=0,nonzero=false,opens=0,resolveCalls=0,draws=0,changed=0;
const record={videoById:new Map(),setVideo(id,p,w,h){assert.equal(w,480);assert.equal(h,270);this.videoById.set(id,p);}};
const gpu={ready:true,native:true,onScreen:true,front:true,info:{frontGate:true,video:true},dropVideo(){}};
const audioPort={verified:true,open(o){
 assert.deepStrictEqual([o.sampleRate,o.channels,o.format],[48000,2,'s16le']);assert(o.allowed());assert.equal(o.metadata.title,'Faixa');
 routeOpen=true;opens++;let end;
 return {done:new Promise(r=>{end=r;}),ownsAudioFocus:()=>routeOpen,write(b){assert(routeOpen);assert(b.length%4===0);pcm+=b.length;nonzero=nonzero||b.some(v=>v!==0);return true;},stop(r){if(routeOpen){routeOpen=false;routeStops++;end({reason:r});}}};
}};
const transport={get(opts,receive){
 assert.equal(opts.hostname,'fixture.googlevideo.com');assert.equal(opts.rejectUnauthorized,true);
 const req=new EventEmitter();let timer,res,closed=false;
 req.destroy=()=>{if(closed)return;closed=true;clearInterval(timer);if(res)res.destroy();req.emit('close');};req.setTimeout=()=>{};
 process.nextTick(()=>{
  if(closed)return;
  const range=opts.headers.Range,parts=range&&range.slice(6).split('-'),start=parts?Number(parts[0]):0;
  const endByte=parts&&parts[1]?Math.min(Number(parts[1]),bytes.length-1):bytes.length-1;
  res=new stream.PassThrough();res.statusCode=start>0||endByte!==bytes.length-1?206:200;res.headers={'content-type':'video/mp4','content-length':String(endByte-start+1)};
  if(res.statusCode===206)res.headers['content-range']='bytes '+start+'-'+endByte+'/'+bytes.length;
  console.log('fixture HTTP range',range||'full',res.statusCode,start,endByte);
  receive(res);let at=start;
  timer=setInterval(()=>{if(closed)return;if(at>endByte){clearInterval(timer);res.end();req.emit('close');return;}const end=Math.min(endByte+1,at+Math.ceil(bytes.length/160));res.write(bytes.slice(at,end));served=coverage(at,end);at=end;},100);
 });
 return req;
}};
const native=create({oemSurface:{verified:true,canPresentVideo:()=>perm},renderer:()=>gpu,visible:()=>perm,audioAllowed:()=>true,root:()=>root,shmRoot:root,record,redraw:()=>{changed++;},
 browser:{verified:true,binary:process.env.TUBEHAUS_CHROMIUM||'/usr/bin/google-chrome',width:480,height:270,audioPort,transport,
  source:(item,allowed)=>{assert(allowed());resolveCalls++;return {promise:Promise.resolve({muxed:true,url:'https://fixture.googlevideo.com/videoplayback'}),cancel(){}};},
  diagnostic:line=>process.stderr.write(line)}});
const session=createSession({nativePresentation:native,openAudio:()=>{throw Error('audio must not restart');}});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label){const end=Date.now()+25000;while(Date.now()<end){if(fn())return;if(session.snapshot().state==='error')throw Error('session: '+session.snapshot().error);await wait(100);}throw Error(label);}
(async()=>{
 try{
  const item={id:'DemoVideo01',title:'Faixa',author:'Artista'};assert(await session.play([item],item.id,'video'));
  const cv={video(){draws++;}},rect={x:0,y:0,w:640,h:360};
  await until(()=>session.drawVideo(cv,rect)&&pcm>32000&&nonzero&&session.snapshot().position>.25,'progressive picture + nonzero PCM');
  assert(served<bytes.length,'playback begins before media is fully received: '+served+'/'+bytes.length);console.log('First picture and sound at '+served+'/'+bytes.length+' unique media bytes');
  const registered=Array.from(record.videoById.values())[0],buf=fs.readFileSync(registered);
  const y=buf.slice(64+buf.readUInt32LE(20)*480*270*3/2,64+buf.readUInt32LE(20)*480*270*3/2+480*270);
  assert(y.some(x=>x!==16),'shared picture is not black');
  assert(session.drawVideo(cv,{x:0,y:0,w:1280,h:720}));assert.equal(opens,1);assert.equal(resolveCalls,1);
  const before=pcm,position=session.snapshot().position;perm=false;await session.hide();
  assert.equal(session.snapshot().kind,'audio');assert.equal(record.videoById.size,0);assert(!session.drawVideo(cv,rect));
  await until(()=>pcm>before+16000&&session.snapshot().position>position,'same session audio continues without video');
  assert.equal(opens,1);assert.equal(resolveCalls,1);
  await session.shutdown();assert.equal(routeStops,1);assert.deepStrictEqual(fs.readdirSync(root),['media.mp4']);
  console.log('Real Chromium + TubeHaus session: progressive non-black I420, '+pcm+' PCM bytes including nonzero samples, one session across fullscreen and hide, audio continued, cleanup passed.');
 }finally{await session.shutdown();fs.rmSync(root,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
