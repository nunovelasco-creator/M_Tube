import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import http from 'node:http';import {EventEmitter} from 'node:events';import {Readable} from 'node:stream';import {execFile,execFileSync} from 'node:child_process';import {promisify} from 'node:util';
import relay from '../apps/tubehaus_mgu/media-relay.js';import resolver from '../apps/tubehaus_mgu/resolver.js';import aac from '../apps/tubehaus_mgu/aac-file.js';
const run=promisify(execFile);
test('adaptive selection keeps video and audio tracks independent without video size limit',()=>{
 const id='abcdefghijk',base='https://rr1.googlevideo.com/videoplayback?id=';
 const s=resolver.chooseAV({id,formats:[{ext:'mp4',protocol:'https',vcodec:'avc1.42001E',acodec:'none',height:720,fps:24,filesize:120000000,url:base+'video'},{ext:'m4a',protocol:'https',vcodec:'none',acodec:'mp4a.40.2',abr:128,url:base+'audio'}]},id);
 assert.equal(s.url,base+'video');assert.equal(s.audioUrl,base+'audio');
});
test('actual decoder reads a seekable remote MP4 through bounded progressive range relay',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-range-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const file=path.join(dir,'source.mp4');
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=320x180:rate=24','-t','5','-c:v','libx264','-pix_fmt','yuv420p',file]);
 const data=fs.readFileSync(file),ranges=[];
 const transport={get(options,cb){const q=new EventEmitter();let stream;let dead=false;q.setTimeout=()=>q;q.destroy=()=>{if(dead)return;dead=true;if(stream)stream.destroy();q.emit('close');};setImmediate(()=>{if(dead)return;const range=options.headers.Range;const from=range?Number(range.slice(6).split('-')[0]):0;const end=range&&range.split('-')[1]?Math.min(Number(range.split('-')[1]),data.length-1):data.length-1;ranges.push(from);
 stream=Readable.from([data.subarray(from,end+1)]);stream.statusCode=range?206:200;stream.headers={'content-type':'video/mp4','content-length':String(end-from+1),'content-range':'bytes '+from+'-'+end+'/'+data.length};stream.on('close',()=>q.destroy());cb(stream);});return q;}};
 const bridge=relay.start({url:'https://rr1.googlevideo.com/videoplayback?id=test',allowed:()=>true,transport});t.after(()=>bridge.stop());const url=await bridge.ready;
 const ff=process.env.TUBEHAUS_FFMPEG||'ffmpeg';
 const {stdout}=await run(ff,['-nostdin','-hide_banner','-loglevel','error','-protocol_whitelist','http,tcp,file,pipe','-f','mov','-i',url,'-map','0:v:0','-an','-t','1','-vf','fps=24,scale=320:180,format=yuv420p','-c:v','rawvideo','-f','rawvideo','pipe:1'],{encoding:'buffer',maxBuffer:4*1024*1024,timeout:30000});
 assert.equal(stdout.length,320*180*3/2*24);assert.ok(ranges.some(x=>x>0),'MP4 moov at end requires a nonzero range');
 const audio=path.join(dir,'audio.m4a');execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t','2','-c:a','aac','-movflags','+faststart',audio]);
 assert.deepEqual(aac.infoFile(audio),aac.info(fs.readFileSync(audio)));
});
