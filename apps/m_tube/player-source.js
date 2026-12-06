'use strict';
// App-owned direct acquisition boundary, inspired by Bube's documented separation
// of acquisition and playback. No Bube binaries, external account relay or cookies.
// A provider denial is propagated; it does not select an alternate identity or SABR.
const resolver=require('./resolver'),availability=require('./source-availability');
const DIRECT_MODE='direct';
function start(id,kind,o){
 if(kind!=='audio'&&kind!=='av')throw Error('unsupported-source-kind');
 if(!o||typeof o.allowed!=='function'||o.allowed()!==true)throw Error('authorization-lost');
 const stage=kind==='audio'?'AUDIO_SOURCE':'VIDEO_SOURCE';
 function trace(code,level){if(typeof o.log==='function')try{o.log(stage,code,level);}catch(e){}}
 trace('DIRECT_START','INFO');
 let h;try{h=resolver.resolve(id,Object.assign({},o,{kind:kind}));}catch(e){trace(e.code||e.message,'ERROR');throw e;}
 let pending=null,closed=false;
 const permit=()=>!closed&&o.allowed()===true;
 const promise=h.promise.then(v=>{
  if(!permit())throw Error('authorization-lost');
  trace('DIRECT_RESOLVED','INFO');
  pending=availability.wait(v,{allowed:permit,clock:o.availabilityClock,log:trace});
  return pending.promise;
 }).then(v=>{pending=null;if(!permit())throw Error('authorization-lost');return v;},e=>{pending=null;trace(e.code||e.message,'ERROR');throw e;});
 return {cancel:()=>{closed=true;if(pending)pending.cancel();h.cancel();},promise:promise};
}
module.exports={DIRECT_MODE:DIRECT_MODE,start:start};
