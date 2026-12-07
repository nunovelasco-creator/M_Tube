'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process');
const transport=require('../dist/m_tube/source/javascript/audio-python-transport'),spool=require('../dist/m_tube/source/javascript/audio-spool');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-python-reader-'));
(async()=>{try{
 const file=path.join(root,'audio'),payload=Buffer.alloc(100000,23);let calls=0,stops=0;
 const t=transport.create({allowed:()=>true,dependencies:{python:'python3',ca:'/unused'},proxy:{start:()=>({ready:Promise.resolve('http://user:secret@127.0.0.1:1234'),stop:()=>stops++})},spawn:(bin,args,opts)=>{
  calls++;assert.equal(args.length,2);assert(!args.join(' ').includes('secret'));
  return cp.spawn(bin,['-u','-c',"import sys,json; v=json.loads(sys.stdin.readline()); assert v['url'].endswith('?fixture=1'); assert v['headers']['Accept']=='audio/mp4, audio/x-m4a'; sys.stdout.buffer.write(b'{\"status\":200,\"headers\":{\"content-type\":\"audio/mp4\",\"content-length\":\"100000\"}}\\n'+bytes([23])*100000);sys.stdout.flush()"],opts);
 }});
 const h=spool.start({url:'https://fixture.googlevideo.com/videoplayback?fixture=1',file,bytes:payload.length,transport:t,allowed:()=>true});
 await h.promise;assert(fs.readFileSync(file).equals(payload));assert.equal(calls,1);assert(stops>=1);
 console.log('Python transport subprocess framing, exact bytes and one sequential request verified; synthetic child, no live CDN claim.');
 }finally{fs.rmSync(root,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
