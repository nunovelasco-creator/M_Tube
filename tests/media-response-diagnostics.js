'use strict';
const assert=require('assert'),E=require('events'),PassThrough=require('stream').PassThrough;
const net=require('../apps/tubehaus_mgu_check/online-audio'),audio=require('../apps/tubehaus_mgu_check/audio-source-session');
function request(status,mime,length,sabr){
 let calls=0;
 const transport={get:(opts,cb)=>send(opts,cb),request:(opts,cb)=>send(opts,cb)};
 function send(opts,cb){
  calls++;assert(opts.rejectUnauthorized===true);const req=new E();req.destroy=()=>{};req.end=()=>{};
  process.nextTick(()=>{const res=new PassThrough();res.on('error',()=>{});res.statusCode=status;res.headers={'content-type':mime,'content-length':String(length),'location':'https://example.invalid/?token=PRIVATE'};let ended=false;const destroy=res.destroy.bind(res);res.destroy=()=>{ended=true;return destroy();};cb(res);if(!ended)res.end(Buffer.from('test'));});
  return req;
 }
 const o={url:sabr?'https://fixture.googlevideo.com/videoplayback?token=PRIVATE':'https://www.youtube.com/watch?v=DemoVideo01',mime:sabr?['application/vnd.yt-ump']:['text/html'],limit:1024,allowed:()=>true,transport};
 if(sabr){o.sabr=true;o.body=Buffer.from([1]);}
 const h=net.fetchBytes(o);return {promise:h.promise,cancel:h.cancel,calls:()=>calls};
}
async function error(status,mime,length,sabr,code,message){
 const h=request(status,mime,length,sabr);let e;
 try{await h.promise;}catch(x){e=x;}
 assert(e);assert.strictEqual(e.code,code);assert.strictEqual(e.message,message);assert.strictEqual(e.mediaResponse,true);
 assert(!e.message.includes('PRIVATE'));assert.strictEqual(h.calls(),1);
 return e;
}
(async()=>{
 await error(403,'text/html',4,false,'HTTP_403','YouTube pagina: HTTP 403');
 await error(302,'text/html',4,false,'HTTP_302','YouTube pagina: HTTP 302');
 await error(200,'text/html',4,true,'RESPONSE_FORMAT','SABR: HTTP 200 tipo text/html');
 await error(200,'application/vnd.yt-ump',2048,true,'RESPONSE_FORMAT','SABR: HTTP 200 tamanho invalido/limite');
 await error(200,'application/vnd.yt-ump; x=PRIVATE',2048,true,'RESPONSE_FORMAT','SABR: HTTP 200 tamanho invalido/limite');
 const ok=request(200,'application/vnd.yt-ump',4,true);assert.strictEqual((await ok.promise).toString(),'test');
 let opened=false;const h=audio.start({allowed:()=>true,resolve:()=>request(403,'text/html',4,false),open:()=>{opened=true;}});
 assert.deepStrictEqual(await h.done,{reason:'YouTube pagina: HTTP 403'});assert(!opened);
 console.log('Media HTTP diagnostics: exact stage/status/type, size limit, no redirect, no leaked URL or token; audio errors preserved.');
})().catch(e=>{console.error(e);process.exitCode=1;});
