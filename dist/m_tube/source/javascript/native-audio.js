'use strict';
const fs=require('fs');
const path=require('path');
const AM='org.genivi.am.commandinterface.CommandControl';
const MP='de.bmw.infotainment.entertainment.mediaplayer.MediaPlayer';
// Native audio-only port. The provider must supply validated audio files and real power/focus authorization.
// Never remove connections belonging to another application.
function startNativeAudio(o){
 if(!o.sig||typeof o.allowed!=='function'||typeof o.audioOnly!=='function'||o.allowed()!==true)throw Error('Native audio authorization required');
 const root=fs.realpathSync(o.root),file=fs.realpathSync(o.file),rel=path.relative(root,file);
 if(!rel||rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel)||!fs.statSync(file).isFile()||o.audioOnly(file)!==true)throw Error('Validated audio-only file required');
 let stopped=false,reason='ended',am=null,mp=null,conn=null,playRequested=false,watch=null,cleanup=null,finish,clock=null,focusAt=0,sourceID=null,sinkID=null;
 let busy=false,seenPlaying=false,retried=false,seeked=false,started=0,desiredPosition=o.position,replacement=null,pendingSeek=null;
 function trace(code,level){if(o.log)try{o.log(code,level||'INFO');}catch(e){}}
 const same=c=>c&&conn!==null&&c.mainConnectionID===conn&&c.sourceID===sourceID&&c.sinkID===sinkID;
 const connected=c=>same(c)&&(c.connectionState==='CS_CONNECTED'||c.connectionState===2);
 const occupied=(rows,src)=>rows.some(c=>c&&c.sourceID===src&&c.connectionState!==4&&c.connectionState!=='CS_DISCONNECTED');
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 function position(){if(stopped||replacement||!clock)return null;const age=Date.now()-clock.at;return age>=0&&age<=1000?(clock.ms+age)/1000:null;}
 const done=new Promise(resolve=>{finish=resolve;});
 const allowed=()=>{try{return !stopped&&o.allowed()===true;}catch(e){return false;}};
 function check(){if(!allowed())throw Error('Audio session cancelled');}
 function list(v){if(Array.isArray(v))return v;if(v&&typeof v==='object'){for(const k of Object.keys(v))if(Array.isArray(v[k]))return v[k];}throw Error('Unexpected audio manager response');}
 function call(p,m,a){return o.sig.call(p,m,a||{},3000);}
 // Prefer the firmware's standard read-only field; some ID7 catalogs do
 // not expose a method named getListMainConnections at all.
 async function connections(){
  if(am&&typeof am.getValue==='function'){
   try{return list(await am.getValue('listOfMainConnections',1200));}
   catch(e){}
  }
  return list(await call(am,'getListMainConnections'));
 }
 async function discoverRoute(){
  let sources,sinks;
  try{
   sources=list(await call(am,'getListMainSources'));check();
   sinks=list(await call(am,'getListMainSinks'));check();
  }catch(e){
   check();
   // This fallback is specific to the ID7 OapGenericMedia route. Require
   // the standard field to be readable before making any connection.
   if(!am||typeof am.getValue!=='function')throw Error('audio-route-discovery');
   let current;
   try{current=list(await am.getValue('listOfMainConnections',1200));}
   catch(e){throw Error('audio-route-discovery');}
   check();
   return {src:1046,sink:1024,current:current};
  }
  const src=sources.find(x=>x&&typeof x.name==='string'&&/^oap.?generic.?media$/i.test(x.name));
  const sink=sinks.find(x=>x&&typeof x.name==='string'&&/^mediasink.?front$/i.test(x.name));
  if(!src||!sink||!id(src.sourceID)||!id(sink.sinkID))throw Error('audio-route-discovery');
  return {src:src.sourceID,sink:sink.sinkID,current:await connections()};
 }
 function readyProxy(p){if(typeof o.sig.onAvailable!=='function')return Promise.resolve();return new Promise((resolve,reject)=>{let done=false;const timer=setTimeout(()=>end(Error('Native service unavailable')),8000);function end(e){if(done)return;done=true;clearTimeout(timer);e?reject(e):resolve();}try{Promise.resolve(o.sig.onAvailable(p,on=>{if(on===true)end();})).catch(end);}catch(e){end(e);}});}
 async function button(b){check();await call(mp,'sendButtonEvent',{button:b,action:'PRESS'});await call(mp,'sendButtonEvent',{button:b,action:'RELEASE'});check();}
 function id(v){return Number.isInteger(v)&&v>=0&&v<=65535;}
 async function release(){
  if(cleanup)return cleanup;
  cleanup=(async()=>{
   if(am&&conn!==null){
    try{
     if((await connections()).some(connected)&&mp&&playRequested){
      try{await call(mp,'sendButtonEvent',{button:'PAUSE',action:'PRESS'});await call(mp,'sendButtonEvent',{button:'PAUSE',action:'RELEASE'});}catch(e){}
     }
     if((await connections()).some(same)){
      const answer=await call(am,'disconnect',{mainConnectionID:conn});
      if(answer&&answer.amError!==undefined&&answer.amError!==0&&answer.amError!=='E_OK')throw Error('disconnect rejected');
      const until=Date.now()+5000;
      for(;;){
       const rows=await connections();
       if(!rows.some(c=>same(c)&&c.connectionState!==4&&c.connectionState!=='CS_DISCONNECTED')){trace('OAP_RELEASE_CONFIRMED');break;}
       if(Date.now()>until){trace('OAP_RELEASE_PENDING','ERROR');break;}
       await wait(200);
      }
     }
    }catch(e){trace('OAP_RELEASE_UNVERIFIED','ERROR');}
    finally{conn=null;focusAt=0;}
   }
   if(watch)clearInterval(watch);watch=null;
   for(const p of [mp,am]){if(p&&typeof p.shutdown==='function')try{await p.shutdown();}catch(e){}}
  })();return cleanup;
 }
 function stop(r){if(stopped)return;stopped=true;reason=r||'stopped';if(watch)clearInterval(watch);watch=null;}
 // The task owns connection setup and cleanup even if cancellation arrives while connect() is pending.
 async function run(){
  try{
   check();am=await o.sig.proxy(AM,'1');check();await readyProxy(am);check();
   const route=await discoverRoute();check();sourceID=route.src;sinkID=route.sink;trace('OAP_ROUTE_READY');
   async function awaitFree(current){
    const until=Date.now()+5000;
    while(occupied(current,route.src)){
     check();
     if(Date.now()>until)throw Error('OAP audio already owned by another session');
     await wait(200);check();current=await connections();
    }
   }
   await awaitFree(route.current);check();
   mp=await o.sig.proxy(MP,'OapGenericMedia');check();await readyProxy(mp);check();
   const connect=()=>call(am,'connect',{sourceID:route.src,sinkID:route.sink});
   let answer=await connect();
   // An MGU may still be releasing the media route from the preceding track.
   // Retry only an explicit temporary refusal, and never take an existing connection.
   if(answer&&(answer.amError==='E_NOT_POSSIBLE'||answer.amError===7)){
    check();await wait(1000);check();
    const current=await connections();check();
    await awaitFree(current);check();
    answer=await connect();
   }
   if(!answer||(answer.amError!==undefined&&answer.amError!==0&&answer.amError!=='E_OK')||!id(answer.mainConnectionID))throw Error('Audio manager refused connection');
   conn=answer.mainConnectionID;check();
   let ready=false;
   for(let i=0;i<20;i++){check();const current=await connections();check();if(current.some(connected)){ready=true;break;}await wait(250);}
   if(!ready)throw Error('BMW audio connection not active');trace('OAP_CONNECTED');
   playRequested=true;trace('OAP_PLAYFILE');
   const played=await call(mp,'playFile',{path:file,languageCode:0x756e64});check();
   if(played&&(played.error||(played.EntError!==undefined&&played.EntError!=='OK'&&played.EntError!==0)))throw Error('Player refused file');
   // No video surface is opened. Visibility does not participate in audio authorization.
   started=Date.now();
   await new Promise(resolve=>{
    watch=setInterval(async()=>{
     if(!allowed()){if(!stopped){stopped=true;reason='audio-authorization-lost';}clearInterval(watch);watch=null;resolve();return;}
     if(busy||replacement)return;busy=true;
     try{
      const current=await connections();
      if(stopped)return;
      if(!current.some(same)){conn=null;clock=null;stopped=true;reason='audio-focus-lost';return;}
      if(!current.some(connected)){clock=null;stopped=true;reason='audio-focus-lost';return;}
      if(mp&&typeof mp.getValue==='function'){
       const v=JSON.stringify(await mp.getValue('playerState',3000));if(stopped)return;
       if(/"PLAYER_STATE_PLAY"/.test(v)){focusAt=Date.now();if(pendingSeek!==null){const target=pendingSeek;pendingSeek=null;const answer=await call(mp,'setTime',{newTimeElapsed:Math.round(target*1000)});check();if(answer&&(answer.error||(answer.EntError!==undefined&&answer.EntError!=='OK'&&answer.EntError!==0))){trace('OAP_SEEK_REJECTED','ERROR');}else trace('OAP_SEEK_SENT');clock=null;}if(!seenPlaying)trace('OAP_PLAYING');seenPlaying=true;if(!seeked&&Number.isFinite(desiredPosition)&&desiredPosition>0){seeked=true;await call(mp,'setTime',{newTimeElapsed:Math.round(desiredPosition*1000)});check();}const observedAt=Date.now(),tm=await mp.getValue('currentItemTime',700);if(stopped)return;if(tm&&Number.isFinite(tm.elapsed)&&tm.elapsed>=0&&Date.now()-observedAt<=700)clock={ms:tm.elapsed,at:observedAt};else clock=null;}
       else if((focusAt=0,clock=null,seenPlaying)&&/PLAYER_STATE_(STOP|END|IDLE)/.test(v)){stopped=true;reason='ended';}
       else if(!seenPlaying&&!retried&&Date.now()-started>=2000){retried=true;await button('PLAY');}
       else if(!seenPlaying&&Date.now()-started>10000){stopped=true;reason='audio-start-timeout';}
      }else if(Date.now()-started>10000){stopped=true;reason='audio-state-unavailable';}
     }catch(e){stopped=true;reason='audio-state-unavailable';}
     finally{busy=false;if(stopped){if(watch)clearInterval(watch);watch=null;resolve();}}
    },250);
    // stop() must release the wait immediately, including while a state read is pending.
    wakeStop=resolve;
   });
  }catch(e){if(!stopped){stopped=true;reason=String(e&&e.message||'audio-error').slice(0,120);}}
  finally{if(replacement)await replacement.catch(()=>{});await release();finish({reason:reason});}
 }
 // Replace only a validated file in this session's private directory, and
 // only while this very connection is still connected. No new route grant.
 function replaceFile(spec){
  if(replacement||!allowed()||!seenPlaying||conn===null||!spec||typeof spec.audioOnly!=='function'||!Number.isFinite(spec.position)||spec.position<0)return Promise.resolve(false);
  let next;
  try{
   next=fs.realpathSync(spec.file);const rel=path.relative(root,next);
   if(!rel||rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel)||!fs.statSync(next).isFile()||spec.audioOnly(next)!==true)return Promise.resolve(false);
   require('./aac-file').infoFile(next);
  }catch(e){return Promise.resolve(false);}
  let operation;
  operation=Promise.resolve().then(async()=>{
   try{
    const until=Date.now()+4000;
    while(busy&&allowed()&&Date.now()<until)await wait(25);
    if(busy||!allowed()||!(await connections()).some(connected)||!allowed())return false;
    clock=null;focusAt=0;trace('OAP_REPLACE_FILE');
    const answer=await call(mp,'playFile',{path:next,languageCode:0x756e64});
    check();
    if(answer&&(answer.error||(answer.EntError!==undefined&&answer.EntError!=='OK'&&answer.EntError!==0)))return false;
    if(!(await connections()).some(connected)||!allowed())return false;
    desiredPosition=spec.position;seenPlaying=false;retried=false;seeked=false;started=Date.now();
    trace('OAP_REPLACE_ACCEPTED');return true;
   }catch(e){return false;}
   finally{if(replacement===operation)replacement=null;}
  });
  replacement=operation;return operation;
 }
 async function verifyAudioFocus(){
  const expected=conn;
  if(replacement||!allowed()||expected===null||!playRequested||!mp||typeof mp.getValue!=='function')return false;
  try{
   if(!(await connections()).some(connected)||!allowed()||conn!==expected){focusAt=0;return false;}
   const v=JSON.stringify(await mp.getValue('playerState',3000));
   if(!/"PLAYER_STATE_PLAY"/.test(v)||!allowed()||conn!==expected){focusAt=0;return false;}
   if(!(await connections()).some(connected)||!allowed()||conn!==expected){focusAt=0;return false;}
   focusAt=Date.now();return true;
  }catch(e){focusAt=0;return false;}
 }
 let wakeStop=()=>{};
 Promise.resolve().then(run);
 return {done:done,position:position,seekTo:seconds=>{if(!allowed()||replacement||!seenPlaying||conn===null||!Number.isFinite(seconds)||seconds<0)return false;pendingSeek=seconds;return true;},verifyAudioFocus,replaceFile,ownsAudioFocus:()=>!stopped&&!replacement&&conn!==null&&focusAt>0&&Date.now()-focusAt<=1000,stop:r=>{stop(r);wakeStop();}};
}
module.exports={startNativeAudio:startNativeAudio};
