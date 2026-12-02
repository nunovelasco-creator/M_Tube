import {test} from 'node:test';
import assert from 'node:assert/strict';
import bube from '../apps/tubehaus_mgu/bube-client.js';
import video from '../apps/tubehaus_mgu/bube-video.js';
import {EventEmitter} from 'node:events';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const id='abcdefghijk';
test('Bube IPC accepts only bounded thumbnail responses and valid video ids',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'bube-test-')),socket=path.join(root,'ctl.sock');
 let seen='';
 const pixels=Buffer.from([10,20,30,255,200,100,50,128]);
 const srv=net.createServer(c=>{c.setEncoding('utf8');c.on('data',d=>{seen+=d;if(seen.includes('\n'))c.end(JSON.stringify({ok:true,w:2,h:1,rgba:pixels.toString('base64')})+'\n');});});
 try{
  await new Promise((resolve,reject)=>{srv.once('error',reject);srv.listen(socket,resolve);});
  const p=await bube.thumbnail(id,{socket});assert.equal(seen,'thumb '+id+'\n');assert.deepEqual([...p.data],[10,20,30,255,100,50,25,128]);
  await assert.rejects(bube.thumbnail('a\nstop',{socket}));assert.throws(()=>bube.pixels({ok:true,w:400,h:180,rgba:'AAAA'}));
 }finally{await new Promise(r=>srv.close(r));fs.rmSync(root,{recursive:true,force:true});}
});
test('Bube backend rejects missing parked permission and leaves existing sessions untouched',async()=>{
 const calls=[],record={videoById:new Map(),setVideo(){}};
 assert.throws(()=>video.start({id,allowed:()=>false,record,request:async c=>{calls.push(c)}}));assert.deepEqual(calls,[]);
 const h=video.start({id,allowed:()=>true,record,redraw(){},request:async c=>{calls.push(c);return {ok:true,state:'playing',id:'other123456',sound:'off'};}});
 assert.equal((await h.done).reason,'bube-busy-or-sound');assert.deepEqual(calls,['status']);
});
test('Bube video opens only idle sound-off backend, draws same session and drops on authorization loss',async()=>{
 let permit=true,playing=false,drop=0;const calls=[],map=new Map(),record={videoById:map,setVideo:(i,p,w,h)=>map.set(i,{p,w,h})};
 const h=video.start({id,allowed:()=>permit,record,redraw(){},drop:()=>drop++,request:async c=>{
  calls.push(c);if(c==='play '+id){playing=true;return {ok:true};}if(c==='stop'){playing=false;return {ok:true};}
  return playing?{ok:true,state:'playing',id,sound:'off',w:640,h:360,frames:2}:{ok:true,state:'idle',sound:'off'};
 }});
 try{
  for(let i=0;i<30&&!map.size;i++)await new Promise(r=>setTimeout(r,20));
  assert.equal(map.size,1);const drawn=[];assert.equal(h.draw({video:(...a)=>drawn.push(a)},0,0,1790,638),true);assert.equal(drawn[0][3],1790);
  permit=false;assert.equal(h.draw({video:()=>assert.fail()},0,0,1,1),false);assert.equal((await h.done).reason,'authorization-lost');
  await new Promise(r=>setTimeout(r,20));assert.equal(map.size,0);assert.equal(drop,1);assert.ok(calls.includes('stop'));
 }finally{h.stop();}
});
