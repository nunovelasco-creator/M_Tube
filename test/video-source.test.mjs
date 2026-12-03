import {test} from 'node:test';
import assert from 'node:assert/strict';
import metadata from '../apps/tubehaus_mgu/public-media.js';
const id='abcdefghijk';
const format=(h,extra={})=>({url:'https://rr1.googlevideo.com/videoplayback?id=sample'+h,mimeType:'video/mp4; codecs="avc1.42001E, mp4a.40.2"',height:h,fps:30,...extra});
const page=(formats,status='OK',video={})=>'var ytInitialPlayerResponse = '+JSON.stringify({videoDetails:{videoId:id,lengthSeconds:'180',...video},playabilityStatus:{status},streamingData:{formats}})+';';
test('select compatible muxed video source with both codecs and requested resolution',()=>{
 const rows=[format(1080),format(720),format(480),format(360)];assert.equal(metadata.selectVideo(page(rows),id,'480').height,480);
 const v=metadata.selectVideo(page(rows),id,'auto');assert.equal(v.height,720);assert.equal(v.muxed,true);assert.equal(v.video,v.url);assert.equal(v.duration,180);
});
test('reject unsupported, restricted or foreign video formats',()=>{
 for(const r of [format(720,{signatureCipher:'x'}),format(720,{drmFamilies:['widevine']}),format(720,{url:'https://example.com/videoplayback'}),format(720,{mimeType:'video/mp4; codecs="avc1.42001E"'}),format(720,{fps:60})])assert.throws(()=>metadata.selectVideo(page([r]),id));
 assert.throws(()=>metadata.selectVideo(page([format(720)],'LOGIN_REQUIRED'),id));
 assert.throws(()=>metadata.selectVideo(page([format(720)],'OK',{isLiveContent:true}),id));
});
