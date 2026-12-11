'use strict';
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),cp=require('child_process'),E=require('events');
const aac=require('../dist/m_tube/source/javascript/aac-file'),head=require('../dist/m_tube/source/javascript/oap-aac-head');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-head-'));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{try{
 const source=path.join(root,'source.m4a');
 cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','sine=frequency=440:duration=45','-ac','2','-ar','48000','-c:a','aac','-b:a','96k','-movflags','empty_moov+default_base_moof','-frag_duration','1000000','-f','mp4',source]);
 const data=fs.readFileSync(source);
 // Resume has to wait for the requested timestamp and a playable margin,
 // but must not wait for the complete file when that prefix is available.
 {
  const ordinaryResume=path.join(root,'resume.m4a');
  cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','sine=frequency=440:duration=65','-ac','2','-ar','48000','-c:a','aac','-b:a','96k','-movflags','+faststart',ordinaryResume]);
  const bytes=fs.readFileSync(ordinaryResume),first=Math.floor(bytes.length*.24),second=Math.floor(bytes.length*.67),resumeAt=25;
  let response,opened=[],logs=[],requests=0;
  const transport={get(o,cb){requests++;const q=new E();q.destroy=()=>{};setImmediate(()=>{response=new E();response.statusCode=200;response.headers={'content-type':'audio/mp4','content-length':String(bytes.length)};response.destroy=()=>{};response.pause=()=>{};response.resume=()=>{};cb(response);for(let p=0;p<first;p+=32768)response.emit('data',bytes.subarray(p,Math.min(first,p+32768)));});return q;}};
  const session=aac.start({root,url:'https://fixture.invalid/media',bytes:bytes.length,sourceDuration:65,position:resumeAt,progressive:true,allowed:()=>true,ffmpeg:'ffmpeg',transport,log:c=>logs.push(c),open:o=>{
   const info=aac.infoFile(o.file);assert(o.audioOnly(o.file));opened.push({file:o.file,position:o.position,seconds:info.seconds});let finish;
   return {done:new Promise(r=>{finish=r;}),stop:reason=>finish({reason}),position:()=>o.position,ownsAudioFocus:()=>true};
  }});
  try{await sleep(550);assert.equal(opened.length,0,'must not open before the resume position is buffered');
   for(let p=first;p<second;p+=32768)response.emit('data',bytes.subarray(p,Math.min(second,p+32768)));
   for(let n=0;n<100&&opened.length===0;n++)await sleep(50);
   assert.equal(opened.length,1);assert(opened[0].file.endsWith('head.m4a'));assert.equal(opened[0].position,resumeAt);assert(opened[0].seconds>=resumeAt+8);assert(logs.includes('OAP_HEAD_RESUME_READY'));assert.equal(requests,1);
   console.log('OAP resume: buffered 25s checkpoint + margin opens before full transfer.');
  }finally{session.stop('test');await session.done;}
 }

 const ordinary=path.join(root,'ordinary.m4a');
 cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','sine=frequency=440:duration=20','-c:a','aac','-movflags','+faststart',ordinary]);
 const ordinaryData=fs.readFileSync(ordinary);
 assert.throws(()=>head.completePrefix(ordinaryData),/audio-head-unsupported/);
 const early=path.join(root,'ordinary-head.m4a');
 const ordinaryBytes=Math.floor(ordinaryData.length*.65);
 const ordinaryPlan=aac.infoPartial(ordinaryData.subarray(0,ordinaryBytes),ordinaryData.length);
 assert(ordinaryPlan.seconds>=8&&ordinaryPlan.seconds<20);
 const earlyInfo=await head.build({file:ordinary,output:early,committed:ordinaryBytes,total:ordinaryData.length,ffmpeg:'ffmpeg',allowed:()=>true,validate:aac.infoFile,validatePartial:aac.infoPartial}).promise;
 assert(earlyInfo&&earlyInfo.prefixFormat==='MP4'&&earlyInfo.seconds>=8&&earlyInfo.seconds<20);
 cp.execFileSync('ffmpeg',['-v','error','-xerror','-i',early,'-f','null','-']);
 const tampered=Buffer.from(ordinaryData.subarray(0,ordinaryBytes)),stco=tampered.indexOf(Buffer.from('stco'));
 assert(stco>0);tampered.writeUInt32BE(0,stco+12);
 assert.throws(()=>aac.infoPartial(tampered,ordinaryData.length));
 const extension=path.join(root,'ordinary-extension.m4a');
 const laterBytes=Math.floor(ordinaryData.length*.9);
 const extended=await head.build({file:ordinary,output:extension,committed:laterBytes,total:ordinaryData.length,ffmpeg:'ffmpeg',allowed:()=>true,validate:aac.infoFile,validatePartial:aac.infoPartial}).promise;
 assert(extended&&extended.seconds>earlyInfo.seconds&&extended.prefixFormat==='MP4');
 cp.execFileSync('ffmpeg',['-v','error','-xerror','-i',extension,'-f','null','-']);
 console.log('Ordinary fast-start AAC: complete samples decoded from '+ordinaryBytes+' of '+ordinaryData.length+' bytes; '+earlyInfo.seconds.toFixed(2)+' seconds playable.');
 let end=0;
 for(let p=65536;p<data.length;p+=32768){const b=head.completePrefix(data.subarray(0,p));if(!b)continue;const tmp=path.join(root,'test-head.m4a');const h=head.build({file:source,output:tmp,committed:p,ffmpeg:'ffmpeg',allowed:()=>true,validate:aac.infoFile});const info=await h.promise;if(info){end=p;assert(info.seconds>=8&&info.seconds<45);fs.unlinkSync(tmp);break;}}
 assert(end>0&&end<data.length);
 const bad=Buffer.from(data.subarray(0,end)),i=bad.indexOf(Buffer.from('tfdt'));assert(i>0);bad.write('senc',i,4,'ascii');const badFile=path.join(root,'bad.m4a');fs.writeFileSync(badFile,bad);
 await assert.rejects(head.build({file:badFile,output:path.join(root,'bad-head.m4a'),committed:bad.length,ffmpeg:'ffmpeg',allowed:()=>true,validate:aac.infoFile}).promise);
 let response,opened=[],logs=[],finishedTransfer=false,requests=0;
 const transport={get(o,cb){requests++;const q=new E();q.destroy=()=>{};setImmediate(()=>{response=new E();response.statusCode=200;response.headers={'content-type':'audio/mp4','content-length':String(data.length)};response.destroy=()=>{};response.pause=()=>{};response.resume=()=>{};cb(response);response.emit('data',data.subarray(0,end));});return q;}};
 const session=aac.start({root,url:'https://fixture.invalid/media',bytes:data.length,sourceDuration:45,progressive:true,allowed:()=>true,ffmpeg:'ffmpeg',transport,log:c=>logs.push(c),open:o=>{
  const info=aac.infoFile(o.file);assert(info.seconds>0&&o.audioOnly(o.file));const row={file:o.file,position:o.position,seconds:info.seconds};opened.push(row);let finish;return {done:new Promise(r=>{finish=r;}),stop:reason=>finish({reason}),position:()=>o.position||2,ownsAudioFocus:()=>true};
 }});
 try{
  for(let n=0;n<100&&opened.length===0;n++)await sleep(50);
  assert.equal(opened.length,1);assert(opened[0].file.endsWith('head.m4a'));assert(!finishedTransfer);
  const partial=Math.min(data.length-65536,end+262144);
  for(let p=end;p<partial;p+=65536)response.emit('data',data.subarray(p,Math.min(partial,p+65536)));
  for(let n=0;n<160&&opened.length<2;n++)await sleep(50);
  assert.equal(opened.length,2,'a longer validated head must open before transfer completes');assert(opened[1].file.endsWith('head-next.m4a'));assert(opened[1].seconds>=opened[0].seconds+8);assert(opened[1].position>=1);assert(!finishedTransfer);assert.equal(requests,1);
  for(let p=partial;p<data.length;p+=65536)response.emit('data',data.subarray(p,p+65536));
  finishedTransfer=true;response.emit('end');
  for(let n=0;n<160&&opened.length<3;n++)await sleep(50);
  assert.equal(opened.length,3);assert(opened[2].file.endsWith('track.m4a'));assert(opened[2].position>=1);assert.equal(requests,1);
  assert(logs.includes('OAP_HEAD_EXTEND'));assert(logs.some(c=>c.startsWith('OAP_HEAD_EXTENDED_S_')));assert(logs.includes('OAP_HEAD_SWITCH'));assert(logs.includes('OAP_HEAD_READY'));assert(!logs.includes('OAP_HEAD_DISABLED'));
  console.log('OAP progressive candidate: validated initial AAC before complete download, one transfer, position-preserving full-file handoff; simulated native player.');
 }finally{session.stop('test');await session.done;}
 }finally{fs.rmSync(root,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
