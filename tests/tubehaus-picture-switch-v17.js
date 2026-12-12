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
 console.log(edition+' standby picture handoff, same-audio variant, cancellation and upward quality passed');
}
})().catch(e=>{console.error(e);process.exitCode=1;});
