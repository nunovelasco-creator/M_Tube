'use strict';
const fs=require('fs'),os=require('os'),path=require('path'),cp=require('child_process'),assert=require('assert'),E=require('events'),stream=require('stream');
const src=path.resolve('dist/m_tube/source/javascript'),consumer=require(path.join(src,'bube-ffmpeg-audio')),aac=require(path.join(src,'aac-file')),head=require(path.join(src,'oap-aac-head'));
const root=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-ffmpeg-oap-')),source=path.join(root,'source.m4a'),output=path.join(root,'output.m4a');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{let h;try{
 cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','sine=frequency=440:duration=45','-ac','2','-ar','48000','-c:a','aac','-b:a','96k','-movflags','+faststart',source]);
 const data=fs.readFileSync(source),url='https://fixture.googlevideo.com/videoplayback?a=1';
 let logs=[];
 const transport={get(opts,receive){const q=new E();let res,timer,closed=false;q.setTimeout=()=>q;q.destroy=()=>{if(closed)return;closed=true;clearTimeout(timer);if(res)res.destroy();q.emit('close');};
 process.nextTick(()=>{if(closed)return;const s=res=new stream.PassThrough(),range=opts.headers.Range,start=range?Number(range.slice(6).split('-')[0]):0;let p=start;s.statusCode=range?206:200;s.headers={'content-type':'audio/mp4','content-length':String(data.length-start)};if(range)s.headers['content-range']='bytes '+start+'-'+(data.length-1)+'/'+data.length;receive(s);
 function pump(){if(closed)return;if(p>=data.length){s.end();return;}const end=Math.min(p+32768,data.length);const ok=s.write(data.subarray(p,end));p=end;if(ok)timer=setTimeout(pump,100);else s.once('drain',pump);}pump();});return q;}};
 h=consumer.start({url,file:output,ffmpeg:'ffmpeg',allowed:()=>true,transport,log:c=>logs.push(c)});
 const result=await h.promise;assert(result.bytes>65536);assert(logs.includes('AUDIO_CLIENT_FFMPEG'));assert(logs.includes('AUDIO_FFMPEG_TRANSFER_DONE'));aac.infoFile(output,true);
 const prefix=path.join(root,'head.m4a');let found=false;
 for(let n=65536;n<result.bytes;n+=32768){const info=await head.build({file:output,output:prefix,committed:n,ffmpeg:'ffmpeg',allowed:()=>true,validate:aac.infoFile}).promise;if(info){assert(info.seconds>=8&&info.seconds<45);found=true;break;}}
 assert(found,'remuxed FFmpeg output supports the existing immutable OAP prefix');
 cp.execFileSync('ffmpeg',['-v','error','-xerror','-i',prefix,'-f','null','-']);
 console.log('Bube-style FFmpeg consumer: authorized fixture relay, valid AAC fragments, existing OAP head compatibility; no live MGU claim.');
 }finally{if(h)h.cancel();fs.rmSync(root,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
