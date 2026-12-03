'use strict';
const assert=require('assert'),path=require('path');
const media=require(path.resolve('dist/tubehaus_mgu_check/source/javascript/public-media.js'));
const id='jNQXAC9IVRw';
const base='https://r1.googlevideo.com/videoplayback';
const mp4={url:base+'?itag=18',mimeType:'video/mp4; codecs="avc1.42001e, mp4a.40.2"',height:360,fps:30};
const aac={url:base+'?itag=140',mimeType:'audio/mp4; codecs="mp4a.40.2"',contentLength:'256',bitrate:256};
const page=(adaptive,formats,status)=>'var ytInitialPlayerResponse = '+JSON.stringify({
  videoDetails:{videoId:id,isLiveContent:false,lengthSeconds:'20'},playabilityStatus:{status:status||'OK'},
  streamingData:{adaptiveFormats:adaptive,formats}
})+';';
assert.strictEqual(media.selectAudio(page([aac],[mp4]),id).audioUrl,aac.url);
assert.strictEqual(media.selectAudio(page(undefined,[mp4]),id).muxed,true);
assert.strictEqual(media.selectAudio(page([],[mp4]),id).audioUrl,mp4.url);
assert.throws(()=>media.selectAudio(page([],[Object.assign({},mp4,{drmFamilies:['protected']})]),id));
assert.throws(()=>media.selectAudio(page([],[Object.assign({},mp4,{url:'https://example.com/videoplayback'})]),id));
assert.throws(()=>media.selectAudio(page([aac],[mp4],'LOGIN_REQUIRED'),id));
console.log('Public AAC selection, progressive MP4 fallback and rejection checks passed.');
