'use strict';
const assert=require('assert'),path=require('path'),fs=require('fs');
const r=require('../apps/tubehaus_mgu_check/resolver'),audio=require('../apps/tubehaus_mgu_check/audio-source-session');
const cases=[
 ['Sign in to confirm you are not a bot','PROVIDER_AUTH_REQUIRED','YouTube: autenticacao exigida'],
 ['HTTP Error 403: Forbidden','HTTP_403','YouTube: HTTP 403'],
 ['HTTP Error 429: Too Many Requests','HTTP_429','YouTube: HTTP 429'],
 ['Requested format is not available','FORMAT_UNAVAILABLE','Resolver: formato indisponivel'],
 ['certificate verify failed','TLS_CERTIFICATE','Resolver: certificado TLS'],
 ['No supported JavaScript runtime','JS_RUNTIME','Resolver: erro JavaScript'],
 ['Unsupported Python','PYTHON_RUNTIME','Resolver: erro Python'],
 ['ProxyError','PROXY_CONNECTION','Resolver: erro de ligacao proxy'],
 ['Temporary failure in name resolution','RESOLVER_DNS','Resolver: erro DNS'],
 ['unexpected https://example.invalid/?secret=PRIVATE','RESOLVER_FAILED','Resolver: processo falhou']
];
(async()=>{
 for(const item of cases){
  let requests=0,opens=0,fallback=0;
  const e=r.processFailure(Error('process exited'),item[0]+' secret=PRIVATE');
  assert.equal(e.code,item[1]);assert.equal(e.message,item[2]);assert.equal(e.mediaResponse,true);
  const h=audio.start({allowed:()=>true,resolve:()=>{requests++;return {promise:Promise.reject(e),cancel(){}};},fallback:()=>{fallback++;throw Error('unexpected fallback');},open:()=>{opens++;}});
  assert.deepStrictEqual(await h.done,{reason:item[2]});assert.equal(requests,1);assert.equal(opens,0);assert.equal(fallback,0);
 }
 // Test the production execFile callback, not just classification in isolation.
 const id='aqz-KE-bpKQ',exe=process.execPath,opts={python:exe,ydl:__filename,ca:__filename,qjs:exe,ffmpeg:exe,allowed:()=>true,proxy:{start:()=>({ready:Promise.resolve('http://127.0.0.1:12345'),stop(){}})},execFile:(file,args,o,cb)=>{process.nextTick(()=>cb(Error('exit 1'),'','Sign in to confirm you are not a bot'));return {kill(){}};}};
 let caught;try{await r.resolveAudio(id,opts).promise;}catch(e){caught=e;}
 assert(caught);assert.equal(caught.code,'PROVIDER_AUTH_REQUIRED');assert.equal(caught.message,'YouTube: autenticacao exigida');
 console.log('Node '+process.version+': ten resolver failure categories plus production process callback and no retry on provider refusal passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
