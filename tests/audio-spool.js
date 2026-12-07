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
 // Small network chunks can arrive together, without a disk round-trip
 // between packets. Check ordering, bounded backpressure and batching.
 const parts=Array.from({length:48},(_,i)=>Buffer.alloc(64*1024,i+1));
 const all=Buffer.concat(parts),logs=[];let pauses=0,resumes=0;
 const burst=start({url:'https://fixture.invalid/media',file,bytes:all.length,allowed:()=>true,log:c=>logs.push(c),transport:transport(200,{'content-type':'audio/mp4','content-length':String(all.length)},r=>{
  response=r;r.pause=()=>{pauses++;};r.resume=()=>{resumes++;};
 })});
 await tick();
 for(let i=0;i<32;i++)response.emit('data',parts[i]);
 assert.equal(burst.progress().networkReceived,2*1024*1024);
 assert.equal(pauses,1,'pause only at high water mark');
 assert.equal(burst.progress().received,0,'network received before disk completion');
 for(let i=0;i<500&&resumes===0;i++)await new Promise(r=>setTimeout(r,2));
 assert.equal(resumes,1,'resume at low water mark');
 for(let i=32;i<48;i++)response.emit('data',parts[i]);
 response.emit('end');assert.deepStrictEqual(await burst.promise,{bytes:all.length});
 assert(fs.readFileSync(file).equals(all));assert(burst.progress().peakBuffered<=4*1024*1024);
 assert(burst.progress().writeCalls<parts.length,'small chunks batched into fewer writes');
 assert(logs.some(c=>/^AUDIO_BACKPRESSURE_PCT_/.test(c)));assert(logs.some(c=>/^AUDIO_TTFB_MS_/.test(c)));
 fs.unlinkSync(file);
 console.log('Bounded receive/write pipeline: exact byte order, high/low water marks, batched writes and diagnostics passed.');
 const c=start({url:'https://fixture.invalid/media',file,allowed:()=>true,transport:transport(200,{'content-type':'audio/mp4'},r=>{response=r;r.emit('data',chunk);})});
 await tick();c.cancel();await assert.rejects(c.promise,/cancelled/);assert(!fs.existsSync(file));
 response.emit('data',chunk);response.emit('end');assert(!fs.existsSync(file));
 assert.throws(()=>start({url:'https://example.com/media',file,allowed:()=>true}),/Invalid audio source/);
 console.log('Incremental audio staging: 20 MiB without full-memory accumulation; length, refusal, cancellation and cleanup verified.');
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(root,{recursive:true,force:true}));
