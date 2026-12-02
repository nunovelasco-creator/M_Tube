import {test} from 'node:test';
import assert from 'node:assert/strict';
import bridge from '../apps/tubehaus_mgu/server-media.js';
const item={id:'abcdefghijk',title:'Authorized clip'},base='https://example.org/tube/';
const valid={schema:1,id:item.id,authorized:true,seconds:10,videoTs:'mgu/media/abcdefghijk/clip.ts',audioUrl:'mgu/media/abcdefghijk/audio.wav'};
test('same origin bridge resolution supports reverse proxy prefix',()=>{assert.equal(bridge.endpoint(base,item.id).href,base+'mgu/video/'+item.id);const s=bridge.normalize(base,item,valid);assert.equal(s.videoFormat,'ts');assert.equal(s.audioUrl,base+'mgu/media/abcdefghijk/audio.wav');});
test('rejects unsolicited or unbounded streams and cross origin URLs',()=>{for(const r of [{...valid,authorized:false},{...valid,seconds:11},{...valid,id:'xxxxxxxxxxx'},{...valid,videoTs:'https://other.example/clip.ts'},{...valid,audioUrl:'mgu/media/abcdefghijk/audio.wav?x=1'}])assert.throws(()=>bridge.normalize(base,item,r));assert.throws(()=>bridge.endpoint('http://example.org',item.id));assert.throws(()=>bridge.endpoint(base,'../foo'));});
