'use strict';
// Read only; the display host still needs a separate verified surface grant.
const {routeState}=require('./hud-route-state');
const SOURCES=[
 ['de.bmw.infotainment.navigation.guiding.Guidance','Main_Instance',{guidanceState:'guidance',guidingProvider:'provider'}],
 ['de.bmw.infotainment.a4a.carplay.CarPlayManager','CarPlayManagerInst1',{projectedGuidanceActive:'carPlay'}],
 ['de.bmw.infotainment.sdi.aap.androidautoprojectedmanager.AndroidAutoProjectedManager','AndroidAutoProjectedManagerInst1',{projectedGuidanceActive:'androidAuto'}],
];
function monotonicMs(){
 const t=process.hrtime();return t[0]*1000+t[1]/1000000;
}
function create(signals,clock){
 const timers=clock||{now:monotonicMs,set:setInterval,clear:clearInterval};
 const watches=SOURCES.map(()=>({handle:null,values:new Map()}));
 const listeners=new Set();
 let closed=false,last='unknown';
 function snapshot(){
  if(closed)return null;
  const now=timers.now(),out={fresh:true};
  for(let i=0;i<watches.length;i++){
   const {handle,values}=watches[i];
   // A watch may emit its initial value before resolving its handle. Keep
   // that value while setup is pending; it is not eligible until available.
   if(!handle){out.fresh=false;continue;}
   if(handle.available!==true||handle.error){values.clear();out.fresh=false;continue;}
   for(const name of Object.values(SOURCES[i][2])){
    const entry=values.get(name);
    if(!entry||now-entry.at<0||now-entry.at>4000){out.fresh=false;continue;}
    out[name]=entry.value;
   }
  }
  return out;
 }
 function notify(){
  const state=routeState(snapshot());
  if(state===last)return;
  last=state;
  for(const fn of listeners)try{fn();}catch(e){}
 }
 function stop(handle){if(handle&&typeof handle.shutdown==='function')Promise.resolve().then(()=>handle.shutdown()).catch(()=>{});}
 const ready=Promise.all(SOURCES.map(async ([iface,instance,fields],i)=>{
  const w=watches[i],handlers={};
  for(const field of Object.keys(fields))handlers[field]=value=>{
   if(closed)return;
   w.values.set(fields[field],{value,at:timers.now()});
   if(w.handle)notify();
  };
  try{
   const handle=await signals.watch(iface,instance,handlers,null,{pollMs:1500});
   if(closed)stop(handle);
   else{w.handle=handle;notify();}
  }catch(e){if(!closed)notify();}
 }));
 const heartbeat=timers.set(notify,200);
 if(heartbeat&&typeof heartbeat.unref==='function')heartbeat.unref();
 return {snapshot,ready,subscribe(fn){if(closed)return null;listeners.add(fn);return ()=>listeners.delete(fn);},
  close(){if(closed)return;closed=true;timers.clear(heartbeat);notify();listeners.clear();for(const w of watches)stop(w.handle);}};
}
module.exports={create};
