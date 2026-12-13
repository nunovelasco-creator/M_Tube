'use strict';
// Read-only AudioManager inventory. Classify labels, not guessed instance IDs.
// Source names and unrelated connection information never leave the module.
const AM='org.genivi.am.commandinterface.CommandControl';
function id(n){return Number.isInteger(n)&&n>=0&&n<=65535;}
function rows(reply,keys){if(!reply||(reply.amError!==0&&reply.amError!=='E_OK'))throw Error('catalog unavailable');for(const k of keys)if(Array.isArray(reply[k])&&reply[k].length<=256)return reply[k];throw Error('catalog unavailable');}
function type(name){const n=typeof name==='string'?name.replace(/[^a-z0-9]/gi,'').toLowerCase():'';if(!n)return 'UNKNOWN';if(/^(androidauto|aapmedia|aapgenericmedia)/.test(n))return 'ANDROID_AUTO';if(/^carplay/.test(n))return 'CARPLAY';if(/^oapgenericmedia$/.test(n))return 'OAP';return 'OTHER';}
async function scan(sig,options){
 if(!sig||typeof sig.proxy!=='function'||typeof sig.call!=='function')return [{code:'ROUTE_CATALOG_UNAVAILABLE',level:'ERROR'}];
 let p;
 try{
  p=await sig.proxy(AM,'1');const call=m=>sig.call(p,m,{},1800);
  const sources=rows(await call('getListMainSources'),['listMainSources']);
  const sinks=rows(await call('getListMainSinks'),['listMainSinks']);
  let links;
  try{links=rows(await call('getListMainConnections'),['listConnections','listMainConnections']);}
  catch(e){
   if(typeof p.getValue!=='function')throw e;
   const reply=await p.getValue('listOfMainConnections',1800);
   if(Array.isArray(reply)&&reply.length<=256)links=reply;
   else if(reply&&typeof reply==='object'&&reply.amError===undefined){
    const value=reply.listOfMainConnections||reply.listMainConnections||reply.listConnections;
    if(!Array.isArray(value)||value.length>256)throw Error('catalog unavailable');links=value;
   }else links=rows(reply,['listOfMainConnections','listMainConnections','listConnections']);
  }
  const front=sinks.filter(s=>s&&id(s.sinkID)&&typeof s.name==='string'&&/^mediasink.?front$/i.test(s.name));
  if(front.length!==1)throw Error('front catalog unavailable');
  const out=[];
  for(const c of links){
   if(!c||!id(c.sourceID)||c.sinkID!==front[0].sinkID||!(c.connectionState===2||c.connectionState==='CS_CONNECTED'))continue;
   const source=sources.filter(s=>s&&s.sourceID===c.sourceID);
   const name=type(source.length===1?source[0].name:null);
   out.push({code:'ROUTE_'+name+'_S'+c.sourceID+'_D'+c.sinkID,level:'INFO'});
   if(out.length>=12)break;
  }
  if(!out.length)out.push({code:'ROUTE_NO_ACTIVE',level:'INFO'});
  if(options&&options.pcm===true){
   // A name alone is not proof of a route to the speakers. Only a
   // dedicated app source can be considered, never a projection or OEM source.
   const dedicated=sources.filter(s=>s&&typeof s.name==='string'&&/^m[_ -]?tube.?media$/i.test(s.name));
   const one=dedicated.length===1&&id(dedicated[0].sourceID)&&sources.filter(s=>s&&s.sourceID===dedicated[0].sourceID).length===1;
   let code='PCM_SOURCE_NOT_ADVERTISED';
   if(dedicated.length&&!one)code='PCM_SOURCE_AMBIGUOUS';
   else if(one){
    const src=dedicated[0],dest=front[0];
    const available=x=>{const a=x.availability;return (a&&typeof a==='object'?a.availability:a)==='A_AVAILABLE'||(a&&typeof a==='object'?a.availability:a)===1;};
    if(!available(src)||!available(dest))code='PCM_SOURCE_UNAVAILABLE';
    else if(links.some(c=>c&&(c.sourceID===src.sourceID||c.sinkID===dest.sinkID)&&c.connectionState!==4&&c.connectionState!=='CS_DISCONNECTED'))code='PCM_FRONT_OCCUPIED';
    else code='PCM_SOURCE_ADVERTISED';
   }
   out.push({code:code,level:code==='PCM_SOURCE_ADVERTISED'?'INFO':'ERROR'});
   // Always report that a catalogue check is not an output/volume test.
   // CarLife is a shared OEM media source, not a dedicated app source.
   // Inventory only: no connect, availability changes, PCM open or lock changes.
   const car=sources.filter(s=>s&&s.name==='CarLifeMedia');
   const unique=car.length===1&&id(car[0].sourceID)&&sources.filter(s=>s&&s.sourceID===car[0].sourceID).length===1;
   const availability=x=>{const a=x.availability;return (a&&typeof a==='object'?a.availability:a);};
   const available=x=>[1,'A_AVAILABLE'].includes(availability(x));
   let state='PCM_CARLIFE_MISSING';
   if(car.length&&!unique)state='PCM_CARLIFE_AMBIGUOUS';
   else if(unique){
    if(!available(car[0])||!available(front[0]))state='PCM_CARLIFE_UNAVAILABLE';
    else if(links.some(c=>!c||!id(c.sourceID)||!id(c.sinkID)||c.connectionState===undefined))state='PCM_CARLIFE_STATE_UNKNOWN';
    else if(links.some(c=>(c.sourceID===car[0].sourceID||c.sinkID===front[0].sinkID)&&c.connectionState!==4&&c.connectionState!=='CS_DISCONNECTED'))state='PCM_CARLIFE_OCCUPIED';
    else state='PCM_CARLIFE_FREE';
   }
   out.push({code:state,level:state==='PCM_CARLIFE_FREE'?'INFO':'ERROR'});
   out.push({code:'PCM_OUTPUT_UNVERIFIED',level:'INFO'});
  }
  return out;
 }catch(e){return [{code:'ROUTE_CATALOG_UNAVAILABLE',level:'ERROR'}];}
 finally{if(p&&typeof p.shutdown==='function')try{await p.shutdown();}catch(e){}}
}
module.exports={scan:scan};
