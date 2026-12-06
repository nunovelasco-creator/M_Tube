'use strict';
// Actual original native decoder, not a simulated video player. Local generated
// media only; no provider login, audio device, root service or vehicle API.
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),cp=require('child_process'),net=require('net');
const status=require('../apps/m_tube/bube-status-contract'),ring=require('../apps/m_tube/bube-ring-port');
const upstream=path.resolve('third_party/bube-review/native/ytplay'),bin=path.resolve(process.argv[2]);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-bube-')),socket=path.join(dir,'ctl.sock'),file=path.join(dir,'frame'),clip=path.join(dir,'test.mp4'),id='DemoVideo01';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function command(line){return new Promise((resolve,reject)=>{let buf='',s=net.connect(socket),timer=setTimeout(()=>{s.destroy();reject(Error('command timeout'));},4000);s.setEncoding('utf8');s.on('connect',()=>s.write(line+'\n'));s.on('error',e=>{clearTimeout(timer);reject(e);});s.on('data',d=>{buf+=d;if(buf.length>32768){s.destroy();clearTimeout(timer);reject(Error('oversize reply'));return;}const i=buf.indexOf('\n');if(i>=0){clearTimeout(timer);s.end();try{resolve(JSON.parse(buf.slice(0,i)));}catch(e){reject(e);}}});});}
(async()=>{
 let proc,port,server,exited=false,stderr='';
 try{
  cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','testsrc2=size=320x180:rate=25:duration=12','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',clip]);
  const cert=path.join(dir,'cert.pem'),key=path.join(dir,'key.pem'),portFile=path.join(dir,'port');
  cp.execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost,IP:127.0.0.1','-keyout',key,'-out',cert],{stdio:'ignore'});
  server=cp.spawn('python3',[path.resolve('tools/bube-native-fixture.py'),dir,cert,key,portFile],{stdio:'ignore'});
  for(let i=0;i<100&&!fs.existsSync(portFile);i++)await wait(50);
  const localPort=Number(fs.readFileSync(portFile,'utf8'));assert(localPort>0&&localPort<65536);
  proc=cp.spawn(bin,['--ctl',socket,'--ring',file,'--ffmpeg','/usr/bin/ffmpeg','--ca-file',cert,'--resolver','python3 '+path.join(upstream,'test/fake_resolver.py')],{env:Object.assign({},process.env,{FAKE_STREAM:'https://localhost:'+localPort+'/test.mp4',FAKE_DUR:'12',FAKE_W:'320',FAKE_H:'180'}),stdio:['ignore','ignore','pipe']});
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
  console.log('Original native Bube decoder: real frames, progressing media clock, ring registration, display revocation and stop passed. Audio not tested.');
 }catch(e){console.error(stderr);throw e;}finally{if(port)port.close();if(proc&&!exited){proc.kill('SIGTERM');for(let i=0;i<100&&!exited;i++)await wait(20);if(!exited)proc.kill('SIGKILL');}if(server)server.kill('SIGTERM');fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
