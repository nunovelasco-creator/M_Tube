'use strict';
// A single optional media-button subscription; never used for playback permission.
const IFACE='de.bmw.infotainment.controlelements.SteeringWheelPushButton';
function create(o){
 let desired=false,epoch=0,sub=null,serial=Promise.resolve();
 function chain(fn){const next=serial.then(fn,fn);serial=next.catch(()=>{});return next;}
 function reset(){try{o.reset();}catch(e){}}
 async function release(s){if(s&&typeof s.shutdown==='function')try{await s.shutdown();}catch(e){}}
 function start(){
  if(desired||!o.signals||typeof o.signals.watch!=='function')return serial;
  desired=true;const token=++epoch;reset();
  return chain(async()=>{
   if(!desired||token!==epoch)return false;
   try{
    const s=await o.signals.watch(IFACE,'1',{statusSearchSwitch1:v=>{if(desired&&token===epoch)o.event(v);}},o.log);
    if(!desired||token!==epoch){await release(s);return false;}
    sub=s;return true;
   }catch(e){if(token===epoch){desired=false;reset();}return false;}
  });
 }
 function stop(){
  desired=false;epoch++;reset();
  return chain(async()=>{const s=sub;sub=null;await release(s);});
 }
 return {start:start,stop:stop};
}
module.exports={create:create,IFACE:IFACE};
