'use strict';
const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path');
const app='../apps/m_tube/',m=require(app+'settings-model'),e=require(app+'hud-position-editor'),store=require(app+'settings-store'),screen=require(app+'screen'),nav=require(app+'navigation').createNavigation();
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-steppers-'));
try{
 const prefs=store.createSettings({dir,capabilities:{clusterMedia:true}});
 assert(prefs.setMany(e.coordinates(prefs.snapshot(),200,100)));
 assert(prefs.set('hudMediaX','step+'));assert.equal(e.rect(prefs.snapshot()).x,205);assert.equal(e.rect(prefs.snapshot()).y,100);
 assert(prefs.set('hudMediaY','step-'));assert.equal(e.rect(prefs.snapshot()).y,95);
 assert(prefs.set('hudMediaDiagonal','step+'));assert.deepEqual([e.rect(prefs.snapshot()).x,e.rect(prefs.snapshot()).y],[210,100]);
 assert(prefs.setMany(e.coordinates(prefs.snapshot(),0,0)));assert(prefs.set('hudMediaDiagonal','step-'));assert.equal(e.rect(prefs.snapshot()).x,0);
 const cv={own:true,fillRect(){},roundRect(){},text(){},line(){},quad(){}};
 const data={capabilities:{clusterMedia:true},prefs:prefs.snapshot(),hudAlignment:true};
 const ui=screen.createScreen({navigation:nav,search(){},shutdown(){},option(){},setPreference(k,v){const ok=prefs.set(k,v);data.prefs=prefs.snapshot();return ok;},beginHudEditor(){}});
 const go=id=>{const t=ui.draw(cv,data).find(x=>x.id===id);assert(t,id);assert(ui.tap(t.x+t.w/2,t.y+t.h/2));};
 nav.open('settings');go('settings-clusterMedia');go('settings-next');go('settings-next');
 for(const k of ['hudMediaX','hudMediaY','hudMediaDiagonal','hudMediaWidth','hudMediaHeight']){const ts=ui.draw(cv,data),a=ts.find(t=>t.id==='step-minus-'+k),b=ts.find(t=>t.id==='step-plus-'+k);assert(a&&b&&b.x>a.x+a.w);}
 go('step-plus-hudMediaX');assert.equal(e.rect(data.prefs).x,5);
 go('hud-position-open');assert(ui.draw(cv,data).some(t=>t.id==='hud-position-canvas'));go('hud-position-close');go('settings-next');
 go('step-minus-hudShadeTransparency');assert.equal(data.prefs.hudShadeTransparency,'50%');go('step-plus-hudShadeTransparency');assert.equal(data.prefs.hudShadeTransparency,'52%');
 ui.close();
}finally{fs.rmSync(dir,{recursive:true,force:true});}
console.log('HUD steppers, actual pixel increments, diagonal, bounded values, transparency and preserved editor.');
