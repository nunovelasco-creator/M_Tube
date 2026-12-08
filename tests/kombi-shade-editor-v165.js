'use strict';
const assert=require('assert/strict'),path=require('path'),base=path.resolve('dist/m_tube_pcm/source/javascript'),req=n=>require(path.join(base,n));
const e=req('kombi-shade-editor'),m=req('settings-model');let p=m.values({kombiShadeWidth:'50%',kombiShadeHeight:'50%',kombiShade:'on'});
const v=e.viewport({x:0,y:0,w:520,h:300});let r=e.rect(p);const a=e.begin(p,v,r.x+5,r.y+5);assert(a);const next=e.drag(p,v,a,100,60);assert(Object.entries(next).every(([k,v])=>m.valid(k,v)));p={...p,...next};assert.equal(e.rect(p).x,95);assert.equal(e.rect(p).y,55);p={...p,...e.coordinates(p,999,999)};assert.equal(e.rect(p).x,260);assert.equal(e.rect(p).y,150);const zoom=e.resize(p,-1);assert(Object.entries(zoom).every(([k,v])=>m.valid(k,v)));assert.equal(e.rect({...p,...zoom}).w,234);
const nav=req('navigation').createNavigation(),data={prefs:p,capabilities:{clusterMedia:true,pcmDiagnostics:true}},cv={fillRect(){},roundRect(){},text(){},line(){},quad(){}};let commits=0;
const ui=req('screen').createScreen({navigation:nav,search(){},shutdown(){},option(){},shadePosition(pair,save){data.prefs={...data.prefs,...pair};if(save)commits++;return true;}});
const draw=()=>ui.draw(cv,data),go=id=>{assert(draw().some(x=>x.id===id),id);assert(ui.activate(id));};
nav.open('settings');go('settings-clusterMedia');go('kombi-shade-open');go('kombi-shade-editor');assert(ui.isShadeEditor());go('shade-left');assert.equal(e.rect(data.prefs).x,259);go('shade-zoom-out');assert.equal(e.rect(data.prefs).w,234);assert.equal(commits,2);go('back');assert(!ui.isShadeEditor());assert(draw().some(x=>x.id==='kombi-shade-editor'));ui.close();
console.log('Visual shade editor drag, pixel movement, bounded zoom, persisted valid preferences and back navigation passed.');
