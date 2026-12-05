'use strict';
const assert=require('assert').strict;
const Canvas=require('../kit/runtime/canvas').Canvas;
const model=require('../apps/tubehaus_mgu_check/settings-model');
const prefs=model.values({clusterMediaDestination:'both'});
const media={state:'playing',item:{id:'trackid',title:'Uma faixa',seconds:120},position:3};
let id=0, permitted={panel:true,hud:true},ready=true,fail=false;
const sent=[];
const ctrl=require('../apps/tubehaus_mgu_check/cluster-media-controller').create({Canvas,output:{
 scene:t=>ready?(t==='hud'?{w:800,h:480}:{w:1920,h:720}):null,
 canShow:t=>permitted[t],create:(t,r)=>{sent.push(['create',t,r]);return ++id;},
 draw:(n,p)=>{assert(p instanceof Uint8Array);sent.push(['draw',n]);return !fail;},
 drop:n=>{sent.push(['drop',n]);}
}});
ctrl.update(prefs,media);assert.deepEqual(sent.map(e=>e[0]),['create','draw','create','draw']);
sent.length=0;ctrl.update(prefs,media);assert.equal(sent.length,0);
permitted.hud=false;ctrl.update(prefs,media);
assert.deepEqual(sent,[['drop',2]]);
sent.length=0;ctrl.update(model.values(),media);assert.deepEqual(sent,[['drop',1]]);
sent.length=0;permitted.hud=true;fail=true;ctrl.update(prefs,media);
assert.deepEqual(sent.map(e=>e[0]),['create','draw','drop','create','draw','drop']);
sent.length=0;fail=false;ctrl.update(prefs,media);ready=false;ctrl.update(prefs,media);
assert.deepEqual(sent.map(e=>e[0]),['create','draw','create','draw','drop','drop']);
sent.length=0;ready=true;
const artOnly=model.values({clusterMediaDestination:'kombi',kombiProgress:'off'});
ctrl.update(artOnly,media,{id:'old-track',image:{w:1,h:1,data:new Uint8Array(4)}});
ctrl.update(artOnly,media,{id:'trackid',image:{}});
assert.equal(sent.length,0,'never reserve the DKOMBI for missing or stale artwork');
ctrl.update(artOnly,media,{id:'trackid',version:1,image:{w:1,h:1,data:new Uint8Array(4).fill(255)}});
assert.deepEqual(sent.map(e=>e[0]),['create','draw']);
ctrl.update(artOnly,{...media,position:30,item:{...media.item,title:'Updated title'}},{id:'trackid',version:1,image:{w:1,h:1,data:new Uint8Array(4).fill(255)}});
assert.deepEqual(sent.map(e=>e[0]),['create','draw'],'only art is shown; a clock/title change must not re-upload it');
ctrl.update(artOnly,media,null);
assert.deepEqual(sent.map(e=>e[0]),['create','draw','drop']);
sent.length=0;ready=true;ctrl.close();ctrl.update(prefs,media);assert.equal(sent.length,0);
console.log('Display controller: separate layers, no duplicate upload, removed on denial, drop-out or disable.');
