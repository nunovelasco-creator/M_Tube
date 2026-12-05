'use strict';
// Browser direct-source adapter. The ordinary metadata route must exist;
// missing/segmented metadata and HTTP denials are not alternate identities.
const page=require('./quickjs-public-page'),resolver=require('./resolver');
function start(item,allowed,quality,options){
 options=options||{};
 let stopped=false,current=null;
 const active=()=>{try{return !stopped&&allowed()===true;}catch(e){return false;}};
 const promise=(async()=>{
  try{
  if(!active())throw Error('browser-source-cancelled');
  current=page.start(item.id,{allowed:active,dependencies:options,transport:options.transport});
  const metadata=await current.promise;
  if(!active())throw Error('browser-source-cancelled');
  if(metadata.kind!=='direct-metadata')throw Error('browser-direct-source-unavailable');
  current=resolver.resolve(item.id,Object.assign({},options,{kind:'av',allowed:active,quality:quality}));
  const source=await current.promise;
  if(!active())throw Error('browser-source-cancelled');
  return source;
  }finally{current=null;}
 })();
 return {promise:promise,cancel:()=>{stopped=true;if(current)current.cancel();}};
}
module.exports={start:start};
