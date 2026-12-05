'use strict';
// A separate network bench of the documented YouTube IFrame API.
// No capture, audio extraction, ad filtering, custom tokens or retries.
// Actual player is present in the foreground browser viewport; the ordinary API controls it.
const child=require('child_process'),fs=require('fs'),os=require('os'),path=require('path'),http=require('http');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-official-'));
let browser,server,sockets=new Set(),pending=new Map(),sequence=0,buf=Buffer.alloc(0);
const delay=ms=>new Promise(r=>setTimeout(r,ms));
function send(method,params,sessionId){
 const id=++sequence,packet={id,method,params:params||{}};
 if(sessionId)packet.sessionId=sessionId;
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},method==='Browser.getVersion'?20000:8000);
  pending.set(id,{resolve,reject,timer});
  browser.stdio[3].write(JSON.stringify(packet)+'\0');
 });
}
async function run(){
 server=http.createServer((q,s)=>{
  if(q.url!=='/player'){s.writeHead(404);s.end();return;}
  s.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'strict-origin-when-cross-origin'});
  s.end('<!doctype html><meta charset="utf-8"><title>TubeHaus official API bench</title><style>body{margin:0}button{width:160px;height:40px}</style><button id="play" disabled>Play video</button><div id="player"></div><script>window.report={ready:false,error:null,state:-1,blocked:false};var p;function onYouTubeIframeAPIReady(){p=new YT.Player("player",{width:640,height:360,videoId:"M7lc1UVf-VE",playerVars:{origin:location.origin,playsinline:1},events:{onReady:function(){report.ready=true;document.getElementById("play").disabled=false;},onStateChange:function(e){report.state=e.data;},onError:function(e){report.error=e.data;},onAutoplayBlocked:function(){report.blocked=true;}}});}document.getElementById("play").onclick=function(){p.playVideo();};window.snapshot=function(){return {ready:report.ready,error:report.error,state:report.state,blocked:report.blocked,position:report.ready?p.getCurrentTime():0,duration:report.ready?p.getDuration():0};};</script><script src="https://www.youtube.com/iframe_api"></script>');
 });
 server.on('connection',s=>{sockets.add(s);s.on('close',()=>sockets.delete(s));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=child.spawn(process.env.BENCH_CHROME,['--ozone-platform=headless','--ozone-override-screen-size=960,720','--disable-gpu','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage','--remote-debugging-pipe','--no-first-run','--no-default-browser-check','--user-data-dir='+root,'--window-size=960,720','about:blank'],{stdio:['ignore','ignore','pipe','pipe','pipe']});
 browser.stderr.on('data',chunk=>{const line=chunk.toString('utf8');if(/sandbox|FATAL|failed to start|error while loading shared libraries/i.test(line))console.error('Chromium startup diagnostic:',line.slice(0,250));});browser.once('error',e=>console.error('Chromium launch failed:',e.code||'unknown'));browser.once('exit',(code,signal)=>console.log('Chromium exit:',code,signal));
 browser.stdio[4].on('data',chunk=>{
  buf=Buffer.concat([buf,chunk]);let i;
  while((i=buf.indexOf(0))>=0){
   const b=buf.slice(0,i);buf=buf.slice(i+1);let m;try{m=JSON.parse(b.toString('utf8'));}catch(e){continue;}
   const p=pending.get(m.id);if(p){clearTimeout(p.timer);pending.delete(m.id);m.error?p.reject(Error('CDP command rejected')):p.resolve(m.result||{});}
  }
 });
 const v=await send('Browser.getVersion');console.log('Official-player bench:',v.product);
 const t=await send('Target.createTarget',{url:'about:blank'}),s=await send('Target.attachToTarget',{targetId:t.targetId,flatten:true}),sid=s.sessionId;
 await send('Page.enable',{},sid);await send('Page.bringToFront',{},sid);
 await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/player'},sid);
 const evaluate=async()=>{const r=await send('Runtime.evaluate',{expression:'typeof snapshot==="function"?snapshot():null',returnByValue:true},sid);return r.result&&r.result.value;};
 let snap=null;for(let i=0;i<45;i++){snap=await evaluate();if(snap&&(snap.ready||snap.error!==null))break;await delay(400);}
 console.log('Official API ready:',JSON.stringify(snap));
 if(!snap||!snap.ready||snap.error!==null)throw Error('Official embed did not become ready');
 await send('Input.dispatchMouseEvent',{type:'mousePressed',x:80,y:20,button:'left',clickCount:1},sid);
 await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:80,y:20,button:'left',clickCount:1},sid);
 let progressed=false;
 for(let i=0;i<55;i++){snap=await evaluate();if(snap&&snap.error!==null)break;if(snap&&snap.state===1&&snap.position>2){progressed=true;break;}await delay(400);}
 console.log('Official API playback:',JSON.stringify(snap));
 if(!progressed)throw Error('Public video not verified as playing');
 console.log('PASS official provider playback advanced >2s. No audio extraction or MGU output tested.');
}
run().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(async()=>{
 if(browser){try{await send('Browser.close');}catch(e){}try{browser.kill('SIGTERM');}catch(e){}}
 for(const p of pending.values())clearTimeout(p.timer);pending.clear();
 for(const s of sockets)s.destroy();if(server)await new Promise(r=>server.close(r));
 await delay(200);try{fs.rmSync(root,{recursive:true,force:true});}catch(e){}
});
