import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {EventEmitter} from 'node:events';
import pub from '../apps/tubehaus_mgu/public-media.js';
import aac from '../apps/tubehaus_mgu/aac-file.js';
const id='abcdefghijk';
const page=(n,v)=>'<html><script>var '+n+' = '+JSON.stringify(v)+';</script></html>';
const title={runs:[{text:'Clip with } and "quoted" title'}]};
test('direct public search parses JSON without executing remote script',()=>{
 const data={contents:{section:{contents:[{videoRenderer:{videoId:id,title,ownerText:{runs:[{text:'Creator'}]},lengthText:{simpleText:'1:23'}}},{videoRenderer:{videoId:id,title}},{videoRenderer:{videoId:'invalid',title}}]}}};
 const html=page('ytInitialData',data);
 const rows=pub.parseResults(html);assert.equal(rows.length,1);assert.equal(rows[0].title,title.runs[0].text);assert.equal(rows[0].seconds,83);
 assert.equal(new URL(pub.searchUrl('music & test')).searchParams.get('search_query'),'music & test');
 assert.throws(()=>pub.parseResults('<html>Consent required</html>'));
});
const url='https://rr1.example.googlevideo.com/videoplayback?x=1';
const fmt={url,mimeType:'audio/mp4; codecs="mp4a.40.2"',contentLength:'1000',bitrate:128000};
const response=(formats,status='OK')=>page('ytInitialPlayerResponse',{videoDetails:{videoId:id},playabilityStatus:{status},streamingData:{adaptiveFormats:formats}});
test('audio selection rejects restrictions, encryption and incompatible origins',()=>{
 assert.equal(pub.selectAudio(response([fmt]),id).audioUrl,url);
 for(const f of [{...fmt,url:'https://example.org/videoplayback'},{...fmt,signatureCipher:'x'},{...fmt,drmFamilies:['widevine']},{...fmt,mimeType:'video/mp4'},{...fmt,contentLength:'999999999'}])assert.throws(()=>pub.selectAudio(response([f]),id));
 assert.throws(()=>pub.selectAudio(response([fmt],'LOGIN_REQUIRED'),id));
 assert.throws(()=>pub.selectAudio(response([fmt]),'xxxxxxxxxxx'));
});
test('real AAC container is accepted and mixed video/invalid files rejected',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-aac-'));
 try{
  const audio=path.join(dir,'sample.m4a'),video=path.join(dir,'mixed.mp4');
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','sine=frequency=440:sample_rate=44100','-t','1','-c:a','aac','-ac','2',audio]);
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=160x96:rate=5','-f','lavfi','-i','sine=frequency=440','-t','1','-c:v','libx264','-c:a','aac',video]);
  const b=fs.readFileSync(audio);assert.equal(aac.info(b).rate,44100);
  assert.throws(()=>aac.info(fs.readFileSync(video)));
  assert.throws(()=>aac.info(b.subarray(0,b.length-3)));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('direct JSON search uses a bounded TLS POST and returns real response-shaped metadata',async()=>{
 const payload=Buffer.from(JSON.stringify({contents:{videoRenderer:{videoId:id,title,lengthText:{simpleText:'1:23'}}}}));
 let opts,body;
 const transport={request(o,callback){opts=o;const req=new EventEmitter();req.destroy=()=>{};req.end=b=>{body=JSON.parse(b);queueMicrotask(()=>{const res=new EventEmitter();res.statusCode=200;res.headers={'content-type':'application/json','content-length':String(payload.length)};res.destroy=()=>{};callback(res);res.emit('data',payload);res.emit('end');});};return req;}};
 const rows=await pub.search('música',()=>true,transport,'pt-PT').promise;
 assert.equal(opts.method,'POST');assert.equal(opts.rejectUnauthorized,true);assert.equal(typeof opts.lookup,'function');
 assert.equal(body.query,'música');assert.equal(body.context.client.gl,'PT');assert.equal(rows[0].id,id);
});
