'use strict';
// Synthesized UMP envelope with real, independently encoded picture and sound tracks.
const assert=require('assert'),path=require('path'),cp=require('child_process');
const sabr=require(path.resolve('dist/tubehaus_mgu_check/source/javascript/sabr-parts.js'));
function ump(n){
 if(n<128)return Buffer.from([n]);
 if(n<16384)return Buffer.from([128+(n&63),n>>6]);
 return Buffer.from([192+(n&31),(n>>5)&255,n>>13]);
}
function part(t,bytes){const b=Buffer.from(bytes);return Buffer.concat([ump(t),ump(b.length),b]);}
function ff(args){return cp.execFileSync('ffmpeg',['-hide_banner','-loglevel','error'].concat(args),{maxBuffer:2*1024*1024});}
const video=ff(['-f','lavfi','-i','testsrc2=size=128x72:rate=25','-t','1','-c:v','libx264','-movflags','frag_keyframe+empty_moov','-f','mp4','-']);
const audio=ff(['-f','lavfi','-i','sine=frequency=440','-t','1','-c:a','aac','-movflags','frag_keyframe+empty_moov','-f','mp4','-']);
const env=Buffer.concat([part(20,[8,0,24,18]),part(20,[8,1,24,140,1]),
 part(21,Buffer.concat([Buffer.from([0]),video.slice(0,200)])),
 part(21,Buffer.concat([Buffer.from([1]),audio])),part(22,[1]),
 part(21,Buffer.concat([Buffer.from([0]),video.slice(200)])),part(22,[0])]);
for(const stride of [1,113,65536]){
 const cursor=sabr.create();
 for(let i=0;i<env.length;i+=stride)cursor.push(env.slice(i,i+stride));
 const [sound,picture]=cursor.finish();
 assert.strictEqual(sound.itag,140);assert.deepStrictEqual(sound.data,audio);
 assert.strictEqual(picture.itag,18);assert.deepStrictEqual(picture.data,video);
}
function reject(b,pattern){const parser=sabr.create();assert.throws(()=>{parser.push(b);parser.finish();},pattern);}
reject(env.slice(0,-1),/incomplete/);
reject(part(21,[7,9]),/orphan/);
reject(Buffer.concat([env,part(58,[8,1])]),/server-control/);
reject(Buffer.concat([env,part(43,[8,1])]),/server-control/);
reject(Buffer.from([21,240,1,0,32,0]),/part-limit/);
console.log('UMP: real H.264 and AAC bytes reconstructed from interleaved fragments; truncated, oversized and restricted responses rejected.');
