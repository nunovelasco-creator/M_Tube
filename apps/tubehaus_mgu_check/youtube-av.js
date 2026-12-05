'use strict';
// Choose a public media route only after the native adapter allows playback.
// QuickJS classifies the metadata; HTTP denials and other errors never cause a retry.
const resolver=require('./resolver'),av=require('./av-session'),segmented=require('./sabr-network'),playerSource=require('./player-source');
function selectSource(mode,allowed,direct,sabr){
 if(mode!=='auto-quickjs')return mode==='sabr-quickjs'?sabr(allowed):direct(allowed);
 let closed=false,current=null;
 const active=()=>!closed&&allowed()===true;
 const promise=(async()=>{
  try{
  if(!active())throw Error('authorization-lost');
  current=sabr(active);
  const finish=async()=>{const value=await current.promise;if(!active())throw Error('authorization-lost');return value;};
  try{return await finish();}
  catch(e){
   if(!active()||!e||e.code!=='SEGMENTED_ROUTE_MISSING'||e.metadataKind!=='direct-metadata')throw e;
   current=direct(active);
   return await finish();
  }
  }finally{current=null;}
 })();
 return {promise:promise,cancel:()=>{closed=true;if(current)current.cancel();}};
}
function start(id,o){
 if(!o||o.presentationVerified!==true||typeof o.allowed!=='function'||o.allowed()!==true)
  throw Error('video-native-unavailable');
 const deps=resolver.dependencies(o.resolverOptions);
 return av.start(Object.assign({},o,{ffmpeg:deps.ffmpeg,resolve:allowed=>selectSource(o.source,allowed,
  permit=>playerSource.start(id,'av',Object.assign({},o.resolverOptions,{allowed:permit,quality:o.quality})),
  permit=>segmented.startup(id,{allowed:permit,quickjs:true,quality:resolver.qualityLimit(o.quality),dependencies:o.resolverOptions,transport:o.segmentTransport||o.transport}))
 }));
}
module.exports={start:start,selectSource:selectSource};
