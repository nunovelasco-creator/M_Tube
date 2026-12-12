'use strict';
const assert=require('assert'),path=require('path');
const id='DemoVideo01',url=n=>'https://r1.googlevideo.com/videoplayback?itag='+n;
const audio={url:url(140),mimeType:'audio/mp4; codecs="mp4a.40.2"',contentLength:'1000000',bitrate:128000};
const video={url:url(136),mimeType:'video/mp4; codecs="avc1.64001f"',width:1280,height:720,fps:30,bitrate:900000};
const low={...video,url:url(135),width:640,height:360};
const muxed={...low,url:url(18),mimeType:'video/mp4; codecs="avc1.42001e, mp4a.40.2"'};
const page=(formats,status='OK',details={})=>'var ytInitialPlayerResponse = '+JSON.stringify({videoDetails:{videoId:id,lengthSeconds:'120',...details},playabilityStatus:{status},streamingData:{adaptiveFormats:formats}})+';';
for(const edition of ['m_tube','m_tube_g']){
 const base=path.resolve('dist',edition,'source/javascript'),source=require(path.join(base,'local-direct-source')),model=require(path.join(base,'settings-model'));
 const current=model.values();assert.equal(current.streamEngine,'current');assert.equal(model.values({streamEngine:'local-direct'}).streamEngine,'local-direct');assert.equal(model.values({streamEngine:'bad'}).streamEngine,'current');
 const a=source.select(page([audio,video]),id,'audio',720);assert.equal(a.audioUrl,url(140));assert.equal(a.bytes,1000000);
 const v=source.select(page([audio,video,low]),id,'av',720);assert.equal(v.url,url(136));assert.equal(v.audioUrl,url(140));assert.equal(v.height,720);assert.equal(v.duration,120);
 assert.equal(source.select(page([audio,video,low]),id,'av',360).url,url(135));
 assert.equal(source.select(page([muxed]),id,'av',720).muxed,true);
 assert.throws(()=>source.select(page([audio,video],'LOGIN_REQUIRED'),id,'av',720),e=>e.code==='DIRECT_NOT_PLAYABLE');
 assert.throws(()=>source.select(page([audio,video],'OK',{isPrivate:true}),id,'av',720),e=>e.code==='DIRECT_NOT_PLAYABLE');
 assert.throws(()=>source.select(page([audio,{...video,url:'https://example.org/videoplayback'}]),id,'av',720),e=>e.code==='DIRECT_FORMAT_UNAVAILABLE');
 assert.throws(()=>source.select(page([{...audio,signatureCipher:'x'},video]),id,'av',720),e=>e.code==='DIRECT_FORMAT_UNAVAILABLE');
 assert.throws(()=>source.start(id,'audio',{allowed:()=>false}),/direct-source-unavailable/);
 const n=require(path.join(base,'navigation')).createNavigation(),screen=require(path.join(base,'screen')).createScreen({navigation:n,search:()=>{},shutdown:()=>{},option:()=>{}});
 n.open('settings');const cv={fillRect:()=>{},roundRect:()=>{},text:()=>{}};const data={prefs:current,capabilities:{audioProbe:true,region:true}};
 screen.draw(cv,data);assert(screen.activate('settings-player'));const rows=screen.draw(cv,data);assert(rows.some(x=>x.id==='option-streamEngine'));
 screen.close();
 console.log(edition+': direct audio/video selection, quality, protected content, settings and UI passed');
}
