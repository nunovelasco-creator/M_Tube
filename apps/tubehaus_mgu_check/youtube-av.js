'use strict';
// Direct public media source for a verified native presentation adapter.
// This module cannot supply or override the platform's display authorization.
const resolver=require('./resolver'),av=require('./av-session');
function start(id,o){
 if(!o||o.presentationVerified!==true||typeof o.allowed!=='function'||o.allowed()!==true)
  throw Error('video-native-unavailable');
 const deps=resolver.dependencies(o.resolverOptions);
 return av.start(Object.assign({},o,{ffmpeg:deps.ffmpeg,resolve:allowed=>
  resolver.resolve(id,Object.assign({},o.resolverOptions,{allowed:allowed,kind:'av',quality:o.quality}))
 }));
}
module.exports={start:start};
