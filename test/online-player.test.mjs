import {test} from 'node:test';
import assert from 'node:assert/strict';
import online from '../apps/tubehaus_mgu/online-player.js';
const opts={url:'https://example.invalid/video.mp4',allowed:()=>true,frame:()=>true,blank:()=>{}};
test('insecure, credential and non-http media refused',()=>{for(const url of ['http://example.org/a.mp4','https://user:pass@example.org/a.mp4','file:///tmp/a.mp4'])assert.throws(()=>online.startOnlineVideo({...opts,url}));});
test('no permission no connection',()=>assert.throws(()=>online.startOnlineVideo({...opts,allowed:()=>false}),/not permitted/));
test('unsupported frame size refused',()=>assert.throws(()=>online.startOnlineVideo({...opts,width:641}),/format/));
test('stop closes pending HTTPS request',async()=>{let blank=0;const p=online.startOnlineVideo({...opts,blank:()=>blank++});p.stop();const r=await p.done;assert.equal(r.reason,'stopped');assert.equal(blank,1);});
