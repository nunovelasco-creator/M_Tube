'use strict';
const assert=require('assert'),session=require('../apps/m_tube/session');
async function run(){
 let phase='source',resolveDone;
 const h={progress:()=>({stage:'transfer',received:50,total:100,percent:50,bytesPerSecond:5}),phase:()=>phase,position:()=>phase==='playing'?1:null,duration:()=>20,ownsAudioFocus:()=>phase==='playing',stop:r=>resolveDone({reason:r}),done:new Promise(r=>resolveDone=r)};
 const events=[];let passed=false;
 const s=session.createSession({openAudio:()=>h,preferMuxed:()=>true,log:(stage,code)=>events.push(code),nativePresentation:{verified:true,allowed:()=>true,open:(item,o)=>{passed=o.preferMuxed;return h;}}});
 assert(await s.play([{id:'DemoVideo01',title:'Fixture'}],'DemoVideo01','video'));
 assert.equal(passed,true);assert(events.includes('MUXED_MODE_ON'));
 assert.equal(s.snapshot().state,'opening');assert.equal(s.snapshot().phase,'source');assert.equal(s.snapshot().position,null);
 phase='audio';assert.equal(s.snapshot().state,'opening');assert.equal(s.snapshot().progress.percent,50);
 phase='playing';assert.equal(s.snapshot().state,'playing');assert.equal(s.snapshot().position,1);
 await s.stop();assert.equal(s.snapshot().state,'idle');
 console.log('Startup snapshot reflects actual readiness.');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
