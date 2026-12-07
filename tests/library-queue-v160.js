'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),os=require('os'),src=path.resolve('dist/m_tube/source/javascript'),{createApplication}=require(path.join(src,'application'));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-library-')),rows=[1,2,3,4].map(n=>({id:'DemoVideo0'+n,title:'W'.repeat(90),seconds:120})),[a,b,c,d]=rows;
(async()=>{let opened=[],prepared=[],consumed=[];
 const open=kind=>(item,o)=>{let end;const h={item,kind,done:new Promise(r=>end=r),stop:reason=>end({reason}),position:()=>90,duration:()=>120,ownsAudioFocus:()=>true,canPrefetch:()=>true,draw:()=>true};opened.push(h);return h;};
 const app=createApplication({dir,search:()=>Promise.resolve(rows),openAudio:open('audio'),nativePresentation:{verified:true,allowed:()=>true,open:open('video')},prepareNext:(v,k)=>prepared.push([v.id,k]),takePrepared:(v,k)=>{consumed.push([v.id,k]);return null;}});
 let labels=[];const paint=()=>{labels=[];return app.draw({fillRect(){},roundRect(){},line(){},quad(){},textWidth:(s,n)=>s.length*n*.8,text:(s,x,y,n)=>labels.push({s,x,y,n})});};
 const tap=id=>{assert(paint().some(t=>t.id===id),id);assert(app.activate(id));};
 const tick=()=>new Promise(r=>setImmediate(r));
 try{
 await app.searchQuery('Fixture');tap('favorite-'+c.id);tap('save-'+d.id);
 let title=paint().find(t=>t.id==='item-'+a.id),painted=labels.find(t=>t.s.startsWith('WWW'));assert(painted&&painted.s.endsWith('...'));assert(painted.x+painted.s.length*painted.n*.8<=title.x+title.w);
 await app.choose(a);assert.deepEqual(app.data().media.queue.upcoming.map(v=>v.id),[b.id,c.id,d.id]);assert.deepEqual(prepared[0],[b.id,'video']);
 tap('rail-home');assert(paint().some(t=>t.id==='video-'+b.id));assert(!paint().some(t=>t.id==='video-'+a.id));tap('video-'+b.id);await tick();assert.equal(opened[opened.length-1].item.id,b.id);assert.equal(app.data().media.queue.length,4);
 tap('rail-favorites');assert.deepEqual(app.data().items.map(v=>v.id),[c.id]);tap('rail-library');assert.deepEqual(app.data().items.map(v=>v.id),[d.id]);
 await app.searchQuery('Fixture');await app.audio(c);assert.equal(opened[opened.length-1].kind,'audio');tap('rail-music');assert.deepEqual(app.data().items.map(v=>v.id),[c.id]);tap('rail-resume');assert(app.data().items.some(v=>v.id===a.id));assert(app.data().items.some(v=>v.id===b.id));assert(!app.data().items.some(v=>v.id===c.id));
 await app.shutdown();const stored=JSON.parse(fs.readFileSync(path.join(dir,'library-v1.json'),'utf8'));assert(stored.musicHistory.some(v=>v.id===c.id));assert(!stored.history.some(v=>v.id===c.id));
 console.log('Search queue, genuine upcoming list, separate favorites/likes and audio/video history, measured ellipsis passed.');
 }finally{await app.shutdown();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
