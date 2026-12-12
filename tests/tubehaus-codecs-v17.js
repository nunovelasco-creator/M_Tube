'use strict';
const assert=require('assert'),path=require('path');
for(const edition of ['m_tube','m_tube_g']){
 const req=n=>require(path.resolve('dist',edition,'source/javascript',n)),codecs=req('tubehaus-codecs'),direct=req('tubehaus-direct-engine'),sabr=req('sabr-network'),model=req('settings-model'),id='DemoVideo01';
 const caps=['h264','vp9','av1'];assert.deepStrictEqual(codecs.fromText(' V..... vp9 VP9\n V..... libdav1d AV1\n'),caps);
 assert.deepStrictEqual(codecs.fromText(' V..... h264 H264\n'),['h264']);
 assert.throws(()=>codecs.admitted({codec:'av1',videoCodecs:['h264']}),/codec-unavailable/);
 const audio={mime:'audio/mp4',codecs:'mp4a.40.2',url:'https://test.googlevideo.com/videoplayback?itag=140',contentLength:1000000,bitrate:128000};
 const base={height:720,width:1280,fps:25,bitrate:1000000,contentLength:10000000};
 const videos=[{...base,mime:'video/mp4',codecs:'avc1.42001e',url:'https://test.googlevideo.com/videoplayback?itag=136'},{...base,mime:'video/webm',codecs:'vp09.00.31.08',url:'https://test.googlevideo.com/videoplayback?itag=247'},{...base,mime:'video/mp4',codecs:'av01.0.05M.08',url:'https://test.googlevideo.com/videoplayback?itag=398'}];
 const info={id,lengthSec:60,audio:[audio],video:videos};
 for(const k of caps){
  const media=direct.select(info,id,'av',720,720,{codec:k,videoCodecs:caps});
  assert.equal(media.codec,k);assert.equal(media.container,k==='vp9'?'webm':'mp4');
  assert.equal(media.audioUrl,audio.url);assert.equal(model.values({tubehausCodec:k}).tubehausCodec,k);
 }
 assert.throws(()=>direct.select(info,id,'av',720,720,{codec:'av1',videoCodecs:['h264']}),/codec-unavailable/);
 const p={videoDetails:{videoId:id,lengthSeconds:'60'},playabilityStatus:{status:'OK'},playerConfig:{mediaCommonConfig:{mediaUstreamerRequestConfig:{videoPlaybackUstreamerConfig:'Y29uZmln'}}},streamingData:{serverAbrStreamingUrl:'https://test.googlevideo.com/videoplayback',adaptiveFormats:[{itag:140,mimeType:'audio/mp4; codecs="mp4a.40.2"',contentLength:'1000000'},...videos.map((v,i)=>({...v,itag:136+i,mimeType:'video/mp4; codecs="'+v.codecs+'"'}))]}};
 for(const k of caps)assert.equal(sabr.selectPlayer(p,id,720,'auto',{codec:k,videoCodecs:caps}).source.codec,k);
 assert.throws(()=>sabr.selectPlayer(p,id,720,'auto',{codec:'vp9',videoCodecs:['h264']}),/codec-unavailable/);
 // Explicit policy is restricted to TubeHaus callers. Ordinary Bube shape still rejects VP9.
 assert.throws(()=>req('resolver').shape({id,duration:60,formats:[{ext:'webm',protocol:'https',vcodec:'vp9',acodec:'none',height:720,url:videos[1].url},{ext:'m4a',protocol:'https',vcodec:'none',acodec:'mp4a.40.2',filesize:1000000,url:audio.url}]},id,'av',720),/No compatible/);
 console.log(edition+' VP9 / AV1 capability guard, direct and SABR selection, unchanged Bube format policy passed');
}
