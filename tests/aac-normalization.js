'use strict';
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),cp=require('child_process'),EventEmitter=require('events');
const aac=require('../dist/m_tube/source/javascript/aac-file');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-aac-normalize-'));
(async()=>{try{
 const file=path.join(root,'fragmented.m4a');
 cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','sine=frequency=440:duration=2','-c:a','aac','-movflags','empty_moov+frag_keyframe+default_base_moof','-f','mp4',file]);
 const data=fs.readFileSync(file);assert.throws(()=>aac.info(data));assert(aac.infoFile(file,true));
 let opens=0;const logs=[];
 function transport(bytes){return {get(o,cb){const req=new EventEmitter();req.destroy=()=>{};setImmediate(()=>{const r=new EventEmitter();r.statusCode=200;r.headers={'content-type':'audio/mp4','content-length':String(bytes.length)};r.destroy=()=>{};r.pause=()=>{};r.resume=()=>{};cb(r);r.emit('data',bytes);r.emit('end');});return req;}};}
 function run(bytes){return aac.start({root,url:'https://fixture.invalid/media',bytes:bytes.length,allowed:()=>true,ffmpeg:'ffmpeg',transport:transport(bytes),log:c=>logs.push(c),open:o=>{opens++;assert(aac.infoFile(o.file).seconds>0);return {done:Promise.resolve({reason:'ended'}),stop(){}};}});}
 assert.deepStrictEqual(await run(data).done,{reason:'ended'});assert.equal(opens,1);assert(logs.includes('AAC_NORMALIZE_DONE'));
 const bad=Buffer.from(data);const ix=bad.indexOf(Buffer.from('tfdt'));assert(ix>0);bad.write('senc',ix,4,'ascii');assert.equal((await run(bad).done).reason,'audio-aac-invalid');assert.equal(opens,1);
 console.log('Clear fragmented AAC normalized locally; encrypted fragment marker rejected; strict native handoff passed.');
 }finally{fs.rmSync(root,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
