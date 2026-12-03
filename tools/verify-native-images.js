'use strict';
// Run with the staging output root: node tools/verify-native-images.js /tmp/staged
const assert=require('assert'),path=require('path'),kit=path.resolve(process.argv[2],'kit/runtime');
const {Recorder,setImage}=require(path.join(kit,'record'));
const {RenderClient}=require(path.join(kit,'renderd'));
const image=Buffer.from([1,2,3,255]);setImage(77,1,1,image);
const r=new Recorder(100,50);
r.clear('#000000').fillRect(0,0,100,50,'#ffffff').image(77,4,5,6,7);
const sent=[],c=new RenderClient('tubehaus_test',{},{});c.ready=true;c.placement={};c.native=true;c._write=b=>{sent.push(Buffer.from(b));return true;};
c.frame(r);
assert.deepStrictEqual(sent.map(b=>b.readUInt32LE(0)),[10,7]);
assert.deepStrictEqual(sent[0].slice(20),image);
const b=sent[1],i=40;assert.strictEqual(b.readUInt32LE(i),18);
assert.deepStrictEqual([1,2,3,4].map(k=>b.readFloatLE(i+4*k)),[4,5,6,7]);assert.strictEqual(b.readUInt32LE(i+24),77);
c.dropNativeImage(77);assert.strictEqual(sent[sent.length-1].readUInt32LE(0),11);
console.log('Native IMAGE upload, IMAGE coordinates and release verified');
