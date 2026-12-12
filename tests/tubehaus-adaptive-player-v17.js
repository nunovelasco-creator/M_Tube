'use strict';
const assert=require('assert'),path=require('path');
(async()=>{
for(const edition of ['m_tube','m_tube_g']){
 const base=path.resolve('dist',edition,'source/javascript'),req=n=>require(path.join(base,n));
 const p=req('tubehaus-adaptive-player'),a=p.policy(720),s={position:10,duration:150,focus:true,visible:true,seeking:false,state:'stalled',cache:{loaded:1,capacity:24}};
 assert.equal(a.observe(s,0),null);assert.equal(a.observe(s,7999),null);assert.equal(a.observe(s,8000),480);
 a.commit(480,8000);assert.equal(a.quality(),480);assert.equal(a.observe(s,9000),null);assert.equal(a.observe(s,37999),null);assert.equal(a.observe(s,38000),360);
 a.commit(360,38000);assert.equal(a.observe(s,100000),null);
 const b=p.policy(720);b.observe(s,0);b.observe({...s,state:'playing'},9000);assert.equal(b.observe(s,10000),null);assert.equal(b.observe({...s,seeking:true},20000),null);assert.equal(b.observe({...s,focus:false},30000),null);assert.equal(b.observe({...s,position:148},40000),null);
 const engine={audioMode:'oap-file'},calls=[],log=[],spec={id:'DemoVideo01',quality:720,position:0,allowed:()=>true,audioAllowed:()=>true,log:(stage,c)=>log.push(c)};
 let outcomes=[{reason:'video-media-network-interrupted',position:17},{reason:'ended',position:100}];
 const startNative=o=>{calls.push({quality:o.quality,position:o.position,engine:o.engine,prepared:o.preparedSource});return {done:Promise.resolve(outcomes.shift()),stop(){},position:()=>17,duration:()=>100};};
 assert.equal((await p.start({spec:{...spec,preparedSource:{id:spec.id}},engine,startNative}).done).reason,'ended');
 assert.deepStrictEqual(calls.map(c=>[c.quality,c.position]),[[720,0],[480,17]]);assert(calls.every(c=>c.engine===engine));assert(calls[0].prepared);assert.equal(calls[1].prepared,undefined);
 calls.length=0;outcomes=[{reason:'video-media-http-403',position:0}];assert.equal((await p.start({spec,engine,startNative}).done).reason,'video-media-http-403');assert.equal(calls.length,1);
 calls.length=0;outcomes=[{reason:'tubehaus-playback-denied',position:0}];assert.equal((await p.start({spec,engine,startNative}).done).reason,'tubehaus-playback-denied');assert.equal(calls.length,1);
 const clock=req('bube-native-clock'),old=clock.start,prog=req('progressive-playback'),oldProg=prog.start;let direct=0,original=0;const g={ready:true,native:true,onScreen:true,front:true,info:{frontGate:true,video:true},dropVideo(){}};
 const fallback={audioMode:'oap-file',available:()=>true},dedicated={audioMode:'oap-file',available:()=>true};let select=dedicated;
 clock.start=o=>{assert.equal(o.engine,dedicated);direct++;return {done:Promise.resolve({reason:'ended'}),stop(){}};};prog.start=o=>{assert.equal(o.fallback,fallback);original++;return {done:Promise.resolve({reason:'ended'})};};
 try{const id7=req('id7-video').create({displayPort:{verified:true,canPresentVideo:()=>true},renderer:()=>g,visible:()=>true,audioAllowed:()=>true,bubeEngine:fallback,tubehausEngine:()=>select,openTrackAudio(){}});
 const opts={allowed:()=>true,sessionAllowed:()=>true,quality:720};await id7.open({id:spec.id},opts).done;select=null;await id7.open({id:spec.id},opts).done;assert.equal(direct,1);assert.equal(original,1);
 }finally{clock.start=old;prog.start=oldProg;}
 console.log(edition+' separate TubeHaus player routing, buffer policy, recovery and refusal tests passed');
}
})().catch(e=>{console.error(e);process.exitCode=1;});
