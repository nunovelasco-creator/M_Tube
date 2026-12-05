'use strict';
// Check the real binaries used by the target, with the old Node runtime.
// No hardware signals, changes to privileges or activation of Store packages.
const assert=require('assert'),cp=require('child_process'),fs=require('fs'),path=require('path');
const ffmpeg=process.env.TUBEHAUS_FFMPEG,browser=process.env.TUBEHAUS_CHROMIUM;
function run(bin,args){
 const r=cp.spawnSync(bin,args,{encoding:'utf8',timeout:15000,maxBuffer:2*1024*1024});
 if(r.status!==0)throw Error('Runtime failed: '+path.basename(bin)+' '+args.join(' ')+' '+String(r.error||r.stderr||'').slice(0,1000));
 return r.stdout;
}
assert(process.getuid()!==0);
const runtime=require('../../apps/tubehaus_mgu_check/mgu-engine-runtime').locate();
assert(runtime&&runtime.version==='0.1.0'&&runtime.binary===browser,'installed engine path and immutable sandbox must match the runtime selector');
for(const p of [ffmpeg,browser]){assert(path.isAbsolute(p));fs.accessSync(p,fs.constants.X_OK);}
assert(/Chromium|Chrome/.test(run(browser,['--version'])));
assert(/ffmpeg version/.test(run(ffmpeg,['-version'])));
const muxers=run(ffmpeg,['-hide_banner','-muxers']),demuxers=run(ffmpeg,['-hide_banner','-demuxers']),protocols=run(ffmpeg,['-hide_banner','-protocols']);
assert(/^\s*E\s+mp4\s/m.test(muxers),'MP4 muxer required');
assert(/mov,mp4/.test(demuxers),'MP4 demuxer required');
assert(/matroska,webm/.test(demuxers),'WebM demuxer required');
for(const p of ['http','tcp','pipe'])assert(new RegExp('^\\s*'+p+'\\s*$','m').test(protocols),p+' protocol required');
console.log('Packaged native runtime verified under Node '+process.version+': actual FFmpeg has required muxers, demuxers and protocols; Chromium wrapper launched.');
