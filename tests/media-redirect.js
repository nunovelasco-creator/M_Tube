'use strict';
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),EventEmitter=require('events'),stream=require('stream'),http=require('http');
const spool=require('../apps/m_tube/audio-spool'),relay=require('../apps/m_tube/media-relay');
const redirect=require('../apps/m_tube/media-redirect');
const first='https://a.googlevideo.com/videoplayback?a=1',second='https://b.googlevideo.com/videoplayback?b=2';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-redirect-'));
function fake(responses,seen){
 return {get(opts,receive){
  seen.push(opts);assert.strictEqual(opts.rejectUnauthorized,true);
  const req=new EventEmitter();req.setTimeout=()=>{};req.destroy=()=>{};
  process.nextTick(()=>{const v=responses.shift();assert(v,'unexpected extra request');const r=new stream.PassThrough();r.statusCode=v.status;r.headers=v.headers||{};receive(r);r.end(v.data||Buffer.alloc(0));});return req;
 }};
}
async function run(){
 const data=Buffer.from('test-media'),ok={status:200,headers:{'content-type':'audio/mp4','content-length':String(data.length)},data};
 let seen=[];const file=path.join(dir,'track');
 const h=spool.start({url:first,file,allowed:()=>true,transport:fake([{status:302,headers:{location:second}},ok],seen)});
 await h.promise;assert(fs.readFileSync(file).equals(data));assert.equal(seen.length,2);assert.equal(seen[1].hostname,'b.googlevideo.com');fs.unlinkSync(file);
 for(const location of ['http://b.googlevideo.com/videoplayback','https://evil.test/videoplayback','https://b.googlevideo.com/other',first]){
  seen=[];let e;try{await spool.start({url:first,file,allowed:()=>true,transport:fake([{status:302,headers:{location}}],seen)}).promise;}catch(x){e=x;}
  assert(e&&e.code==='HTTP_302');assert.equal(seen.length,1);assert(!fs.existsSync(file));
 }
 for(const status of [403,429]){seen=[];let e;try{await spool.start({url:first,file,allowed:()=>true,transport:fake([{status}],seen)}).promise;}catch(x){e=x;}assert(e&&e.code==='HTTP_'+status);assert.equal(seen.length,1);}
 seen=[];const r=relay.start({url:first,allowed:()=>true,transport:fake([{status:302,headers:{location:second}},ok],seen)});
 try{const u=await r.ready;const body=await new Promise((yes,no)=>http.get(u,s=>{assert.equal(s.statusCode,200);const chunks=[];s.on('data',b=>chunks.push(b));s.on('end',()=>yes(Buffer.concat(chunks)));}).on('error',no));assert(body.equals(data));assert.equal(seen.length,2);}finally{r.stop();}
 assert.throws(()=>redirect.target('https://user@b.googlevideo.com/videoplayback',first));
 console.log('Audio and video redirects, same-provider HTTPS validation, loops and refusals passed.');
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(dir,{recursive:true,force:true}));
