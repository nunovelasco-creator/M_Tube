'use strict';
const assert=require('assert'),path=require('path');
(async()=>{
for(const edition of ['m_tube','m_tube_g']){
 const req=n=>require(path.resolve('dist',edition,'source/javascript',n));
 const id='DemoVideo01',audioUrl='https://r1.googlevideo.com/videoplayback?itag=140',v360={id,height:360,duration:100,url:'https://r1.googlevideo.com/videoplayback?itag=134',audioUrl};
 const v720={id,height:720,duration:100,url:'https://r1.googlevideo.com/videoplayback?itag=136',audioUrl,variants:[v360]};
 let now=1000,pos=20,visible=true,opened=0,closed=0,pictureClosed=0,commands=[];
 const decoder={source:v360,file:'/fixture',command:async s=>{commands.push(s);return s==='status'?{ok:true,id,state:'playing',pos,frames:2}:{ok:true};},close:async()=>{closed++;}};
 const handoff=req('tubehaus-picture-switch').create({allowed:()=>true,visible:()=>visible,position:()=>pos,now:()=>now,wait:async ms=>{now+=ms;},fork:()=>({available:()=>true,open:async spec=>{opened++;assert(!spec.onSourceReady);assert.equal(spec.preparedSource.url,v360.url);return decoder;}}),makePicture:()=>({read:()=>({seq:1}),close:()=>{pictureClosed++;}})});
 const result=handoff.start(v720,360);for(let i=0;i<20&&!handoff.candidate();i++)await new Promise(r=>setImmediate(r));
 const j=handoff.candidate();assert(j);assert.equal(opened,1);assert.equal(closed,0);assert(commands.includes('sound off'));assert(handoff.commit(j));assert(await result);assert.equal(closed,0);handoff.stop();assert.equal(closed,0);
 const h2=req('tubehaus-picture-switch').create({allowed:()=>true,visible:()=>visible,position:()=>pos,now:()=>now,wait:async ms=>{now+=ms;},fork:()=>({available:()=>true,open:async()=>decoder}),makePicture:()=>({read:()=>({seq:1}),close:()=>{pictureClosed++;}})});
 const r2=h2.start(v720,360);for(let i=0;i<20&&!h2.candidate();i++)await new Promise(r=>setImmediate(r));assert(h2.candidate());now+=1900;assert.equal(h2.candidate(),null);assert.equal(await r2,false);assert.equal(closed,1);assert.equal(pictureClosed,1);
 const p=req('tubehaus-adaptive-player').policy(720);p.commit(480,0);const healthy={position:10,duration:120,visible:true,focus:true,seeking:false,state:'playing',cache:{loaded:24,capacity:24}};assert.equal(p.observe(healthy,1000),null);assert.equal(p.observe(healthy,59999),null);assert.equal(p.observe(healthy,60000),720);
 let monitor=null,stopCount=0,launchCount=0,switchCount=0,finish,commitSwitch,clock=0;
 const audioHandle={done:new Promise(r=>{finish=r;}),stop(){stopCount++;finish({reason:'stopped'});},position:()=>10,duration:()=>120,ownsAudioFocus:()=>true,transportState:()=>({state:'stalled',cache:{loaded:1,capacity:24}}),switchQuality(q){switchCount++;assert.equal(q,480);return new Promise(r=>{commitSwitch=r;});}};
 const playback=req('tubehaus-adaptive-player').start({spec:{id,quality:720,position:0,allowed:()=>true,audioAllowed:()=>true},engine:{audioMode:'oap-file'},now:()=>clock,schedule:f=>{monitor=f;return 1;},unschedule:()=>{},startNative:()=>{launchCount++;return audioHandle;}});
 monitor();clock=8000;monitor();await new Promise(r=>setImmediate(r));assert.equal(switchCount,1);assert.equal(stopCount,0);assert.equal(playback.progress().quality,720);
 commitSwitch(true);await new Promise(r=>setImmediate(r));assert.equal(playback.progress().quality,480);assert.equal(launchCount,1);assert.equal(stopCount,0);finish({reason:'ended'});assert.equal((await playback.done).reason,'ended');
 console.log(edition+' standby picture handoff, uninterrupted audio session, cancellation and upward quality passed');
}
})().catch(e=>{console.error(e);process.exitCode=1;});
