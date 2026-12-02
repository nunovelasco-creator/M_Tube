import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import src from '../apps/tubehaus_mgu/thumbnail-source.js';
test('standalone JPEG thumbnail download and decode, without Bube',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-jpeg-'));
 try{
  const file=path.join(root,'thumb.jpg');
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=red:s=320x180','-frames:v','1','-threads','1',file]);
  const jpeg=fs.readFileSync(file);
  let request;
  const transport={get(o,cb){request=o;const q=new EventEmitter();q.destroy=()=>{};queueMicrotask(()=>{const r=new EventEmitter();r.statusCode=200;r.headers={'content-type':'image/jpeg','content-length':String(jpeg.length)};r.destroy=()=>{};cb(r);r.emit('data',jpeg);r.emit('end');});return q;}};
  const im=await src.thumbnail('abcdefghijk',()=>true,transport);
  assert.equal(request.hostname,'i.ytimg.com');assert.equal(request.path,'/vi/abcdefghijk/mqdefault.jpg');assert.equal(request.rejectUnauthorized,true);
  assert.deepEqual([im.w,im.h,im.data.length],[320,180,320*180*4]);assert.ok(im.data[0]>220);assert.equal(im.data[3],255);
  await assert.rejects(src.thumbnail('../private',()=>true,transport));assert.throws(()=>src.pixels(Buffer.from([255,216,1,2])));
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
