import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {EventEmitter} from 'node:events';
import mod from '../apps/tubehaus_mgu/online-audio.js';
function wav(){const b=Buffer.alloc(44+88200);b.write('RIFF',0);b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(44100,24);b.writeUInt32LE(88200,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(b.length-44,40);for(let i=44;i<b.length;i+=2)b.writeInt16LE(Math.round(1000*Math.sin((i-44)*Math.PI*440/44100)),i);return b;}
function transport(data,type='audio/wav'){return {get(o,cb){const req=new EventEmitter();req.destroy=()=>{};process.nextTick(()=>{const r=new EventEmitter();r.headers={'content-type':type,'content-length':data.length};r.statusCode=200;r.destroy=()=>{};cb(r);r.emit('data',data);r.emit('end');});return req;}};}
test('real PCM audio is validated; other containers rejected',()=>{assert.equal(mod.waveInfo(wav()).seconds,1);assert.throws(()=>mod.waveInfo(Buffer.from('video')));const b=wav();b.writeUInt16LE(3,20);assert.throws(()=>mod.waveInfo(b));});
test('online audio writes real PCM file, opens native port, then cleans',async()=>{const root=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-audio-'));try{let played=false;const h=mod.startOnlineAudio({root,url:'https://example.org/music.wav',allowed:()=>true,transport:transport(wav()),open:o=>{assert.equal(mod.waveInfo(fs.readFileSync(o.file)).seconds,1);assert.ok(o.audioOnly(o.file));played=true;return {stop(){},done:Promise.resolve({reason:'ended'})};}});assert.equal((await h.done).reason,'ended');assert.ok(played);assert.deepEqual(fs.readdirSync(root),[]);}finally{fs.rmSync(root,{recursive:true,force:true});}});
test('rejects invalid media and cleans temp directory',async()=>{const root=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-audio-'));try{const h=mod.startOnlineAudio({root,url:'https://example.org/music.wav',allowed:()=>true,transport:transport(wav(),'video/mp4'),open:()=>{throw Error('must not open');}});assert.equal((await h.done).reason,'audio-source-error');assert.deepEqual(fs.readdirSync(root),[]);}finally{fs.rmSync(root,{recursive:true,force:true});}});
