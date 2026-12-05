'use strict';
const assert=require('assert'),path=require('path'),fs=require('fs');
const {PassThrough}=require('stream'), Emitter=require('events');
const qjs=require(path.resolve('dist/tubehaus_mgu_check/source/javascript/quickjs-public-page.js'));
const id='aqz-KE-bpKQ', dependencies={qjs:path.resolve('native/tubehaus-player/tubehaus-qjs')};
let calls=0;
function run(b,status){
 const transport={get(opts,cb){
  assert.strictEqual(opts.hostname,'www.youtube.com');
  assert.strictEqual(opts.path,'/watch?v='+id);
  assert(opts.rejectUnauthorized&&!opts.headers.Cookie);
  calls++;
  const req=new Emitter();req.destroy=()=>{};
  process.nextTick(()=>{
   const res=new PassThrough();res.statusCode=status||200;
   res.headers={'content-type':'text/html','content-length':String(b.length)};
   cb(res);res.end(b);
  });
  return req;
 }};
 return qjs.start(id,{allowed:()=>true,dependencies,transport}).promise;
}
(async()=>{
 const html=Buffer.from('<script>var ytInitialPlayerResponse = '+JSON.stringify({
  videoDetails:{videoId:id},playabilityStatus:{status:'OK'},
  streamingData:{serverAbrStreamingUrl:'not-returned',adaptiveFormats:[{}]}
 })+';</script><script>throw new Error("not executable");</script>');
 assert.deepStrictEqual(await run(html),{kind:'segmented-metadata',formats:1});
 await assert.rejects(run(html,403),e=>e.code==='HTTP_403');
 assert.deepStrictEqual(await run(Buffer.from('<html>no player</html>')),{kind:'metadata-missing'});
 assert.strictEqual(calls,3);
 const link='https://allowed.googlevideo.com/videoplayback?fixture=1';
 const page=streamingData=>Buffer.from('var ytInitialPlayerResponse = '+JSON.stringify({
  videoDetails:{videoId:id},playabilityStatus:{status:'OK'},streamingData
 })+';');
 const video={url:link,mimeType:'video/mp4; codecs="avc1.4d401f"'};
 const audio={url:link,mimeType:'audio/mp4; codecs="mp4a.40.2"'};
 const opus={url:link,mimeType:'audio/webm; codecs="opus"'};
 assert.deepStrictEqual(await run(page({serverAbrStreamingUrl:'not-returned',adaptiveFormats:[video,opus]})),{kind:'segmented-metadata',formats:2});
 assert.deepStrictEqual(await run(page({serverAbrStreamingUrl:'not-returned',adaptiveFormats:[video,audio]})),{kind:'direct-metadata',formats:2});
 assert.deepStrictEqual(await run(page({serverAbrStreamingUrl:'not-returned',formats:[{url:link,mimeType:'video/mp4; codecs="avc1.4d401f, mp4a.40.2"'}]})),{kind:'direct-metadata',formats:1});

 if(process.argv[2])console.log('Public page (no credentials):',await run(fs.readFileSync(process.argv[2])));
 console.log('Packaged QuickJS parses metadata data only and stops on network refusal.');
})().catch(e=>{console.error(e);process.exitCode=1;});
