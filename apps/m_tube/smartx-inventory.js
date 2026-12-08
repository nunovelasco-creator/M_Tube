'use strict';
// Inventory only: no route connection, PCM open, write or permission changes.
const fs=require('fs'),path=require('path');
const AM='org.genivi.am.commandinterface.CommandControl';
const id=n=>Number.isInteger(n)&&n>=0&&n<=65535;
const name=n=>typeof n==='string'&&/^[A-Za-z0-9][A-Za-z0-9_. +:-]{0,95}$/.test(n)?n:null;
function rows(v,keys){if(Array.isArray(v)&&v.length<=256)return v;if(!v||v.amError!==undefined&&![0,'E_OK'].includes(v.amError))throw Error('catalog');for(const k of keys)if(Array.isArray(v[k])&&v[k].length<=256)return v[k];throw Error('catalog');}
function family(n){n=n.replace(/[^a-z0-9]/gi,'').toLowerCase();if(/onlineentertainment/.test(n))return 'ONLINE_ENTERTAINMENT';if(/usb/.test(n))return 'USB';if(/carlife/.test(n))return 'CARLIFE';if(/androidauto|aapmedia|aapgenericmedia/.test(n))return 'ANDROID_AUTO';if(/carplay/.test(n))return 'CARPLAY';if(/oapgenericmedia/.test(n))return 'OAP';if(/mtubemedia/.test(n))return 'M_TUBE';if(/bluetooth|a2dp/.test(n))return 'BLUETOOTH';if(/radio|tuner|fmdab/.test(n))return 'RADIO';return 'OTHER';}
function priority(x){return x.family==='ONLINE_ENTERTAINMENT'?0:x.family==='USB'?1:2;}
function availability(s){const a=s.availability,v=a&&typeof a==='object'?a.availability:a;return [1,'A_AVAILABLE'].includes(v)?'AVAILABLE':[2,'A_UNAVAILABLE'].includes(v)?'UNAVAILABLE':'UNKNOWN';}
function inspectLocal(io){
 const result={state:'UNKNOWN',phase:'STAT',entries:[],truncated:false};const dir='/run/smartx';
 try{
  const d=io.lstatSync(dir);if(!d.isDirectory()||d.isSymbolicLink())return result;
  result.phase='LIST';
  const names=io.readdirSync(dir).filter(n=>typeof n==='string'&&/^smartx_[A-Za-z0-9_.-]{1,160}$/.test(n)).sort();
  result.state='READABLE';result.phase='OK';result.truncated=names.length>128;
  for(const n of names.slice(0,128)){
   try{const p=path.join(dir,n),st=io.lstatSync(p);if(st.isSymbolicLink())continue;
    const type=st.isFIFO()?'FIFO':st.isFile()?(/\.lock$/.test(n)?'LOCK':'FILE'):st.isSocket()?'SOCKET':'OTHER';
    let access='NO_RW';try{io.accessSync(p,fs.constants.R_OK|fs.constants.W_OK);access='RW_BITS';}catch(e){}
    result.entries.push({name:n.slice(7,103),family:family(n),type,access});
   }catch(e){}
  }
 }catch(e){result.state=e&&['EACCES','EPERM'].includes(e.code)?'DENIED':e&&e.code==='ENOENT'?'MISSING':'UNKNOWN';}
 result.entries.sort((a,b)=>priority(a)-priority(b)||a.name.localeCompare(b.name));
 return result;
}
async function scan(sig,io){
 const local=inspectLocal(io||fs),result={catalog:'UNKNOWN',phase:'PROXY',front:'UNKNOWN',sources:[],local,online:'UNKNOWN',output:'UNVERIFIED',frontSources:[],candidates:[]};let p;
 try{
  if(!sig||typeof sig.proxy!=='function'||typeof sig.call!=='function')return result;
  p=await sig.proxy(AM,'1');const call=m=>sig.call(p,m,{},1800);
  result.phase='SOURCES';
  const sources=rows(await call('getListMainSources'),['listMainSources']);
  result.phase='SINKS';
  const sinks=rows(await call('getListMainSinks'),['listMainSinks']);
  result.phase='CONNECTIONS';
  let links;try{links=rows(await call('getListMainConnections'),['listConnections','listMainConnections']);}
  catch(e){if(typeof p.getValue!=='function')throw e;links=rows(await p.getValue('listOfMainConnections',1800),['listOfMainConnections','listConnections','listMainConnections']);}
  result.phase='VALIDATE';
  if(links.some(x=>!x||!id(x.sourceID)||!id(x.sinkID)||x.connectionState===undefined))return result;
  const front=sinks.filter(s=>s&&id(s.sinkID)&&/^mediasink.?front$/i.test(s.name||''));
  const dest=front.length===1?front[0].sinkID:null;
  const live=links.filter(c=>![4,'CS_DISCONNECTED'].includes(c.connectionState));
  result.front=dest===null?'UNKNOWN':live.some(c=>c.sinkID===dest)?'OCCUPIED':'IDLE';
  result.sources=sources.filter(s=>s&&id(s.sourceID)&&name(s.name)&&sources.filter(x=>x&&x.sourceID===s.sourceID).length===1).map(s=>({id:s.sourceID,name:name(s.name),family:family(s.name),availability:availability(s),connection:live.some(c=>c.sourceID===s.sourceID)?'ACTIVE_OR_PENDING':'NO_LINK'})).sort((a,b)=>priority(a)-priority(b)||a.id-b.id);
  result.frontSources=dest===null?[]:live.filter(c=>c.sinkID===dest).map(c=>{const matches=result.sources.filter(s=>s.id===c.sourceID);return {id:c.sourceID,name:matches.length===1?matches[0].name:'UNKNOWN',connectionId:id(c.mainConnectionID)?c.mainConnectionID:null};});
  const online=sources.filter(x=>x&&name(x.name)&&family(x.name)==='ONLINE_ENTERTAINMENT');
  const one=online.length===1&&id(online[0].sourceID)&&sources.filter(x=>x&&x.sourceID===online[0].sourceID).length===1;
  if(!online.length)result.online='NOT_ADVERTISED';else if(!one)result.online='AMBIGUOUS';else if(availability(online[0])!=='AVAILABLE')result.online='UNAVAILABLE_OR_UNKNOWN';else if(result.front==='UNKNOWN')result.online='FRONT_UNKNOWN';else if(live.some(c=>c.sourceID===online[0].sourceID)||result.front==='OCCUPIED')result.online='OCCUPIED';else result.online='ADVERTISED_IDLE';
  result.catalog='READABLE';result.phase='OK';
 }catch(e){}finally{if(p&&typeof p.shutdown==='function')try{await p.shutdown();}catch(e){}result.candidates=require('./pcm-candidate-inventory').assess(result);}
 return result;
}
// Compare snapshots without inferring that a similarly named file is the same route.
function compare(report,previous){
 if(!previous)return report;
 function changes(next,old,key,fields){const before=new Map(old.map(x=>[key(x),x]));return next.map(x=>{const y=before.get(key(x));return Object.assign({},x,{changed:!y||fields.some(k=>x[k]!==y[k])});});}
 return Object.assign({},report,{sources:changes(report.sources,previous.sources,x=>x.id+':'+x.name,['availability','connection']),local:Object.assign({},report.local,{entries:changes(report.local.entries,previous.local.entries,x=>x.name,['type','access'])})});
}
module.exports={scan,inspectLocal,family,compare};
