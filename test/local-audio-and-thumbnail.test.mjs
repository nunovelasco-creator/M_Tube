import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {EventEmitter} from 'node:events';
import {Readable} from 'node:stream';
import {execFileSync} from 'node:child_process';
import aac from '../apps/tubehaus_mgu/aac-file.js';
import publicMedia from '../apps/tubehaus_mgu/public-media.js';
import source from '../apps/tubehaus_mgu/thumbnail-source.js';

test('local AAC probe opens a validated readable file, cleans up and does not fetch',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'tubeprobe-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 let file;
 const h=aac.startProbe({root,allowed:()=>true,open:o=>{
  file=o.file;assert.equal(aac.infoFile(o.file).rate,44100);
  assert.equal(fs.statSync(o.file).mode&0o777,0o644);assert.ok(o.audioOnly(o.file));
  return {done:Promise.resolve({reason:'ended'}),stop(){}};
 }});
 assert.deepEqual(await h.done,{reason:'ended'});
 assert.equal(fs.existsSync(file),false);assert.equal(fs.readdirSync(root).length,0);
});
test('thumbnail tries the validated provider URL then a CDN fallback',async()=>{
 const id='abcdefghijk',given='https://i3.ytimg.com/vi/'+id+'/hqdefault.jpg?sqp=abc';
 const d={contents:{videoRenderer:{videoId:id,title:{simpleText:'Test'},thumbnail:{thumbnails:[{width:480,url:given}]}}}};
 assert.equal(publicMedia.parseSearchData(d)[0].thumbnail,given);
 assert.equal(source.safeURL('https://i.ytimg.com.evil.example/vi/'+id+'/hqdefault.jpg',id),null);
 assert.equal(source.safeURL('https://i.ytimg.com/vi/00000000000/hqdefault.jpg',id),null);
 const jpeg=execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=red:s=160x90','-frames:v','1','-c:v','mjpeg','-f','mjpeg','pipe:1']);
 const hosts=[];
 const transport={get(o,cb){
  hosts.push(o.hostname);const q=new EventEmitter();q.destroy=()=>{};
  const r=Readable.from([jpeg]);r.statusCode=hosts.length===1?404:200;r.headers={'content-type':'image/jpeg','content-length':String(jpeg.length)};
  setImmediate(()=>cb(r));return q;
 }};
 const image=await source.thumbnail(id,()=>true,transport,given);
 assert.deepEqual(hosts,['i3.ytimg.com','i.ytimg.com']);
 assert.deepEqual([image.w,image.h,image.data.length],[160,90,160*90*4]);
});
