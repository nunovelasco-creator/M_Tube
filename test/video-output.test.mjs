import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import output from '../apps/tubehaus_mgu/video-output.js';
import native from '../apps/tubehaus_mgu/native-video.js';
function setup(fn){const root=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-video-'));const record={videoById:new Map(),setVideo(id,p,w,h){this.videoById.set(id,{path:p,w,h});}};try{fn(root,record);}finally{fs.rmSync(root,{recursive:true,force:true});}}
test('real shared frame file, exact bytes and black cleanup',()=>setup((root,record)=>{let allow=true,drawn=[];const o=output.createVideoOutput({width:16,height:16,root,record,allowed:()=>allow,redraw:()=>{}});try{const b=Buffer.alloc(384,77);assert.equal(o.frame(b),true);const raw=fs.readFileSync(o.file);assert.equal(raw.readUInt32LE(0),0x4656474d);assert.equal(raw.readUInt32LE(16),1);assert.deepEqual(raw.subarray(64+384,64+768),b);assert.equal(o.draw({video:(...a)=>drawn.push(a)},0,0,100,50),true);assert.deepEqual(drawn[0].slice(1),[25,0,50,50,0]);const hold=fs.openSync(o.file,'r');allow=false;assert.equal(o.frame(b),false);assert.equal(fs.existsSync(o.file),false);assert.equal(record.videoById.size,0);const retained=Buffer.alloc(raw.length);fs.readSync(hold,retained,0,retained.length,0);fs.closeSync(hold);for(let i=0;i<3;i++){assert.equal(retained[64+i*384],16);assert.equal(retained[64+i*384+256],128);}}finally{o.stop();}}));
test('invalid frames terminate output',()=>setup((root,record)=>{const o=output.createVideoOutput({width:16,height:16,root,record,allowed:()=>true,redraw:()=>{}});assert.equal(o.frame(Buffer.alloc(10)),false);assert.equal(fs.existsSync(o.file),false);}));
test('missing authorization denies native start even with a capable renderer',()=>{const ctx={ui:{isVisible:()=>true,hasFocus:()=>true},display:{active:()=>true,gpu:{native:true,onScreen:true,info:{frontGate:true,video:true}}}};const v=native.createNativeVideo({ctx,record:{},redraw:()=>{}});assert.equal(!!v.allowed(),false);assert.throws(()=>v.start('https://example.invalid/a.mp4'));});
