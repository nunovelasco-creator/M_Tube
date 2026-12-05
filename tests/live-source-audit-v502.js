'use strict';
// Live, metadata-only comparison with an existing public regression video.
// No credentials, downloads of media, alternate client identities or retries.
const path=require('path'),fs=require('fs'),child=require('child_process');
const base=path.resolve('apps/tubehaus_mgu_check'),tool=path.resolve('native/tubehaus-player');
const net=require(path.join(base,'online-audio')),page=require(path.join(base,'quickjs-public-page')),resolver=require(path.join(base,'resolver')),audio=require(path.join(base,'audio-source-session'));
const id='aqz-KE-bpKQ',opts={python:process.env.BENCH_PYTHON,ca:process.env.BENCH_CA,ydl:path.join(tool,'yt-dlp'),qjs:path.join(tool,'tubehaus-qjs'),ffmpeg:path.join(tool,'tubehaus-ffmpeg'),allowed:()=>true};
function classify(err,stderr){const s=String(stderr||'');
 if(!err)return 'OK';
 if(/sign in|not a bot|login required|authentication required/i.test(s))return 'PROVIDER_AUTH_REQUIRED';
 if(/HTTP Error 403|403 Forbidden/i.test(s))return 'HTTP_403';
 if(/HTTP Error 429|Too Many Requests/i.test(s))return 'HTTP_429';
 if(/certificate verify failed|SSL: CERTIFICATE_VERIFY_FAILED/i.test(s))return 'TLS_CERTIFICATE';
 if(/Requested format is not available|no video formats found/i.test(s))return 'FORMAT_UNAVAILABLE';
 if(/No supported JavaScript runtime|challenge solving failed|JavaScript challenge/i.test(s))return 'JS_RUNTIME_OR_CHALLENGE';
 if(/requires Python|Unsupported Python|SyntaxError/i.test(s))return 'PYTHON_RUNTIME';
 if(/ProxyError|Tunnel connection failed|proxy connection/i.test(s))return 'PROXY_CONNECTION';
 if(/timed out|timeout/i.test(s))return 'TIMEOUT';
 if(/Temporary failure in name resolution|Name or service not known|getaddrinfo/i.test(s))return 'DNS';
 return 'UNCLASSIFIED_PROCESS_FAILURE';
}
opts.execFile=(file,args,o,cb)=>child.execFile(file,args,o,(e,stdout,stderr)=>{console.log('resolver process result:',classify(e,stderr));cb(e,stdout,stderr);});
async function check(name,run){try{const r=await run();console.log(name+': '+JSON.stringify(r));}catch(e){const code=typeof e.code==='string'&&/^[A-Z_0-9]+$/.test(e.code)?e.code:null;const message=e.mediaResponse===true?e.message:/^(?:No compatible|Public playback unavailable|Restricted or unsupported|TubeHaus player dependencies unavailable|resolver-|QuickJS metadata|Video metadata|No public segmented route)/.test(e.message)?e.message:'unclassified failure';console.log(name+': '+JSON.stringify({error:message,code:code}));}}
(async()=>{
 console.log('Node:',process.version,'resolver files accessible:',resolver.ready(opts));
 await check('Public watch page',async()=>{const b=await net.fetchBytes({url:'https://www.youtube.com/watch?v='+id,mime:['text/html'],limit:3*1024*1024,timeout:14000,allowed:()=>true}).promise;return {bytes:b.length};});
 await check('Actual QuickJS classification',async()=>{const r=await page.start(id,{allowed:()=>true,dependencies:opts}).promise;return {kind:r.kind,formats:r.formats};});
 await check('Actual audio resolver',async()=>{const r=await resolver.resolveAudio(id,opts).promise;return {format:r.audioFormat,muxed:!!r.muxed};});
 await check('Actual AV resolver',async()=>{const r=await resolver.resolve(id,Object.assign({},opts,{kind:'av',quality:720})).promise;return {height:r.height,codec:r.codec};});
})().catch(e=>{console.error('Audit failed');process.exitCode=1;});
