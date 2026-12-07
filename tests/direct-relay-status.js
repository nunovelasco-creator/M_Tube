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
 const logs=[],payload=Buffer.alloc(64*1024,23);
 const transport={get(opts,cb){const req=new E();req.destroy=()=>{};req.setTimeout=()=>{};process.nextTick(()=>{const r=new PassThrough();r.statusCode=200;r.headers={'content-type':'video/mp4','content-length':String(payload.length)};cb(r);r.write(payload.slice(0,32768));setTimeout(()=>{r.end(payload.slice(32768));req.emit('close');},1100);});return req;}};
 const measured=relay.start({url:'https://fixture.googlevideo.com/videoplayback',allowed:()=>true,measure:true,log:c=>logs.push(c),transport});
 try{assert.equal(await get(await measured.ready),200);assert(logs.some(c=>/^RELAY_DELIVERY_KBPS_/.test(c)));assert(logs.includes('RELAY_SAMPLE_KB_64'));assert(logs.some(c=>/^RELAY_TTFB_MS_/.test(c)));const clean=require('../apps/m_tube/technical-log').clean;logs.forEach(c=>assert.equal(clean(c),c));}finally{measured.stop();}
 // Decoder closes its own HTTP request during seek. Destruction of the
 // associated upstream response may emit aborted/error synchronously.
 let localCancels=0,localLogs=[];
 const cancelTransport={get(opts,cb){const req=new E();let response;req.setTimeout=()=>{};req.destroy=()=>{if(response&&!response.destroyed)response.destroy();req.emit('close');};process.nextTick(()=>{response=new PassThrough();response.statusCode=200;response.headers={'content-type':'video/mp4','content-length':'65536'};const destroy=response.destroy.bind(response);response.destroy=()=>{if(!response.destroyed){localCancels++;response.emit('aborted');response.emit('error',Object.assign(Error('fixture cancelled'),{code:'ECONNRESET'}));}return destroy();};cb(response);response.write(Buffer.alloc(1024));});return req;}};
 const local=relay.start({url:'https://fixture.googlevideo.com/videoplayback',allowed:()=>true,log:c=>localLogs.push(c),transport:cancelTransport});
 try{
  const u=await local.ready;
  for(let i=0;i<2;i++)await new Promise((yes,no)=>{const q=http.get(u,res=>res.once('data',()=>{q.destroy();res.destroy();yes();}));q.on('error',e=>{if(e.code!=='ECONNRESET')no(e);});});
  await new Promise(r=>setTimeout(r,100));assert.equal(local.failure(),null);assert.equal(localCancels,2);assert(localLogs.includes('RELAY_LOCAL_CANCEL'));
 }finally{local.stop();}
 const brokenTransport={get(opts,cb){const req=new E();req.destroy=()=>{};req.setTimeout=()=>{};process.nextTick(()=>{const response=new PassThrough();response.statusCode=200;response.headers={'content-type':'video/mp4','content-length':'65536'};cb(response);response.write(Buffer.alloc(1024));setTimeout(()=>response.emit('aborted'),20);});return req;}};
 const broken=relay.start({url:'https://fixture.googlevideo.com/videoplayback',allowed:()=>true,transport:brokenTransport});
 try{const u=await broken.ready;await new Promise(yes=>{const q=http.get(u,res=>{res.resume();res.on('aborted',yes);res.on('error',yes);res.on('end',yes);});q.on('error',yes);});assert.equal(broken.failure(),'media-network-interrupted');}finally{broken.stop();}
 const clean=require('../apps/m_tube/technical-log').clean;
 for(const c of ['RELAY_LOCAL_CANCEL','RELAY_UPSTREAM_ERROR','OAP_HEAD_SAME_ROUTE','OAP_HEAD_READY_MS_123','PCM_SMARTX_GROUP_MISSING'])assert.equal(clean(c),c);
 console.log('Local decoder cancellation remains nonfatal; true upstream abort remains fatal.');
 console.log('Independent relay delivery metrics passed without changing transport.');
 console.log('Direct relay preserves upstream status; no retries or sensitive URLs exposed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
