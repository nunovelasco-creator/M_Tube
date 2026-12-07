'use strict';
// Controlled comparison of the existing Node download and FFmpeg via the same
// HTTPS relay implementation, using identical sequential local fixture inputs.
// It does not measure live CDN capacity or direct FFmpeg TLS.
const fs=require('fs'),os=require('os'),path=require('path'),cp=require('child_process'),assert=require('assert'),E=require('events'),stream=require('stream');
const spool=require('../apps/m_tube/audio-spool'),relay=require('../apps/m_tube/media-relay');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-compare-')),file=path.join(root,'source.m4a');
const url='https://fixture.googlevideo.com/videoplayback?a=1';
(async()=>{let r;
 try{
 cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','sine=frequency=440:duration=12','-c:a','aac','-b:a','128k','-movflags','+faststart',file]);
 const data=fs.readFileSync(file),step=3276;
 let consumed=0,requests=0;
 const transport={get(opts,receive){requests++;const q=new E();let timer,res,closed=false;q.setTimeout=()=>{};q.destroy=()=>{if(closed)return;closed=true;clearTimeout(timer);if(res)res.destroy();q.emit('close');};
 process.nextTick(()=>{if(closed)return;const s=res=new stream.PassThrough();let p=0;const range=opts.headers.Range,start=range?Number(range.slice(6).split('-')[0]):0;const bytes=data.subarray(start);s.statusCode=range?206:200;s.headers={'content-type':'audio/mp4','content-length':String(bytes.length)};if(range)s.headers['content-range']='bytes '+start+'-'+(data.length-1)+'/'+data.length;receive(s);
 function pump(){if(closed)return;if(p>=bytes.length){s.end();return;}const end=Math.min(p+step,bytes.length);consumed+=end-p;const ok=s.write(bytes.subarray(p,end));p=end;if(ok)timer=setTimeout(pump,100);else s.once('drain',()=>{if(!closed)timer=setTimeout(pump,100);});}pump();});return q;}};
 const allowed=()=>true;let t=Date.now();const dest=path.join(root,'download.m4a');
 const handle=spool.start({url,file:dest,bytes:data.length,transport,allowed});await handle.promise;
 const downloadMs=Date.now()-t;assert(fs.readFileSync(dest).equals(data));assert.equal(requests,1);
 consumed=0;requests=0;r=relay.start({url,transport,allowed});const address=await r.ready;t=Date.now();
 let first=null,pcm=0;
 await new Promise((resolve,reject)=>{const proc=cp.spawn('ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-protocol_whitelist','http,tcp','-i',address,'-map','0:a:0','-f','s16le','-ac','2','-ar','48000','pipe:1']);proc.stdout.on('data',b=>{if(first===null)first=Date.now()-t;pcm+=b.length;});proc.stderr.resume();proc.once('error',reject);proc.once('close',code=>code===0?resolve():reject(Error('decode failed')));});
 assert(first!==null&&first<downloadMs);assert(pcm>1000000);assert(requests>=1);
 console.log('CONTROLLED_AUDIO_COMPARISON node_complete_ms='+downloadMs+' ffmpeg_first_pcm_ms='+first+' ffmpeg_complete_ms='+(Date.now()-t)+'; same controlled 32 KiB/s source, not a live network measurement');
 }finally{if(r)r.stop();fs.rmSync(root,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
