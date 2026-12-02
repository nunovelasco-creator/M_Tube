'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process');
const codec=require('../apps/tubehaus_mgu/portable-codec');
const wasm=process.argv[2];if(!wasm)throw Error('Supply pinned decoder WASM');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-wasm-'));
try{
 const file=path.join(dir,'sample.ts');
 cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=320x176:rate=10','-f','lavfi','-i','sine=frequency=440:sample_rate=44100','-t','1','-c:v','libx264','-profile:v','baseline','-pix_fmt','yuv420p','-bf','0','-g','10','-c:a','aac','-f','mpegts',file]);
 const segment=fs.readFileSync(file);
 let observed=0,distinct=new Set(),last=-Infinity;
 const result=codec.decodeSegment({wasm:wasm,segment:segment,allowed:()=>true,frame:(b,m)=>{
  assert.strictEqual(m.width,320);assert.strictEqual(m.height,176);
  assert.strictEqual(b.length,320*176*3/2);assert(m.pts>=last);last=m.pts;
  distinct.add(require('crypto').createHash('sha256').update(b).digest('hex'));observed++;return true;
 }});
 assert(observed>=8&&observed<=10,'expected real decoded frames');
 assert.strictEqual(result.frames,observed);assert(distinct.size>1);
 assert(result.audio&&result.audio.length>1000,'expected real AAC payload');
 assert.strictEqual(result.audio[0],255);assert.strictEqual(result.audio[1]&240,240);
 assert.throws(()=>codec.decodeSegment({wasm:wasm,segment:segment,allowed:()=>false,frame:()=>{throw Error('must not render')}}),/not authorized/);
 let after=0;assert.throws(()=>codec.decodeSegment({wasm:wasm,segment:segment,allowed:()=>after===0,frame:()=>{after++;return true;}}),/Authorization lost|Frame rejected/);assert.strictEqual(after,1);
 assert.throws(()=>codec.decodeSegment({wasm:wasm,segment:Buffer.alloc(188),allowed:()=>true,frame:()=>true}),/Invalid transport/);
 // Exercise the same isolated worker used by the native clip session.
 const app=path.resolve(__dirname,'../apps/tubehaus_mgu');
 const dest=path.join(dir,'clip.ts');fs.writeFileSync(dest,segment);
 const staged=path.join(dir,'worker');fs.mkdirSync(staged);
 for(const name of ['clip-worker.js','portable-codec.js','vendor-h264dec.js','vendor-tsdemux.js'])fs.copyFileSync(path.join(app,name),path.join(staged,name));
 fs.copyFileSync(wasm,path.join(staged,'h264.wasm'));
 try{
  const out=cp.execFileSync(process.execPath,[path.join(staged,'clip-worker.js'),dir],{timeout:10000,maxBuffer:65536});
  const meta=JSON.parse(out.toString('utf8'));assert.strictEqual(meta.frames.length,observed);assert.strictEqual(meta.frames[0],0);assert.strictEqual(meta.bytes,fs.statSync(path.join(dir,'frames.i420')).size);
  console.log('Isolated clip worker: '+meta.frames.length+' real frames, '+meta.bytes+' bytes, PTS normalized to zero');
 }finally{for(const n of fs.readdirSync(staged))fs.unlinkSync(path.join(staged,n));fs.rmdirSync(staged);}
 console.log('Portable H264/AAC: '+observed+' distinct real decoded frames, '+result.audio.length+' audio bytes; cancellation and malformed packet rejection passed on Node '+process.version);
}finally{for(const n of fs.readdirSync(dir))fs.unlinkSync(path.join(dir,n));fs.rmdirSync(dir);}
