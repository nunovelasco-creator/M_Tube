'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),os=require('os');
const {createApplication}=require('../apps/m_tube/application'),journal=require('../apps/m_tube/technical-log');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'m-tube-settings-'));
(async()=>{
 let app,rects=[],labels=[];
 const cv={fillRect(){},roundRect(x,y,w,h,r,c){rects.push({x,y,w,h,c});},text(s){labels.push(s);},line(){},quad(){}};
 function paint(){rects=[];labels=[];return app.draw(cv);}
 function tap(id){const t=paint().find(x=>x.id===id);assert(t,id);assert(app.tap(t.x+t.w/2,t.y+t.h/2));}
 try{
  app=createApplication({dir:root,capabilities:{audioRoutes:true},inspectAudio:()=>Promise.resolve([{code:'ROUTE_ANDROID_AUTO_S123_D1024',level:'INFO'}]),openAudio:()=>{throw Error('audio-http-403');}});
  paint();assert(!rects.some(x=>x.x===12&&x.w===208));
  tap('rail-settings');tap('settings-sidebar');tap('option-railHome');assert(!paint().some(x=>x.id==='rail-home'));
  assert.equal(app.setPreference('railSettings','off'),false);
  function compact(){const rail=paint().filter(x=>x.id.startsWith('rail-'));assert(rail.some(x=>x.id==='rail-settings'));assert.equal(rail[0].y,102);for(let i=1;i<rail.length;i++)assert(Math.abs(rail[i].y-rail[i-1].y-56)<=1);return rail;}
  compact();tap('option-railSubscriptions');tap('option-musicTab');tap('option-railLibrary');tap('option-railFavorites');tap('settings-next');tap('option-railResume');assert.deepStrictEqual(compact().map(x=>x.id),['rail-settings']);assert(!paint().some(x=>x.id==='top-settings'));
  tap('rail-settings');tap('settings-logs');app.log('VIDEO','video-media-http-403','ERROR');app.log('VIDEO','https://private.example/?token=PRIVATE','ERROR');paint();
  assert(labels.some(x=>x.includes('video-media-http-403')));assert(!labels.some(x=>x.includes('PRIVATE')));
  assert.equal(journal.create({dir:root}).entries()[0].code,'UNCLASSIFIED');
  tap('logs-audio-routes');await new Promise(r=>setImmediate(r));paint();assert(labels.some(x=>x.includes('ROUTE_ANDROID_AUTO_S123_D1024')));
  tap('logs-clear');assert.equal(app.data().logs.length,0);assert.equal(journal.create({dir:root}).entries().length,0);
  tap('rail-settings');tap('settings-sidebar');tap('settings-next');tap('sidebar-reset');assert(paint().some(x=>x.id==='rail-home'));assert(paint().some(x=>x.id==='rail-settings'));
  await app.shutdown();app=null;
  const j=journal.create({dir:root});for(let i=0;i<130;i++)j.add('AUDIO','OPEN','INFO');assert.equal(j.entries().length,120);
  console.log('Sidebar individual switches, recovery, wallpaper gaps, persistent sanitized logs and clear passed.');
 }finally{if(app)await app.shutdown();for(const n of fs.readdirSync(root))fs.unlinkSync(path.join(root,n));fs.rmdirSync(root);}
})().catch(e=>{console.error(e);process.exitCode=1;});
