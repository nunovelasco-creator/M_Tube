'use strict';
// Private browser runtime for an explicitly owned loopback media page.
// No browser flags that disable security, no provider impersonation, no
// exposed DevTools port and no arbitrary remote evaluation API.
const child=require('child_process'),fs=require('fs'),path=require('path'),URL=require('url').URL;
function createPipe(input,output){
 let closed=false,id=0,parts=[],size=0;const pending=new Map(),MAX=4*1024*1024;
 function close(err){if(closed)return;closed=true;parts=[];size=0;for(const p of pending.values()){clearTimeout(p.timer);p.reject(err||Error('browser-closed'));}pending.clear();}
 function send(method,params,sessionId){
  if(closed||pending.size>=16)return Promise.reject(Error('browser-pipe-unavailable'));
  const n=++id,packet={id:n,method:method,params:params||{}};if(sessionId)packet.sessionId=sessionId;
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{pending.delete(n);reject(Error('browser-command-timeout: '+method));},method==='Browser.getVersion'?20000:8000);
   pending.set(n,{timer:timer,resolve:resolve,reject:reject});
   try{input.write(JSON.stringify(packet)+'\0');}catch(e){close(e);}
  });
 }
 function append(b){size+=b.length;if(size>MAX){close(Error('browser-message-limit'));return false;}if(b.length)parts.push(b);return true;}
 output.on('data',chunk=>{
  if(closed)return;let at=0;
  while(at<chunk.length){const end=chunk.indexOf(0,at);if(!append(chunk.slice(at,end<0?chunk.length:end)))return;if(end<0)return;at=end+1;
   let m;try{m=JSON.parse(Buffer.concat(parts,size).toString('utf8'));}catch(e){close(Error('browser-protocol-error'));return;}parts=[];size=0;
   const p=m&&pending.get(m.id);if(p){pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error('browser-command-rejected')):p.resolve(m.result||{});}
  }
 });
 output.on('error',close);input.on('error',close);output.on('end',()=>close());
 return {send:send,close:close};
}
function remove(dir){try{for(const n of fs.readdirSync(dir)){const f=path.join(dir,n);if(fs.lstatSync(f).isDirectory())remove(f);else fs.unlinkSync(f);}fs.rmdirSync(dir);}catch(e){}}
function start(o){
 if(!o||typeof o.allowed!=='function'||o.allowed()!==true||typeof o.binary!=='string'||!path.isAbsolute(o.binary)||!path.isAbsolute(o.root))
  throw Error('browser-runtime-unavailable');
 const u=new URL(o.url);
 if(u.protocol!=='http:'||u.hostname!=='127.0.0.1'||!u.port||u.username||u.password||u.hash||!/^\/player(?:\/[a-f0-9]{48})?$/.test(u.pathname)||u.search)throw Error('browser-page-not-owned');
 if(process.getuid&&process.getuid()===0)throw Error('browser-must-run-unprivileged');
 let env=process.env;
 if(o.installedRuntime===true){
  const runtime=require('./mgu-engine-runtime').locate();
  if(!runtime||runtime.binary!==o.binary)throw Error('browser-runtime-installation-incomplete');
  env=Object.assign({},process.env,runtime.environment);
 }
 fs.accessSync(o.binary,fs.constants.X_OK);
 const profile=fs.mkdtempSync(path.join(o.root,'browser-'));fs.chmodSync(profile,0o700);
 const w=Number(o.width)||960,h=Number(o.height)||540;
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<320||h<180||w>1920||h>1080){remove(profile);throw Error('browser-viewport-invalid');}
 let proc,pipe,session,stopping=false,exited=false,exitReason='browser-exited',guard,finish,stopPromise;
 const done=new Promise(r=>{finish=r;});
 const allowed=()=>{try{return !stopping&&!exited&&o.allowed()===true;}catch(e){return false;}};
 function ended(reason){if(exited)return;exited=true;clearInterval(guard);if(pipe)pipe.close();remove(profile);finish({reason:reason});}
 function stop(reason){
  if(stopPromise)return stopPromise;if(exited)return done;
  stopping=true;exitReason=reason||'stopped';clearInterval(guard);
  stopPromise=(async()=>{
   const signal=s=>{if(!exited&&proc)try{proc.kill(s);}catch(e){}};
   const timer=setTimeout(()=>signal('SIGTERM'),1000),kill=setTimeout(()=>signal('SIGKILL'),3000);
   if(pipe)pipe.send('Browser.close').catch(()=>{});else signal('SIGTERM');
   try{return await done;}finally{clearTimeout(timer);clearTimeout(kill);}
  })();
  return stopPromise;
 }
 const ready=(async()=>{
  try{
   proc=child.spawn(o.binary,['--ozone-platform=headless','--ozone-override-screen-size='+w+','+h,'--disable-gpu','--use-gl=angle','--use-angle=swiftshader','--remote-debugging-pipe','--no-first-run','--no-default-browser-check','--disable-dev-shm-usage','--user-data-dir='+profile,'--window-size='+w+','+h,'about:blank'],{stdio:['ignore','ignore','pipe','pipe','pipe'],env:env});
   let diagnosticBytes=0;
   proc.stderr.on('data',b=>{if(typeof o.diagnostic==='function'&&diagnosticBytes<4000){const line=b.toString('utf8').slice(0,4000-diagnosticBytes);diagnosticBytes+=line.length;try{o.diagnostic(line);}catch(e){}}});proc.once('error',()=>ended('browser-launch-failed'));proc.once('close',()=>ended(exitReason));
   pipe=createPipe(proc.stdio[3],proc.stdio[4]);
   guard=setInterval(()=>{if(!allowed())stop('browser-permission-revoked');},100);
   const v=await pipe.send('Browser.getVersion');if(!v.product||!/(Chrome|Chromium)/.test(v.product))throw Error('browser-engine-unverified');
   const target=await pipe.send('Target.createTarget',{url:'about:blank'});
   const attached=await pipe.send('Target.attachToTarget',{targetId:target.targetId,flatten:true});session=attached.sessionId;
   await pipe.send('Page.enable',{},session);
   // The private Chromium target must be its active page for normal media
   // scheduling. This does not claim or change the BMW foreground surface.
   await pipe.send('Page.bringToFront',{},session);
   if(!allowed())throw Error('browser-permission-revoked');
   const nav=await pipe.send('Page.navigate',{url:u.href},session);if(nav.errorText)throw Error('browser-page-unavailable');
   return {engine:v.product};
  }catch(e){stop('browser-start-failed');throw e;}
 })();
 async function evaluate(expression){
  await ready;if(!allowed())throw Error('browser-permission-revoked');
  const r=await pipe.send('Runtime.evaluate',{expression:expression,returnByValue:true,awaitPromise:true,userGesture:true},session);
  if(!allowed())throw Error('browser-permission-revoked');
  if(r.exceptionDetails||!r.result)throw Error('browser-page-command-failed');
  return r.result.value;
 }
 const local='location.href==='+JSON.stringify(u.href);
 const video='document.getElementById("tubehaus-media")';
 async function snapshot(){
  return evaluate('(()=>{if(!('+local+'))return null;const v='+video+';if(!v)return null;return {position:v.currentTime,duration:Number.isFinite(v.duration)?v.duration:null,paused:v.paused,ended:v.ended,width:v.videoWidth,height:v.videoHeight,frames:v.getVideoPlaybackQuality().totalVideoFrames,audioBytes:v.webkitAudioDecodedByteCount||0,error:v.error?v.error.code:null}})()');
 }
 async function play(){return evaluate('(async()=>{if(!('+local+'))return false;const v='+video+';if(!v)return false;if(typeof window.__tubehausStartAudio==="function"&&!(await window.__tubehausStartAudio()))return false;await v.play();return true})()');}
 async function pause(){return evaluate('(()=>{if(!('+local+'))return false;const v='+video+';if(!v)return false;v.pause();return true})()');}
 async function capture(){
  await ready;if(!allowed())throw Error('browser-permission-revoked');
  const s=await snapshot();if(!s||!s.frames||!s.width)return null;
  const r=await pipe.send('Page.captureScreenshot',{format:'jpeg',quality:70,fromSurface:true},session);
  if(!allowed()||typeof r.data!=='string'||r.data.length>2*1024*1024)return null;
  const b=Buffer.from(r.data,'base64');if(b.length<4||b[0]!==255||b[1]!==216)return null;return b;
 }
 async function packet(width,height,picture){
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<16||height<16||width>1280||height>720||width%2||height%2)throw Error('browser-frame-size');
  const v=await evaluate('(()=>{if(!('+local+')||typeof window.__tubehausPacket!=="function")return null;return window.__tubehausPacket('+width+','+height+','+(picture===true?'true':'false')+')})()');
  if(!v||typeof v.pcm!=='string'||v.pcm.length>256000||v.picture!==null&&typeof v.picture!=='string')throw Error('browser-media-packet');
  if(v.picture!==null&&v.picture.length>Math.ceil(width*height*3/2/3)*4)throw Error('browser-frame-size');
  const pcm=Buffer.from(v.pcm,'base64'),frame=v.picture===null?null:Buffer.from(v.picture,'base64');
  if(pcm.length%4||pcm.length>192000||frame&&frame.length!==width*height*3/2||!Number.isFinite(v.position)||v.position<0||!Number.isSafeInteger(v.dropped)||v.dropped<0)throw Error('browser-media-packet');
  return {position:v.position,duration:Number.isFinite(v.duration)?v.duration:null,ended:v.ended===true,paused:v.paused===true,error:v.error,pcm:pcm,frame:frame,dropped:v.dropped};
 }
 return {ready:ready,done:done,stop:stop,snapshot:snapshot,play:play,pause:pause,capture:capture,packet:packet};
}
module.exports={start:start};
