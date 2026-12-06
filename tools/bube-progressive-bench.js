'use strict';
// Demonstrate continuous PCM before the input is complete, with original GPL
// Bube code and fake ALSA. No physical BMW route and no external media access.
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),cp=require('child_process'),net=require('net');
const upstream=path.resolve('third_party/bube-review/native/ytplay'),bin=path.join(upstream,'build/host/ytplay');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-progressive-')),socket=path.join(dir,'ctl'),ring=path.join(dir,'ring');
const video=path.join(dir,'video.mp4'),audio=path.join(dir,'audio.m4a'),pcm=path.join(dir,'out.pcm'),portfile=path.join(dir,'port'),cert=path.join(dir,'cert.pem'),key=path.join(dir,'key.pem');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function command(line){return new Promise((resolve,reject)=>{let buf='',s=net.connect(socket),timer=setTimeout(()=>{s.destroy();reject(Error('command timeout'));},4000);s.setEncoding('utf8');s.on('connect',()=>s.write(line+'\n'));s.on('error',e=>{clearTimeout(timer);reject(e);});s.on('data',d=>{buf+=d;if(buf.length>32768){s.destroy();clearTimeout(timer);reject(Error('reply limit'));return;}const i=buf.indexOf('\n');if(i>=0){clearTimeout(timer);s.end();try{resolve(JSON.parse(buf.slice(0,i)));}catch(e){reject(e);}}});});}
(async()=>{
 let server,proc,exited=false,stderr='';
 try{
  cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','testsrc2=size=320x180:rate=25:duration=120','-c:v','libx264','-preset','ultrafast','-b:v','250k','-pix_fmt','yuv420p','-movflags','+faststart',video]);
  cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','anoisesrc=duration=120:sample_rate=48000:amplitude=0.1','-ac','2','-c:a','aac','-b:a','256k','-movflags','+faststart',audio]);
  assert(fs.statSync(audio).size>2000000,'audio fixture needs sufficient transfer time');
  cp.execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost,IP:127.0.0.1','-keyout',key,'-out',cert],{stdio:'ignore'});
  server=cp.spawn('python3',[path.resolve('tools/bube-progressive-fixture.py'),dir,cert,key,portfile],{stdio:'ignore'});
  for(let i=0;i<100&&!fs.existsSync(portfile);i++)await wait(50);
  const localPort=Number(fs.readFileSync(portfile,'utf8'));assert(localPort>0&&localPort<65536);
  const run=path.join(dir,'run'),shm=path.join(dir,'shm'),state=path.join(dir,'state');
  [run,shm,state].forEach(d=>fs.mkdirSync(d));fs.writeFileSync(path.join(run,'smartx_media_p'),'');
  const bytes=()=>fs.existsSync(pcm)?fs.statSync(pcm).size:0;
  proc=cp.spawn(bin,['--ctl',socket,'--ring',ring,'--ffmpeg','/usr/bin/ffmpeg','--ca-file',cert,'--audio-helper',path.join(upstream,'build/host/ytaudio'),'--resolver','python3 '+path.join(upstream,'test/fake_resolver.py')],{env:Object.assign({},process.env,{FAKE_STREAM:'https://localhost:'+localPort+'/video.mp4',FAKE_DUR:'120',FAKE_W:'320',FAKE_H:'180',FAKE_AUDIO:'https://localhost:'+localPort+'/audio.m4a',YTAUDIO_ALSA_LIB:path.join(upstream,'build/host/libfakeasound.so'),YTAUDIO_RUN:run,YTAUDIO_SHM:shm,YTAUDIO_SAVED:path.join(state,'audio-device'),YTAUDIO_LOG:path.join(dir,'audio.log'),FAKE_ALSA_LOG:path.join(dir,'alsa.log'),FAKE_ALSA_PCM:pcm,FAKE_ALSA_LOCKS:run}),stdio:['ignore','ignore','pipe']});
  proc.stderr.on('data',b=>{stderr=(stderr+b.toString()).slice(-8000);});proc.on('exit',()=>exited=true);
  for(let i=0;i<100&&!fs.existsSync(socket);i++){if(exited)throw Error('decoder exited');await wait(50);}
  assert(fs.existsSync(socket));
  const start=Date.now();assert((await command('sound quiet')).ok);assert((await command('play DemoVideo01')).ok);
  let s;for(let i=0;i<220;i++){s=await command('status');if(s.state==='playing'&&s.frames>2&&bytes()>192000)break;await wait(50);}
  assert(s.state==='playing'&&s.frames>2&&bytes()>192000,JSON.stringify(s));
  assert(!fs.existsSync(audio+'.complete'),'audio must begin before complete transfer');
  assert(!fs.existsSync(video+'.complete'),'video must begin before complete transfer');
  const first=bytes(),pos=s.pos;assert(fs.readFileSync(pcm).some(b=>b!==0));
  console.log('CONTINUOUS_PCM_AND_VIDEO '+(Date.now()-start)+'ms; audio input incomplete; video input incomplete; PCM bytes '+first);
  await wait(1000);s=await command('status');assert(bytes()>first+100000);assert(s.pos>pos);
  assert((await command('stop')).ok);assert.equal((await command('status')).state,'idle');
  console.log('Continued playback and owned session stop passed.');
 }catch(e){console.error(stderr);throw e;}finally{if(proc&&!exited){proc.kill('SIGTERM');for(let i=0;i<100&&!exited;i++)await wait(20);if(!exited)proc.kill('SIGKILL');}if(server)server.kill('SIGTERM');fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
