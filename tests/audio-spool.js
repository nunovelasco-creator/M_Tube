'use strict';
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),EventEmitter=require('events');
const {start,MAX_BYTES}=require('../dist/m_tube/source/javascript/audio-spool');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'m-tube-spool-'));
function transport(status,headers,send){
 return {get(o,cb){assert.equal(o.rejectUnauthorized,true);let req=new EventEmitter();req.destroy=()=>{};
  process.nextTick(()=>{let r=new EventEmitter();r.statusCode=status;r.headers=headers;r.destroy=()=>{};r.pause=()=>{};r.resume=()=>{};cb(r);send(r);});return req;}};
}
const tick=()=>new Promise(r=>setImmediate(r));
async function run(){
 const file=path.join(root,'media'),chunk=Buffer.alloc(1024*1024,23),length=20*chunk.length;
 let response;const updates=[];
 const h=start({url:'https://fixture.invalid/media',file,bytes:length,onProgress:p=>updates.push(p),allowed:()=>true,transport:transport(200,{'content-type':'audio/mp4','content-length':String(length)},r=>{response=r;})});
 await tick();for(let i=0;i<20;i++){response.emit('data',chunk);for(let n=0;h.progress().received<(i+1)*chunk.length&&n<500;n++)await new Promise(r=>setTimeout(r,2));assert.equal(h.progress().received,(i+1)*chunk.length);assert.equal(fs.statSync(file).size,(i+1)*chunk.length);}
 assert.equal(h.progress().received,length);assert.equal(h.progress().percent,100);response.emit('end');assert.deepStrictEqual(await h.promise,{bytes:length});assert.equal(updates[updates.length-1].percent,100);assert.equal(h.progress().etaSeconds,0);assert(h.progress().writeMs>=0);fs.unlinkSync(file);
 for(const [status,header,body] of [[403,{},null],[200,{'content-type':'audio/mp4','content-length':'5'},Buffer.alloc(4)],[200,{'content-type':'text/html'},null],[200,{'content-type':'audio/mp4','content-length':String(MAX_BYTES+1)},null]]){
  const q=start({url:'https://fixture.invalid/media',file,allowed:()=>true,transport:transport(status,header,r=>{if(body)r.emit('data',body);r.emit('end');})});
  await assert.rejects(q.promise);assert(!fs.existsSync(file));
 }
 const c=start({url:'https://fixture.invalid/media',file,allowed:()=>true,transport:transport(200,{'content-type':'audio/mp4'},r=>{response=r;r.emit('data',chunk);})});
 await tick();c.cancel();await assert.rejects(c.promise,/cancelled/);assert(!fs.existsSync(file));
 response.emit('data',chunk);response.emit('end');assert(!fs.existsSync(file));
 assert.throws(()=>start({url:'https://example.com/media',file,allowed:()=>true}),/Invalid audio source/);
 console.log('Incremental audio staging: 20 MiB without full-memory accumulation; length, refusal, cancellation and cleanup verified.');
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(root,{recursive:true,force:true}));
