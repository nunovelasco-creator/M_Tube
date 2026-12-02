'use strict';
// Independent read-only observation of BMW signals; does not change any vehicle setting.
// Native power-state semantics and independent renderer interlock still require bench verification.
const FIELDS={
 speed:{iface:'de.bmw.infotainment.vehicle.Vehicle2',instance:'1',field:'statusCarSpeed2',parse:v=>{const x=v&&v.speedVehicleCentreOfGravity;return Number.isInteger(x)&&x>=0&&x<65535?x:null;}},
 gearbox:{iface:'de.bmw.infrastructure.VehicleInformation',instance:'1',field:'statusGearboxDrive',parse:v=>{const x=v&&v.statusActualStageDrive;return x===1||x==='P'?'P':x===undefined||x===null?null:'not-P';}},
 selection:{iface:'de.bmw.infrastructure.VehicleInformation',instance:'1',field:'DataPowerTrain2',parse:v=>{const x=v&&v.statusGearSelectionDrive;return x===3||x==='P'?'P':x===undefined||x===null?null:'not-P';}},
 brake:{iface:'de.bmw.infotainment.vehicle.CDS',instance:'1',field:'statusHandBrake',parse:v=>{const x=v&&v.statusContactHandBrake;return x===2||x==='HANDBREMSE_ANGEZOGEN'?'applied':x===1||x==='HANDBREMSE_GELOEST'?'released':null;}},
 condition:{iface:'de.bmw.infrastructure.VehicleCondition',instance:'1',field:'VehicleCondition',parse:v=>{const x=v&&v.statusConditionVehicle;return [1,2,3,5,7,'PARKEN_BN_NIO','PARKEN_BN_IO','STANDFUNKTIONEN_KUNDE_NICHT_IM_FZG','WOHNEN','PRUEFEN_ANALYSE_DIAGNOSE'].indexOf(x)>=0?'not-ready':[8,10,12,'FAHRBEREITSCHAFT_HERSTELLEN','FAHREN','FAHRBEREITSCHAFT_BEENDEN'].indexOf(x)>=0?'drive-ready':null;}},
 power:{iface:'de.bmw.infotainment.lifecycle.lifecycle.Lifecycle',instance:'Front',field:'powerStateDetailed',parse:v=>{try{const s=JSON.stringify(v);return typeof s==='string'&&s.length<=512?s:null;}catch(e){return null;}}}
};
function createState(o){
 o=o||{};const now=o.now||Date.now,maxAge=1500,values=Object.create(null),veto=Object.create(null);
 function invalidate(key){delete values[key];}
 function negative(key,v){const x=FIELDS[key].parse(v);if(key==='gearbox'||key==='selection'){if(x==='P')delete veto[key];else{veto[key]=true;invalidate(key);}}else if(key==='speed'?x!==0:key==='brake'?x!=='applied':true)invalidate(key);}
 function observe(key,v,started){
  if(!Object.prototype.hasOwnProperty.call(FIELDS,key))throw Error('Unknown signal');
  const t=now(),x=FIELDS[key].parse(v);
  if(x===null||!Number.isFinite(started)||started>t||t-started>maxAge){invalidate(key);return false;}
  if(key==='gearbox'||key==='selection'){if(x==='P')delete veto[key];else veto[key]=true;}
  values[key]={value:x,at:started};return true;
 }
 function value(k){const v=values[k],t=now();return v&&t>=v.at&&t-v.at<=maxAge?v.value:null;}
 function snapshot(){const s=value('speed'),g=value('gearbox'),p=value('selection'),brake=value('brake');
  // When the platform port is absent, use positive, freshly read native BMW park evidence and an independent brake signal. An unavailable second gear getter is not treated as P. Any contradictory gear notification vetoes until a positive observation.
  const condition=value('condition');
  // Alternative positive OEM evidence: propulsion not ready + applied parking brake + fresh zero speed.
  // Never authorize an unknown condition or an explicitly non-P selector through this route.
  const nativeParked=s===0&&brake==='applied'&&(g==='P'||p==='P'||condition==='not-ready')&&g!=='not-P'&&p!=='not-P'&&!veto.gearbox&&!veto.selection;
  return {speedKmh:s===null?null:s/64,gearbox:g,selection:p,brake:brake,condition:condition,power:value('power'),parked:s===0&&g==='P'&&p==='P'&&!veto.gearbox&&!veto.selection,nativeParked:nativeParked};}
 return {observe:observe,invalidate:invalidate,negative:negative,snapshot:snapshot,clear:()=>{Object.keys(values).forEach(invalidate);Object.keys(veto).forEach(k=>delete veto[k]);}};
}
// A bounded, non-overlapping read loop. Do not refresh authorization with an un-timestamped
// notification; notifications can only invalidate a contradictory observation immediately.
function watchVehicle(ctx,onChange){
 const state=createState(),sig=ctx.signals;
 let running=false,generation=0,timer=null,expiry=null,proxies=[];
 function publish(){if(onChange)onChange(state.snapshot());}
 function stop(){
  running=false;generation++;clearTimeout(timer);timer=null;clearInterval(expiry);expiry=null;state.clear();
  const old=proxies;proxies=[];old.forEach(p=>{try{Promise.resolve(p.shutdown&&p.shutdown()).catch(()=>{});}catch(e){}});publish();
 }
 async function start(){
  if(running||!sig||typeof sig.proxy!=='function'||typeof sig.onAvailable!=='function')return;
  running=true;const g=++generation;
  expiry=setInterval(publish,250);
  const live=()=>running&&generation===g;
  const groups=[];
  for(const key of Object.keys(FIELDS)){
   const f=FIELDS[key];let group=groups.find(x=>x.iface===f.iface&&x.instance===f.instance);
   if(!group){group={iface:f.iface,instance:f.instance,keys:[],p:null,available:false,epoch:0,revisions:Object.create(null),readable:null};groups.push(group);}
   group.keys.push(key);
  }
  function invalidate(group){group.epoch++;group.keys.forEach(state.invalidate);publish();}
  for(const group of groups){
   try{
    const p=await sig.proxy(group.iface,group.instance);
    if(!live()){try{await Promise.resolve(p.shutdown&&p.shutdown());}catch(e){}return;}
    group.p=p;proxies.push(p);
    // Avoid invoking an event-only field's nonexistent getter, as the real App Kit does.
    if(typeof sig.loadConfig==='function'){try{const cfg=sig.loadConfig(group.iface);if(cfg&&cfg.fields)group.readable=group.keys.filter(k=>cfg.fields[FIELDS[k].field]&&cfg.fields[FIELDS[k].field].getter);}catch(e){group.readable=[];}}
    await sig.onAvailable(p,on=>{if(!live())return;const available=on===true;if(group.available!==available){group.available=available;invalidate(group);}});
    if(!live())return;
    if(typeof sig.on==='function')for(const key of group.keys){
     try{await sig.on(p,FIELDS[key].field,v=>{if(!live())return;const x=FIELDS[key].parse(v);if(!group.available)return;group.revisions[key]=(group.revisions[key]||0)+1;const good=key==='speed'?x===0:key==='brake'?x==='applied':key==='condition'?x==='not-ready':key==='power'?x!==null:x==='P';if(good)state.observe(key,v,Date.now());else state.negative(key,v);if(key==='condition'&&x==='drive-ready')state.invalidate('condition');publish();});}catch(e){}
     if(!live())return;
    }
   }catch(e){if(!live())return;invalidate(group);}
  }
  async function poll(){
   if(!live())return;
   await Promise.all(groups.map(async group=>{
    if(!group.p||!group.available){invalidate(group);return;}
    await Promise.all((group.readable||group.keys).map(async key=>{
     if(!live()||!group.available)return;
     const started=Date.now(),epoch=group.epoch,revision=group.revisions[key]||0;
     try{const v=await group.p.getValue(FIELDS[key].field,700);if(live()&&group.available&&epoch===group.epoch&&revision===(group.revisions[key]||0))state.observe(key,v,started);}
     catch(e){if(live()&&revision===(group.revisions[key]||0))state.invalidate(key);}
    }));
   }));
   if(live()){publish();timer=setTimeout(()=>poll().catch(()=>{if(live())stop();}),500);}
  }
  if(live())poll().catch(()=>{if(live())stop();});
 }
 return {start:start,stop:stop,snapshot:state.snapshot};
}
module.exports={createState:createState,watchVehicle:watchVehicle};
