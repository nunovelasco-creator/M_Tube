'use strict';
// Actual original native decoder, not a simulated video player. Local generated
// media only; no provider login, audio device, root service or vehicle API.
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),cp=require('child_process'),net=require('net');
const status=require('../apps/m_tube/bube-status-contract'),ring=require('../apps/m_tube/bube-ring-port'),id7=require('../apps/m_tube/id7-video');
const upstream=path.resolve('third_party/bube-review/native/ytplay'),bin=path.resolve(process.argv[2]);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-bube-')),socket=path.join(dir,'ctl.sock'),file=path.join(dir,'frame'),clip=path.join(dir,'test.mp4'),id='DemoVideo01';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function command(line){return new Promise((resolve,reject)=>{let buf='',s=net.connect(socket),timer=setTimeout(()=>{s.destroy();reject(Error('command timeout'));},4000);s.setEncoding('utf8');s.on('connect',()=>s.write(line+'\n'));s.on('error',e=>{clearTimeout(timer);reject(e);});s.on('data',d=>{buf+=d;if(buf.length>32768){s.destroy();clearTimeout(timer);reject(Error('oversize reply'));return;}const i=buf.indexOf('\n');if(i>=0){clearTimeout(timer);s.end();try{resolve(JSON.parse(buf.slice(0,i)));}catch(e){reject(e);}}});});}
(async()=>{
 let proc,port,server,handle,exited=false,stderr='';
 try{
  cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','testsrc2=size=320x180:rate=25:duration=12','-f','lavfi','-i','sine=frequency=1000:duration=12','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart',clip]);
  const cert=path.join(dir,'cert.pem'),key=path.join(dir,'key.pem'),portFile=path.join(dir,'port');
  cp.execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost,IP:127.0.0.1','-keyout',key,'-out',cert],{stdio:'ignore'});
  server=cp.spawn('python3',[path.resolve('tools/bube-native-fixture.py'),dir,cert,key,portFile],{stdio:'ignore'});
  for(let i=0;i<100&&!fs.existsSync(portFile);i++)await wait(50);
  const localPort=Number(fs.readFileSync(portFile,'utf8'));assert(localPort>0&&localPort<65536);
  const sound=path.join(upstream,'build/host/ytaudio'),fake=path.join(upstream,'build/host/libfakeasound.so');
  const run=path.join(dir,'run'),shm=path.join(dir,'shm'),state=path.join(dir,'state'),pcm=path.join(dir,'out.pcm'),alsa=path.join(dir,'alsa.log');
  [run,shm,state].forEach(d=>fs.mkdirSync(d));fs.writeFileSync(path.join(run,'smartx_media_p'),'');
  const bytes=()=>fs.existsSync(pcm)?fs.statSync(pcm).size:0;
  proc=cp.spawn(bin,['--ctl',socket,'--ring',file,'--ffmpeg','/usr/bin/ffmpeg','--ca-file',cert,'--audio-helper',sound,'--resolver','python3 '+path.join(upstream,'test/fake_resolver.py')],{env:Object.assign({},process.env,{FAKE_STREAM:'https://localhost:'+localPort+'/test.mp4',FAKE_DUR:'12',FAKE_W:'320',FAKE_H:'180',FAKE_AUDIO:'https://localhost:'+localPort+'/test.mp4',YTAUDIO_ALSA_LIB:fake,YTAUDIO_RUN:run,YTAUDIO_SHM:shm,YTAUDIO_SAVED:path.join(state,'audio-device'),YTAUDIO_LOG:path.join(dir,'audio.log'),FAKE_ALSA_LOG:alsa,FAKE_ALSA_PCM:pcm,FAKE_ALSA_LOCKS:run}),stdio:['ignore','ignore','pipe']});
  proc.stderr.on('data',b=>{stderr=(stderr+b.toString()).slice(-8000);});proc.on('exit',()=>exited=true);
  for(let i=0;i<100&&!fs.existsSync(socket);i++){if(exited)throw Error('decoder exited');await wait(50);}
  assert(fs.existsSync(socket));assert((await command('play '+id)).ok);
  let snapshot,raw;const clock=status.create(id);
  for(let i=0;i<200;i++){raw=await command('status');snapshot=clock.update(raw);if(snapshot&&snapshot.pictureReady)break;await wait(50);}
  assert(snapshot&&snapshot.pictureReady,JSON.stringify(raw));assert.equal(clock.duration(),12);
  let allow=true,registered=0,dropped=0,draws=0;
  const record={videoById:new Map(),setVideo(i,f,w,h){registered++;assert.equal(f,file);assert(w<=1280&&h<=720);this.videoById.set(i,{f,w,h});}};
  port=ring.create({file,record,allowed:()=>allow,drop:()=>dropped++});
  const cv={video(i){assert(record.videoById.has(i));draws++;}},rect={x:0,y:0,w:800,h:450};
  const first=port.read();assert(first&&first.seq>0);assert(port.draw(cv,rect));
  const before=clock.position();await wait(800);snapshot=clock.update(await command('status'));const next=port.read();assert(next.seq>first.seq);assert(clock.position()>before);assert(port.draw(cv,rect));assert.equal(registered,1);
  allow=false;assert(!port.draw(cv,rect));assert.equal(dropped,1);assert.equal(record.videoById.size,0);
  await wait(500);snapshot=clock.update(await command('status'));assert(snapshot&&snapshot.state==='playing');
  allow=true;assert(port.draw(cv,rect));assert.equal(registered,2);assert.equal(draws,3);
  assert((await command('stop')).ok);assert.equal((await command('status')).state,'idle');
  port.close();port=null;allow=true;let sessionAllowed=true,retired=0,opens=0,closes=0;registered=dropped=draws=0;
  const engine={verified:true,async open(spec){assert(spec.allowed());opens++;assert((await command('sound quiet')).ok);return {file,command,ownsAudioFocus:()=>sessionAllowed&&spec.allowed(),close:async()=>{closes++;}};}};
  const gpu={ready:true,native:true,onScreen:true,front:true,info:{frontGate:true,video:true},dropVideo:()=>dropped++};
  const native=id7.create({displayPort:{verified:true,canPresentVideo:()=>allow},renderer:()=>gpu,visible:()=>allow,audioAllowed:()=>sessionAllowed,bubeEngine:engine,record,redraw(){}});
  handle=native.open({id,title:'Local sample',author:'Fixture'},{allowed:()=>allow,sessionAllowed:()=>sessionAllowed,onPictureRetired:()=>retired++});
  for(let i=0;i<200&&!handle.ownsAudioFocus();i++)await wait(50);
  assert(handle.ownsAudioFocus());assert.equal(handle.duration(),12);assert.equal(opens,1);
  let drew=false;for(let i=0;i<50&&!drew;i++){drew=handle.draw(cv,rect);if(!drew)await wait(50);}assert(drew);
  await wait(800);const b0=bytes(),p0=handle.position();assert(b0>0&&p0>0);
  allow=false;await wait(1000);assert.equal(retired,1);assert(!handle.draw(cv,rect));assert.equal(record.videoById.size,0);
  assert(handle.ownsAudioFocus());assert(handle.position()>p0);assert(bytes()>b0+100000,'real decoded PCM keeps flowing when display is hidden');
  allow=true;assert(handle.resumeVideo());assert(handle.draw(cv,rect));assert.equal(opens,1);
  sessionAllowed=false;const ended=await handle.done;assert.equal(ended.reason,'bube-audio-authorization-lost');assert.equal(closes,1);assert.equal((await command('status')).state,'idle');
  assert.equal(record.videoById.size,0);assert.equal(handle.ownsAudioFocus(),false);handle=null;
  const samples=fs.readFileSync(pcm);assert(samples.length>192000);assert(samples.some(b=>b!==0),'nonzero decoded PCM');
  console.log('Original Bube decoder and ytaudio: M_Tube ID7 session, real frames and PCM, position/duration, background continuation, picture recovery and shutdown/route revocation passed against fake ALSA.');
  // Second route: original Bube video with the existing OapGenericMedia file
  // player, with actual native-audio logic and a simulated BMW service clock.
  const aac=require('../apps/m_tube/aac-file'),nativeAudio=require('../apps/m_tube/native-audio'),track=path.join(dir,'track.m4a');
  cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',clip,'-map','0:a:0','-c:a','copy','-movflags','+faststart',track]);
  const duration=aac.infoFile(track).seconds;assert(Math.abs(duration-12)<.2);
  let connected=false,played=0,disconnects=0,startTime=0,retireCount=0;allow=true;sessionAllowed=true;opens=closes=0;
  const am={getValue:async()=>connected?[{mainConnectionID:41,sourceID:1046,sinkID:1024,connectionState:'CS_CONNECTED'}]:[]};
  const mp={getValue:async f=>f==='playerState'?'PLAYER_STATE_PLAY':{elapsed:Date.now()-startTime}};
  const sig={proxy:async i=>i.endsWith('CommandControl')?am:mp,call:async(p,m,a)=>{
   if(m==='getListMainSources')return [{name:'OapGenericMedia',sourceID:1046}];
   if(m==='getListMainSinks')return [{name:'MediaSinkFront',sinkID:1024}];
   if(m==='connect'){connected=true;return {amError:'E_OK',mainConnectionID:41};}
   if(m==='playFile'){assert.equal(a.path,track);played++;startTime=Date.now();return {EntError:'OK'};}
   if(m==='disconnect'){assert.equal(a.mainConnectionID,41);connected=false;disconnects++;}
   return {};
  }};
  const hybridEngine={verified:true,audioMode:'oap-file',async open(spec){assert(spec.allowed());opens++;return {file,command,close:async()=>{closes++;}};}};
  const hybridNative=id7.create({displayPort:{verified:true,canPresentVideo:()=>allow},renderer:()=>gpu,visible:()=>allow,audioAllowed:()=>sessionAllowed,bubeEngine:hybridEngine,record,redraw(){},
   openTrackAudio(item,q){assert.equal(item.id,id);const a=nativeAudio.startNativeAudio({sig,root:dir,file:track,allowed:q.allowed,audioOnly:f=>f===track&&q.allowed(),position:q.position});return Object.assign({},a,{duration:()=>duration});}});
  handle=hybridNative.open({id,title:'Local sample',author:'Fixture'},{allowed:()=>allow,sessionAllowed:()=>sessionAllowed,onPictureRetired:()=>retireCount++});
  let drawn=false;for(let i=0;i<120&&!drawn;i++){drawn=handle.draw(cv,rect);if(!drawn)await wait(50);}
  assert(drawn,'original video drawn against OAP clock');assert(handle.ownsAudioFocus());assert.equal(played,1);assert.equal(opens,1);
  assert.equal(handle.duration(),duration);assert.equal((await command('status')).sound,'off');
  const beforeHide=handle.position();allow=false;await wait(1000);assert.equal(retireCount,1);assert(!handle.draw(cv,rect));assert.equal(record.videoById.size,0);assert(handle.position()>beforeHide+.7);assert.equal(disconnects,0);
  allow=true;assert(handle.resumeVideo());drawn=false;for(let i=0;i<120&&!drawn;i++){drawn=handle.draw(cv,rect);if(!drawn)await wait(50);}assert(drawn,'picture restored against same BMW clock');assert.equal(played,1);assert.equal(opens,1);
  handle.stop('shutdown');assert.equal((await handle.done).reason,'shutdown');assert.equal(disconnects,1);assert.equal(closes,1);assert.equal(record.videoById.size,0);assert.equal((await command('status')).state,'idle');handle=null;
  console.log('Hybrid native-file path: Bube video + validated AAC through existing OapGenericMedia adapter, BMW master clock, same audio session on hide/restore and owned route shutdown passed against simulated BMW signals.');
 }catch(e){console.error(stderr);throw e;}finally{if(handle){handle.stop('test-cleanup');await handle.done;}if(port)port.close();if(proc&&!exited){proc.kill('SIGTERM');for(let i=0;i<100&&!exited;i++)await wait(20);if(!exited)proc.kill('SIGKILL');}if(server)server.kill('SIGTERM');fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
