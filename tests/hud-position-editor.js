'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const src=path.resolve('dist/m_tube/source/javascript'),req=n=>require(path.join(src,n));
const e=req('hud-position-editor'),m=req('settings-model'),model=req('cluster-media');
for(const width of ['20%','60%','120%']){const p=m.values({hudMediaWidth:width}),v=e.viewport({x:280,y:150,w:760,h:300}),r=e.rect(p),a=e.begin(p,v,v.x+(r.x+1)*v.k,v.y+(r.y+1)*v.k);assert(a);for(const [x,y] of [[120,100],[500,350],[800,480],[-20,-20]]){const pair=e.drag(p,v,a,v.x+x*v.k,v.y+y*v.k),next=e.rect({...p,...pair});assert(model.hudRectAllowed(next));assert(m.valid('hudMediaX',pair.hudMediaX));assert(m.valid('hudMediaY',pair.hudMediaY));}}
// At default 60% height, y=320 would extend beyond the granted 378px bottom.
const tall=m.values({hudMediaWidth:'20%'}),clipped=e.rect({...tall,...e.coordinates(tall,400,320)});assert.equal(clipped.y+clipped.h,378);assert(model.hudRectAllowed(clipped));
// A shorter card fits the target; verify exact coordinate mapping independently.
const p=m.values({hudMediaWidth:'20%',hudMediaHeight:'20%'}),pair=e.coordinates(p,400,320);const r=e.rect({...p,...pair});assert(Math.abs(r.x-400)<=1&&Math.abs(r.y-320)<=1);assert(model.hudRectAllowed(r));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-editor-')),file=path.join(dir,'preferences-v3.json');
let projected;
const app=req('application').createApplication({dir,capabilities:{clusterMedia:true},clusterController:{update(p,s,a,active){projected=active?e.rect(p):null;},clear(){}},openAudio(){throw Error('not a playback test');}});
const cv={own:true,fillRect(){},roundRect(){},line(){},quad(){},text(){}};
function press(id){app.draw(cv);assert(app.activate(id),id);}
(async()=>{try{
 press('rail-settings');press('settings-clusterMedia');press('settings-next');press('settings-next');
 assert(app.setPreference('hudMediaWidth','20%'));press('hud-position-open');
 const targets=app.draw(cv),t=targets.find(q=>q.id==='hud-position-canvas');assert(t&&projected);
 const v=e.viewport(t),before={...projected},x=v.x+(before.x+before.w/2)*v.k,y=v.y+(before.y+before.h/2)*v.k,old=fs.readFileSync(file,'utf8');
 assert(app.touch(1,x,y));assert(app.touch(2,x+30,y+20));assert(projected.x>before.x);assert(projected.y>before.y);assert.equal(fs.readFileSync(file,'utf8'),old);
 app.draw(cv);assert(app.touch(3,x+30,y+20));assert.notEqual(fs.readFileSync(file,'utf8'),old);assert.deepEqual(projected,e.rect(app.data().prefs));
 const beforeZoom={...projected};press('hud-zoom-in');assert(projected.w>beforeZoom.w&&projected.h>beforeZoom.h);assert(model.hudRectAllowed(projected));assert.equal(JSON.parse(fs.readFileSync(file,'utf8')).hudMediaWidth,'30%');press('hud-zoom-out');assert.equal(projected.w,beforeZoom.w);assert.equal(projected.h,beforeZoom.h);press('hud-position-close');assert.equal(projected,null);
 console.log('HUD position editor: shared geometry, live movement, commit on release, protected region and cleanup.');
}finally{await app.shutdown();fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
