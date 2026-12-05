'use strict';
const segmented=require('./sabr-network'),resolver=require('./resolver'),select=require('./youtube-av').selectSource;
function start(item,allowed,quality,options){
 options=options||{};
 return select('auto-quickjs',allowed,
  permit=>resolver.resolve(item.id,Object.assign({},options,{kind:'av',allowed:permit,quality:quality})),
  permit=>segmented.startupContinuous(item.id,{allowed:permit,quickjs:true,quality:resolver.qualityLimit(quality),dependencies:options,transport:options.transport}));
}
module.exports={start:start};
