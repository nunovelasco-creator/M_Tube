'use strict';
const assert=require('assert/strict'),path=require('path'),base=path.resolve('dist/m_tube/source/javascript'),req=n=>require(path.join(base,n));
const settings=req('settings-model'),shade=req('kombi-shade'),media=req('cluster-media'),render=req('cluster-media-card').render,Canvas=require('../kit/runtime/canvas').Canvas;
const scene={w:1920,h:720},prefs=settings.values({clusterMediaDestination:'both',kombiShade:'on',kombiCover:'off',kombiProgress:'off',kombiShadeWidth:'50%',kombiShadeHeight:'40%',kombiShadeTransparency:'25%',kombiShadeX:'-50',kombiShadeY:'0',kombiShadeDiagonal:'20',kombiShadePositionX:'auto',kombiShadePositionY:'auto'});
const session={state:'playing',item:{id:'DemoVideo01',title:'Track',seconds:120},position:20},img={w:1,h:1,data:new Uint8Array([200,100,50,255])};
const original=media.box('panel',scene,settings.values());assert.deepEqual(media.box('panel',scene,prefs),original);
const g=shade.geometry(520,300,shade.settings(prefs));assert.deepEqual(g,{x:91,y:108,w:260,h:120,opacity:.75});
const tr=media.content(prefs,'panel',session),cv=render(Canvas,520,300,tr,img);
for(let y=0;y<300;y++)for(let x=0;x<520;x++){if(x<g.x||x>=g.x+g.w||y<g.y||y>=g.y+g.h)assert.equal(cv.d[(y*520+x)*4+3],0);}
assert.equal(cv.d[((g.y+60)*520+g.x+130)*4+3],191);
assert(render(Canvas,520,300,{...tr,shadeSettings:{...tr.shadeSettings,transparency:100}},img).d.every(x=>x===0));
for(const w of [10,50,100])for(const h of [10,50,100])for(const d of [-100,0,100])for(const x of [-100,0,100])for(const y of [-100,0,100]){const r=shade.geometry(520,300,{width:w,height:h,x,y,diagonal:d});assert(r.x>=0&&r.y>=0&&r.x+r.w<=520&&r.y+r.h<=300);}
assert.deepEqual(shade.geometry(520,300,shade.settings({})),{x:0,y:0,w:520,h:300,opacity:.48});assert.equal(media.content(prefs,'hud',session).shadeSettings,undefined);
let draws=0,creates=0;const ctrl=req('cluster-media-controller').create({Canvas,output:{scene:()=>scene,canShow:t=>t==='panel',create(){creates++;return 1;},draw(){draws++;return true;},drop(){}}});const art={id:session.item.id,image:img,version:1};ctrl.update(prefs,session,art);ctrl.update(prefs,session,art);assert.equal(draws,1);ctrl.update({...prefs,kombiShadeTransparency:'50%'},session,art);assert.equal(draws,2);assert.equal(creates,1);ctrl.close();
const nav=req('navigation').createNavigation(),data={prefs,capabilities:{clusterMedia:true,pcmDiagnostics:true}},ui=req('screen').createScreen({navigation:nav,search(){},shutdown(){},option(){}}),fake={fillRect(){},roundRect(){},text(){},line(){},quad(){}};
const draw=()=>ui.draw(fake,data),go=id=>{assert(draw().some(x=>x.id===id),id);assert(ui.activate(id));};
nav.open('settings');go('settings-clusterMedia');go('kombi-shade-open');assert.equal(draw().filter(t=>t.id.startsWith('option-kombiShade')).length,6);assert(draw().some(t=>t.id==='kombi-shade-sample'));go('back');assert(draw().some(t=>t.id==='option-kombiCover'));ui.close();
console.log('Independent DKOMBI shade: transparency, dimensions, horizontal/vertical/diagonal movement, clipping, old defaults, live redraw and menu verified.');
