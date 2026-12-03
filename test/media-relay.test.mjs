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

test('V3.3 chooses actual 2160p VP9 or AV1 when offered; manual quality remains effective',()=>{
 const id='abcdefghijk',base='https://rr1.googlevideo.com/videoplayback?id=';
 const mk=(height,vcodec,ext)=>({height,vcodec,ext,protocol:'https',acodec:'none',fps:60,url:base+height+vcodec});
 const audio={ext:'m4a',protocol:'https',vcodec:'none',acodec:'mp4a.40.2',abr:128,url:base+'audio'};
 const v={id,formats:[mk(720,'avc1.42001E','mp4'),mk(1080,'vp9','webm'),mk(2160,'vp09.00','webm'),mk(2160,'av01.0','mp4'),audio]};
 assert.equal(resolver.chooseAV(v,id,'auto').height,2160);
 assert.equal(resolver.chooseAV(v,id,'2160').codec,'vp9');
 assert.equal(resolver.chooseAV(v,id,'1080').height,1080);
 assert.equal(resolver.chooseAV({...v,formats:[v.formats[0],v.formats[3],audio]},id).codec,'av1');
});

test('production AV session remuxes AAC and presents decoded frames, then releases resources',async t=>{
 const av=(await import('../apps/tubehaus_mgu/av-session.js')).default;
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-av-session-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const file=path.join(root,'av.mp4');
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=160x90:rate=15','-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t','3','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac',file]);
 const data=fs.readFileSync(file);
 const held=[];let holdAudio=true;
 const transport={get(options,cb){
  const q=new EventEmitter();let stream,cancelled=false;
  q.setTimeout=()=>q;q.destroy=()=>{if(cancelled)return;cancelled=true;if(stream)stream.destroy();q.emit('close');};
  const serve=()=>{if(cancelled)return;const range=options.headers.Range;const from=range?Number(range.slice(6).split('-')[0]):0;const end=range&&range.split('-')[1]?Math.min(Number(range.split('-')[1]),data.length-1):data.length-1;
   stream=Readable.from([data.subarray(from,end+1)]);stream.statusCode=range?206:200;stream.headers={'content-type':'video/mp4','content-length':String(end-from+1),'content-range':'bytes '+from+'-'+end+'/'+data.length};stream.on('close',()=>q.destroy());cb(stream);
  };
  if(holdAudio&&options.path.endsWith('fixture-audio'))held.push(serve);else setImmediate(serve);
  return q;
 }};
 const rec={videoById:new Map(),setVideo(id,p,w,h){this.videoById.set(id,{p,w,h});}};
 let anchor=null,drop=0,end,seen=false;
 const url='https://rr1.googlevideo.com/videoplayback?id=fixture';
 const h=av.start({root,shmRoot:root,record:rec,allowed:()=>true,redraw(){},ffmpeg:process.env.TUBEHAUS_FFMPEG||'ffmpeg',resolve:()=>({promise:Promise.resolve({url,audioUrl:url+'-audio',height:360,fps:15,container:'mp4',codec:'h264'}),cancel(){}}),transport,dropVideo(){drop++;},openAudio(o){
  assert.ok(aac.infoFile(o.file).rate>0);
  anchor=Date.now();
  return {position:()=>Math.min(.5,(Date.now()-anchor)/1000),done:new Promise(r=>end=r),stop:reason=>end({reason})};
 }});
 t.after(()=>h.stop('cleanup'));
 for(let i=0;i<200&&!seen;i++){
  await new Promise(r=>setTimeout(r,20));
  seen=h.draw({video(){}},{x:0,y:0,w:640,h:360});
  if(!seen&&rec.videoById.size===0&&anchor!==null&&Date.now()-anchor>1200)break;
 }
 if(!seen){h.stop('no-frame');assert.fail(JSON.stringify(await h.done));}
 assert.equal(rec.videoById.size,1);
 assert.equal(anchor,null,'still frame must arrive while upstream audio is held');
 holdAudio=false;held.forEach(fn=>fn());
 for(let i=0;i<100&&anchor===null;i++)await new Promise(r=>setTimeout(r,20));
 assert.ok(anchor!==null,'audio must start after download resumes');
 h.stop('test-stop');assert.equal((await h.done).reason,'test-stop');assert.equal(rec.videoById.size,0);assert.equal(drop,1);
});

test('audio-only playback falls back to AAC in a public MP4 and passes only audio to the BMW adapter',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'tube-muxed-audio-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const file=path.join(root,'av.mp4'),id='abcdefghijk',url='https://rr1.googlevideo.com/videoplayback?id=audio-fixture';
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=160x90:rate=15','-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t','1','-c:v','libx264','-c:a','aac',file]);
 const source=resolver.chooseAudio({id,formats:[{ext:'mp4',protocol:'https',vcodec:'avc1.4d001e',acodec:'mp4a.40.2',height:360,url}]},id);
 assert.equal(source.muxed,true);
 assert.throws(()=>resolver.chooseAudio({id,formats:[{ext:'mp4',protocol:'https',vcodec:'avc1',acodec:'mp4a',has_drm:true,url}]},id));
 const data=fs.readFileSync(file);
 const transport={get(options,cb){
  const q=new EventEmitter();let stream,cancelled=false;
  q.setTimeout=()=>q;q.destroy=()=>{if(cancelled)return;cancelled=true;if(stream)stream.destroy();q.emit('close');};
  setImmediate(()=>{if(cancelled)return;const range=options.headers.Range;const from=range?Number(range.slice(6).split('-')[0]):0;const end=range&&range.split('-')[1]?Math.min(Number(range.split('-')[1]),data.length-1):data.length-1;
   stream=Readable.from([data.subarray(from,end+1)]);stream.statusCode=range?206:200;stream.headers={'content-type':'video/mp4','content-length':String(end-from+1),'content-range':'bytes '+from+'-'+end+'/'+data.length};stream.on('close',()=>q.destroy());cb(stream);
  });return q;
 }};
 let playable=false;
 const h=aac.start({root,url,muxed:source.muxed,ffmpeg:process.env.TUBEHAUS_FFMPEG||'ffmpeg',allowed:()=>true,transport,open:o=>{
  assert.ok(o.audioOnly(o.file));assert.equal(aac.infoFile(o.file).rate,48000);playable=true;
  return {done:Promise.resolve({reason:'ended'}),stop(){}};
 }});
 assert.deepEqual(await h.done,{reason:'ended'});assert.equal(playable,true);
 assert.deepEqual(fs.readdirSync(root),['av.mp4']);
});

test('cancelling the range relay before listen settles without hanging a session',async()=>{
 const b=relay.start({url:'https://rr1.googlevideo.com/videoplayback?id=cancel',allowed:()=>true});
 b.stop();
 await assert.rejects(b.ready,/unavailable/);
});
