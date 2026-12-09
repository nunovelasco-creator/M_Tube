'use strict';
const assert=require('assert'),native=require('../apps/m_tube/bube-native-clock'),pcm=require('../apps/m_tube/bube-session'),policy=require('../apps/m_tube/progressive-playback');
const n=native.start,p=pcm.start;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{try{
 let calls=[],outcomes=[],logs=[],visible=true,allowed=true,prepared=[];
 const engine={verified:true,audioMode:'pcm',available:()=>true,open(){}},fallback={audioMode:'oap-file'};
 const spec={id:'DemoVideo01',quality:720,position:0,allowed:()=>visible,audioAllowed:()=>allowed,log:(s,c)=>logs.push(c)};
 function handle(o,type){calls.push([type,o.position,o.quality]);prepared.push(o.preparedSource);return {done:Promise.resolve(outcomes.shift()||{reason:'ended'}),stop(){},phase:()=> 'playing',position:()=>4,duration:()=>30,ownsAudioFocus:()=>true};}
 native.start=o=>handle(o,'oap');pcm.start=o=>handle(o,'pcm');
 assert.equal((await policy.start({spec,fallback}).done).reason,'ended');assert.deepStrictEqual(calls,[['oap',0,720]]);
 calls=[];outcomes=[{reason:'bube-audio-route-unavailable',started:false},{reason:'ended'}];assert.equal((await policy.start({spec,fallback,progressive:engine}).done).reason,'ended');assert.deepStrictEqual(calls,[['pcm',0,720],['oap',0,720]]);
 calls=[];outcomes=[{reason:'media-network-interrupted',position:9,started:true},{reason:'ended'}];assert.equal((await policy.start({spec,fallback,progressive:engine}).done).reason,'ended');assert.deepStrictEqual(calls,[['pcm',0,720],['pcm',9,480]]);
 calls=[];outcomes=[{reason:'media-http-403',started:false}];assert.equal((await policy.start({spec,fallback,progressive:engine}).done).reason,'media-http-403');assert.equal(calls.length,1);
 calls=[];outcomes=[{reason:'media-network-interrupted',position:9,started:true}];const h=policy.start({spec,fallback,progressive:engine});await wait(30);h.stop('shutdown');assert.equal((await h.done).reason,'shutdown');assert.equal(calls.length,1);
 calls=[];prepared=[];outcomes=[{reason:'video-media-network-interrupted',position:12},{reason:'ended'}];assert.equal((await policy.start({spec:{...spec,preparedSource:{id:spec.id}},fallback}).done).reason,'ended');assert.deepStrictEqual(calls,[['oap',0,720],['oap',12,480]]);assert(prepared[0]);assert.equal(prepared[1],undefined);
 calls=[];outcomes=[{reason:'video-media-http-403'},{reason:'ended'}];assert.equal((await policy.start({spec,fallback}).done).reason,'video-media-http-403');assert.equal(calls.length,1);
 calls=[];outcomes=[{reason:'video-media-network-interrupted',position:7}];const oh=policy.start({spec,fallback});await wait(30);oh.stop('shutdown');assert.equal((await oh.done).reason,'shutdown');assert.equal(calls.length,1);
 assert(logs.includes('OAP_NETWORK_RETRY'));assert(logs.includes('OAP_NETWORK_QUALITY_DOWN'));
 assert(logs.includes('PROGRESSIVE_QUALITY_DOWN'));assert(logs.includes('OAP_FALLBACK'));
 console.log('Progressive selection, OAP fallback, transient resume at lower quality, denial handling and cancellation passed.');
 }finally{native.start=n;pcm.start=p;}})().catch(e=>{console.error(e);process.exitCode=1;});
