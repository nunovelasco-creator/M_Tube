'use strict';
// Read-only AudioManager inventory. Classify labels, not guessed instance IDs.
// Source names and unrelated connection information never leave the module.
const AM='org.genivi.am.commandinterface.CommandControl';
function id(n){return Number.isInteger(n)&&n>=0&&n<=65535;}
function rows(reply,keys){if(!reply||(reply.amError!==0&&reply.amError!=='E_OK'))throw Error('catalog unavailable');for(const k of keys)if(Array.isArray(reply[k])&&reply[k].length<=256)return reply[k];throw Error('catalog unavailable');}
function type(name){const n=typeof name==='string'?name.replace(/[^a-z0-9]/gi,'').toLowerCase():'';if(!n)return 'UNKNOWN';if(/^(androidauto|aapmedia|aapgenericmedia)/.test(n))return 'ANDROID_AUTO';if(/^carplay/.test(n))return 'CARPLAY';if(/^oapgenericmedia$/.test(n))return 'OAP';return 'OTHER';}
async function scan(sig){
 if(!sig||typeof sig.proxy!=='function'||typeof sig.call!=='function')return [{code:'ROUTE_CATALOG_UNAVAILABLE',level:'ERROR'}];
 let p;
 try{
  p=await sig.proxy(AM,'1');const call=m=>sig.call(p,m,{},1800);
  const sources=rows(await call('getListMainSources'),['listMainSources']);
  const sinks=rows(await call('getListMainSinks'),['listMainSinks']);
  const links=rows(await call('getListMainConnections'),['listConnections','listMainConnections']);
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
  return out.length?out:[{code:'ROUTE_NO_ACTIVE',level:'INFO'}];
 }catch(e){return [{code:'ROUTE_CATALOG_UNAVAILABLE',level:'ERROR'}];}
 finally{if(p&&typeof p.shutdown==='function')try{await p.shutdown();}catch(e){}}
}
module.exports={scan:scan};
