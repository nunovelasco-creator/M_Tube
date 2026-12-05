'use strict';
const assert=require('assert'),http=require('http'),E=require('events'),PassThrough=require('stream').PassThrough;
const relay=require('../apps/m_tube/media-relay');
function get(url){return new Promise((yes,no)=>{const req=http.get(url,r=>{r.resume();r.on('end',()=>yes(r.statusCode));r.on('error',no);});req.on('error',no);});}
(async()=>{
 for(const status of [403,429,503]){
  let calls=0;
  const transport={get(opts,cb){calls++;assert(opts.rejectUnauthorized);const req=new E();req.destroy=()=>{};req.setTimeout=()=>{};process.nextTick(()=>{const r=new PassThrough();r.statusCode=status;r.headers={'location':'https://example.invalid/?secret=PRIVATE','content-type':'text/html'};cb(r);req.emit('close');});return req;}};
  const h=relay.start({url:'https://fixture.googlevideo.com/videoplayback?secret=PRIVATE',allowed:()=>true,transport});
  try{const u=await h.ready;assert.equal(await get(u),502);assert.equal(h.failure(),'media-http-'+status);assert.equal(await get(u),403);assert.equal(calls,1);assert(!h.failure().includes('PRIVATE'));}finally{h.stop();}
 }
 console.log('Direct relay preserves upstream status; no retries or sensitive URLs exposed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
