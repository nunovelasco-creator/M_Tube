'use strict';
const fs=require('fs'),cp=require('child_process');
const carlife=require('./carlife-pcm-lease'),suite=require('./pcm-test-suite');
async function run(o){
 const allowed=()=>{try{return o.allowed()===true;}catch(e){return false;}};
 if(!allowed())return 'CANCELLED';
 const route=o.route||carlife.create({experimental:true,sig:o.sig,permitted:allowed});
 if(!route)return 'ROUTE_UNAVAILABLE';
 const pre=route.preflight();if(pre)return pre;
 const binary='/usr/bin/aplay';
 try{(o.access||fs.accessSync)(binary,fs.constants.X_OK);}catch(e){return 'PLAYER_UNAVAILABLE';}
 let state='CONNECTION_REFUSED',lease=null;
 try{
  lease=await route.acquire({usage:'music',allowed,log:c=>{state=c;}});
  if(!allowed()||!lease.owns())return 'CANCELLED';
  if(lease.device!==carlife.DEVICE)return 'ENDPOINT_REFUSED';
  state=await sendTone(o.spawn||cp.spawn,binary,lease,allowed);
 }catch(e){if(!allowed())state='CANCELLED';}
 finally{if(lease)try{await lease.release();}catch(e){state='RELEASE_UNVERIFIED';}}
 return state;
}
function sendTone(spawn,binary,lease,allowed){
 return new Promise(resolve=>{
  let child,timer,watch,kill,finished=false,result=null,err='';
  const done=state=>{if(finished)return;finished=true;clearTimeout(timer);clearTimeout(kill);clearInterval(watch);resolve(state);};
  const stop=state=>{if(result)return;result=state;try{child.kill('SIGTERM');}catch(e){}if(!finished)kill=setTimeout(()=>{try{child.kill('SIGKILL');}catch(e){}},250);};
  try{
   child=spawn(binary,['-q','-D',lease.device,'-t','raw','-f','S16_LE','-c','2','-r','48000'],{stdio:['pipe','ignore','pipe']});
   child.once('error',()=>done('PLAYER_START_FAILED'));
   child.once('close',code=>done(result||(code===0?'PCM_SENT_CONFIRM_SOUND':/denied|not permitted/i.test(err)?'PCM_ALSA_DENIED':/busy/i.test(err)?'PCM_ALSA_BUSY':'PCM_ALSA_OPEN_OR_WRITE_FAILED')));
   child.stderr.on('data',b=>{if(err.length<1024)err+=b.toString('utf8',0,Math.min(b.length,1024-err.length));});
   child.stdin.on('error',()=>{});
   watch=setInterval(()=>{if(!allowed()||!lease.owns())stop('FOCUS_LOST');},50);
   timer=setTimeout(()=>stop('PCM_TIMEOUT'),1600);
   if(!allowed()||!lease.owns()){stop('FOCUS_LOST');return;}
   const b=suite.tone(0,12000);for(let i=0;i<12000;i++){const a=Math.min(1,i/960,(11999-i)/960)*0.25;for(let j=0;j<2;j++){const off=i*4+j*2;b.writeInt16LE(Math.round(b.readInt16LE(off)*a),off);}}
   child.stdin.end(b);
  }catch(e){if(child)stop('PLAYER_START_FAILED');else done('PLAYER_START_FAILED');}
 });
}
module.exports={run};
