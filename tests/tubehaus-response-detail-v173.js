'use strict';
const assert=require('assert'),path=require('path');
(async()=>{
for(const edition of ['m_tube','m_tube_g']){
 const req=n=>require(path.resolve('dist',edition,'source/javascript',n)),id='DemoVideo01',engine=req('tubehaus-direct-engine'),detail=req('tubehaus-response-detail');
 let requests=0;const logs=[];
 const payload={playabilityStatus:{status:'UNPLAYABLE',reason:'Playback unavailable. Contact name@example.test',errorScreen:{playerErrorMessageRenderer:{subreason:{runs:[{text:'More information: https://example.test/secret?token=abcdef'}]}}}}};
 const fetch=o=>{requests++;assert.equal(o.language,'pt-PT');return {promise:Promise.resolve(Buffer.from(JSON.stringify(payload))),cancel(){}};};
 await assert.rejects(engine.start(id,'audio',{allowed:()=>true,language:'pt-PT',fetch,log:(stage,code)=>logs.push(stage+':'+code)}).promise,/playback-denied-unplayable/);
 assert.equal(requests,1);const v=detail.view();assert(v.reason.includes('Playback unavailable'));assert(v.reason.includes('[email]'));assert(v.reason.includes('[link]'));assert(!v.reason.includes('example.test'));assert(!JSON.stringify(logs).includes('Playback unavailable'));
 const cv={fillRect(){},roundRect(){},text(){},line(){},quad(){}},nav=req('navigation').createNavigation(),data={prefs:req('settings-model').values(),capabilities:{},logs:[],tubehausDetail:v};
 const ui=req('screen').createScreen({navigation:nav,search(){},shutdown(){},option(){}});
 nav.open('settings');ui.draw(cv,data);assert(ui.activate('settings-logs'));let targets=ui.draw(cv,data);assert(targets.some(t=>t.id==='logs-tubehaus-detail'));assert(ui.activate('logs-tubehaus-detail'));targets=ui.draw(cv,data);assert(targets.some(t=>t.id==='logs-tubehaus-close'));assert(ui.activate('logs-tubehaus-close'));ui.close();
 detail.clear();assert.equal(detail.view(),null);
 const audio={url:'https://r1.googlevideo.com/videoplayback?itag=140',mime:'audio/mp4',codecs:'mp4a.40.2',contentLength:1000000,bitrate:128000};
 const other={...audio,url:'https://r1.googlevideo.com/videoplayback?itag=141',bitrate:256000,audioDefault:false};
 const result=engine.select({id,lengthSec:120,audio:[audio,other],video:[]},id,'audio',720,720,{});
 assert.equal(result.audioUrl,audio.url);
 console.log(edition+' local provider detail, redaction, UI navigation, audio default and no alternate request passed');
}
})().catch(e=>{console.error(e);process.exitCode=1;});
