import {test} from 'node:test';
import assert from 'node:assert/strict';
import mod from '../ui/playback-controller.js';
const {createPlaybackController}=mod;
const good={gear:'P',speedKmh:0,foreground:true,awake:true};
function setup(){
 let now=0,tick=null,blank=0,stop=0,present=null;
 const c=createPlaybackController({blank:()=>blank++,stop:()=>stop++,start:(m,guard)=>{present=guard},setInterval:f=>{tick=f;return 1},clearInterval:()=>{tick=null}},{now:()=>now,maxAgeMs:1000});
 return {c,advance:n=>{now+=n;if(tick)tick()},counts:()=>({blank,stop}),present:()=>present&&present(),running:()=>!!tick};
}
test('missing observation blocks playback',async()=>{const {c}=setup();await assert.rejects(c.start('clip'));});
test('parked foreground starts; exit blanks and releases timer',async()=>{const x=setup();x.c.observe(good);await x.c.start('clip');assert.equal(x.present(),true);x.c.observe({...good,foreground:false});assert.equal(x.present(),false);assert.equal(x.running(),false);assert.ok(x.counts().blank>=2)});
for(const change of [{gear:'D'},{speedKmh:1},{speedKmh:NaN},{awake:false},{gear:null}])test('invalid state '+JSON.stringify(change),async()=>{const x=setup();x.c.observe(good);await x.c.start('clip');x.c.observe({...good,...change});assert.equal(x.present(),false);await assert.rejects(x.c.start('clip'))});
test('stale status expires automatically',async()=>{const x=setup();x.c.observe(good);await x.c.start('clip');x.advance(1001);assert.equal(x.running(),false);assert.equal(x.present(),false)});
test('stop invalidates in-flight start',async()=>{const x=setup();x.c.observe(good);const p=x.c.start('clip');x.c.stop();await assert.rejects(p);assert.equal(x.running(),false)});
test('dispose prevents restart',async()=>{const x=setup();x.c.observe(good);x.c.dispose();x.c.observe(good);await assert.rejects(x.c.start('clip'))});
