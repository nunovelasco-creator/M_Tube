'use strict';
// App-owned direct acquisition boundary, inspired by Bube's documented separation
// of acquisition and playback. No Bube binaries, external account relay or cookies.
// A provider denial is propagated; it does not select an alternate identity or SABR.
const resolver=require('./resolver');
const DIRECT_MODE='direct';
function start(id,kind,o){
 if(kind!=='audio'&&kind!=='av')throw Error('unsupported-source-kind');
 if(!o||typeof o.allowed!=='function'||o.allowed()!==true)throw Error('authorization-lost');
 return resolver.resolve(id,Object.assign({},o,{kind:kind}));
}
module.exports={DIRECT_MODE:DIRECT_MODE,start:start};
