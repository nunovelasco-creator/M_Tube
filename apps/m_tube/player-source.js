'use strict';
// App-owned direct acquisition boundary, inspired by Bube's documented separation
// of acquisition and playback. No Bube binaries, external account relay or cookies.
// A provider denial is propagated; it does not select an alternate identity or SABR.
const resolver=require('./resolver');
const DIRECT_MODE='direct';
function start(id,kind,o){
 if(kind!=='audio'&&kind!=='av')throw Error('unsupported-source-kind');
 if(!o||typeof o.allowed!=='function'||o.allowed()!==true)throw Error('authorization-lost');
 const stage=kind==='audio'?'AUDIO_SOURCE':'VIDEO_SOURCE';
 function trace(code,level){if(typeof o.log==='function')try{o.log(stage,code,level);}catch(e){}}
 trace('DIRECT_START','INFO');
 let h;try{h=resolver.resolve(id,Object.assign({},o,{kind:kind}));}catch(e){trace(e.code||e.message,'ERROR');throw e;}
 if(typeof o.log!=='function')return h;
 return {cancel:()=>h.cancel(),promise:h.promise.then(v=>{trace('DIRECT_RESOLVED','INFO');return v;},e=>{trace(e.code||e.message,'ERROR');throw e;})};
}
module.exports={DIRECT_MODE:DIRECT_MODE,start:start};
