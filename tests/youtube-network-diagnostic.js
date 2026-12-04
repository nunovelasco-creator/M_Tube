'use strict';
const assert=require('assert'),path=require('path'),PassThrough=require('stream').PassThrough,Emitter=require('events');
const probe=require(path.resolve('dist/tubehaus_mgu_probe/source/javascript/probe.js'));
const yt='https://test.googlevideo.com/videoplayback?track=';
const resolver={ready:()=>true,resolve(id,o){assert.strictEqual(id,'aqz-KE-bpKQ');assert.strictEqual(o.kind,'av');return {promise:Promise.resolve({url:yt+'v',audioUrl:yt+'a'}),cancel(){}};}};
const bytes=Buffer.alloc(4096);
bytes.writeUInt32BE(24);bytes.write('ftyp',4);
let requests=0;
function transport(audioStatus,notMP4){
 return {get(o,cb){
  assert.strictEqual(o.hostname,'test.googlevideo.com');assert(o.rejectUnauthorized);
  assert.strictEqual(o.headers.Range,'bytes=0-4095');assert(!o.headers.Cookie&&!o.headers.Authorization);
  requests++;
  const req=new Emitter();req.destroy=()=>{};
  process.nextTick(()=>{
   const video=o.path.endsWith('v');
   const r=new PassThrough();
   r.statusCode=video?206:audioStatus;r.headers={'content-type':video?'video/mp4':'audio/mp4','content-range':'bytes 0-4095/100000'};
   cb(r);r.write(bytes.slice(0,7));r.end(video&&notMP4?Buffer.alloc(4089):bytes.slice(7));
  });
  return req;
 }};
}
(async()=>{
 const options={resolver,allowed:()=>true};
 const passed=await probe.run(Object.assign({},options,{transport:transport(206,false)})).promise;
 assert.deepStrictEqual(passed,{video:'recebido (HTTP 206)',audio:'recebido (HTTP 206)'});
 const denied=await probe.run(Object.assign({},options,{transport:transport(403,true)})).promise;
 assert.deepStrictEqual(denied,{video:'dados não MP4',audio:'HTTP 403'});
 const redirect=await probe.run(Object.assign({},options,{transport:transport(302,false)})).promise;
 assert.deepStrictEqual(redirect,{video:'recebido (HTTP 206)',audio:'HTTP 302'});
 const cancelled=probe.run(Object.assign({},options,{transport:transport(206,false)}));cancelled.cancel();
 assert.strictEqual(await cancelled.promise,null);
 assert.strictEqual(requests,6,'no retries, redirects or network checks after the diagnostic is closed');
 console.log('Network diagnostic: positive A/V, denial, invalid frames, no redirects and cancellation verified.');
})().catch(e=>{console.error(e);process.exitCode=1;});
const resolverErrors=require(path.resolve('dist/tubehaus_mgu_probe/source/javascript/resolver.js'));
assert.strictEqual(resolverErrors.errorCode({code:'EACCES'},''),'player-start');
assert.strictEqual(resolverErrors.errorCode({},'HTTP Error 403: Forbidden'),'resolver-http-403');
assert.strictEqual(resolverErrors.errorCode({},'SSL: CERTIFICATE_VERIFY_FAILED'),'resolver-tls');
assert.strictEqual(resolverErrors.errorCode({},'Temporary failure in name resolution'),'resolver-dns');
assert.strictEqual(resolverErrors.errorCode({},'Requested format is not available'),'resolver-no-format');
assert.strictEqual(resolverErrors.errorCode({},'https://example.com/?private=secret'),'resolver-failed');
