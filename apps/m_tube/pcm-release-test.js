'use strict';
// A controlled comparison of our ordinary OAP reference session and AudioManager
// read-only snapshots. Never disconnect a connection by its observed numeric ID.
function snapshot(report){
 const r=report||{},l=r.local||{},front=['IDLE','OCCUPIED'].includes(r.front)?r.front:'UNKNOWN';
 const occupants=Array.isArray(r.frontSources)?r.frontSources.slice(0,12).map(x=>({name:typeof x.name==='string'?x.name.slice(0,96):'UNKNOWN',id:x.id,connectionId:x.connectionId})): [];
 const c=(r.candidates||[]).find(x=>x.name==='OnlineEntertainment');
 return {catalog:r.catalog==='READABLE'?'READABLE':'UNKNOWN',front,occupants,smartx:l.state||'UNKNOWN',phase:l.phase||'UNKNOWN',online:r.online||'UNKNOWN',endpoint:c?c.state:'ENDPOINT_UNKNOWN'};
}
function classify(before,after){
 if(!before||!after||before.catalog!=='READABLE'||after.catalog!=='READABLE'||after.front==='UNKNOWN')return 'INCONCLUSIVE';
 if(after.front==='IDLE')return before.front==='OCCUPIED'?'FRONT_CLEARED':'FRONT_IDLE';
 return after.occupants.some(x=>x.name==='OapGenericMedia'||x.name==='OAPGenericMedia')?'OAP_STILL_PRESENT':'OTHER_OCCUPANT';
}
async function run(o){
 const report={state:'RUNNING',before:null,during:null,after:null,cleanup:'NOT_RUN',authorization:'UNVERIFIED',output:'NOT_TESTED'};
 const valid=()=>o.allowed()===true;
 if(!valid()||!o.idle()){report.state='BUSY';return report;}
 let token=null;
 try{
  report.before=snapshot(await o.scan());
  if(!valid()||!o.idle()){report.state='CANCELLED';return report;}
  token=await o.start();
  if(token===null){report.state='PROBE_UNAVAILABLE';return report;}
  if(valid())report.during=snapshot(await o.scan());
 }catch(e){report.state='SCAN_FAILED';}
 finally{
  if(token!==null){try{report.cleanup=await o.stopOwn(token);}catch(e){report.cleanup='STOP_FAILED';}}
 }
 if(!valid()){report.state='CANCELLED';return report;}
 if(token===null||report.state==='SCAN_FAILED')return report;
 try{
  // Read only; the platform may need a short time to retire the app's own lease.
  for(let i=0;i<3;i++){if(!valid()){report.state='CANCELLED';return report;}if(i)await o.delay(350);if(!valid()){report.state='CANCELLED';return report;}report.after=snapshot(await o.scan());if(report.after.front==='IDLE')break;}
  report.state=classify(report.during||report.before,report.after);
 }catch(e){report.state='SCAN_FAILED';}
 return report;
}
module.exports={snapshot,classify,run};
