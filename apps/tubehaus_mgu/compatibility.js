'use strict';
const fs=require('fs');
const path=require('path');
// Read-only compatibility report. No subprocess, network access, identifiers or telemetry.
// Capability presence is not proof of working playback or vehicle authorization.
function checkCompatibility(o){
 const ctx=o.ctx||{},gpu=ctx.display&&ctx.display.gpu,obs=o.vehicle||{};
 const io=o.fs||fs,env=o.env||process.env,version=o.nodeVersion||process.versions.node;
 function executable(name){
  const paths=String(env.PATH||'').split(path.delimiter).filter(p=>path.isAbsolute(p)).slice(0,64);
  return paths.some(p=>{try{const file=path.join(p,name);return io.statSync(file).isFile()&&(io.accessSync(file,fs.constants.X_OK),true);}catch(e){return false;}});
 }
 function bundledDecoder(){try{const file='/var/opt/tubehaus-player/current/tubehaus-ffmpeg';return io.statSync(file).isFile()&&(io.accessSync(file,fs.constants.X_OK),true);}catch(e){return false;}}
 function result(id,state){return {id:id,state:state};}
 const api=ctx.signals;
 const renderer=!!(gpu&&gpu.ready===true&&gpu.native===true&&gpu.info&&gpu.info.frontGate===true);
 const area=gpu&&gpu.area;
 const size=area&&Number.isInteger(area.w)&&Number.isInteger(area.h)&&area.w>0&&area.h>0?{width:area.w,height:area.h}:null;
 const versionOk=/^8\.(?:[7-9]|1\d|[2-9]\d)(?:\.|$)/.test(version);
 return {nodeVersion:version,viewport:size,checks:[
  result('runtime',versionOk?'present':'unverified'),
  result('renderer',renderer?'present':'unverified'),
  result('videoRenderer',renderer&&gpu.info.video===true?'present':'unverified'),
  result('decoder',(executable('ffmpeg')||bundledDecoder())?'present':'unverified'),
  result('signals',api&&typeof api.proxy==='function'&&typeof api.onAvailable==='function'?'present':'unverified'),
  result('speedSignal',typeof obs.speedKmh==='number'&&Number.isFinite(obs.speedKmh)?'present':'unverified'),
  result('gearSignal',(obs.gearbox||obs.selection)?'present':'unverified'),
  result('powerSignal',obs.power!==null&&obs.power!==undefined?'present':'unverified'),
  result('platformAuth',(ctx.mediaAuthorization&&typeof ctx.mediaAuthorization.allowed==='function')||obs.nativeParked===true?'present':'unverified')
 ]};
}
module.exports={checkCompatibility:checkCompatibility};
