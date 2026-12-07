'use strict';
const assert=require('assert').strict,m=require('../apps/m_tube/settings-model'),c=require('../apps/m_tube/cluster-media');
const session={state:'playing',item:{id:'testid',title:'Uma faixa',seconds:120},position:30};
assert.equal(c.content(m.values(), 'panel',session),null);
let prefs=m.values({clusterMediaDestination:'both',kombiShade:'on',hudProgress:'off',hudCover:'on',hudMediaX:'120',hudMediaY:'-120',hudMediaSize:'120%'});
assert.deepEqual([c.content(prefs,'panel',session).ratio,c.content(prefs,'panel',session).shadow],[.25,true]);
assert.deepEqual([c.content(prefs,'hud',session).progress,c.content(prefs,'hud',session).cover],[false,true]);
assert.equal(c.content(prefs,'hud',{...session,position:null}),null);
assert.equal(c.content(prefs,'panel',{...session,duration:60}).ratio,.5);
assert.equal(c.content(prefs,'hud',{...session,duration:60}).duration,60);
for(const x of [-250,-120,0,120,250])for(const y of [-250,-120,0,120,250])for(const size of ['20%','40%','60%','120%']){
 const r=c.box('hud',{w:800,h:480},{...prefs,hudMediaX:String(x),hudMediaY:String(y),hudMediaSize:size});
 assert(c.hudRectAllowed(r),'HUD upper area or right-side corridor');
 assert(r.y+r.h<=310||r.x>=362,'never intersect the reference speed area');
}
assert.equal(c.content(prefs,'panel',{...session,item:{...session.item,localProbe:true}}),null);
assert.equal(c.content(prefs,'panel',{...session,state:'idle'}),null);
assert.equal(c.content(m.values({clusterMediaDestination:'hud'}),'panel',session),null);
for(const scene of [{w:800,h:480},{w:480,h:240},{w:353,h:203}]){
 const r=c.box('hud',scene,prefs);
 assert(r.x>=0&&r.y>=0&&r.x+r.w<=scene.w&&r.y+r.h<=scene.h);
}
for(const scene of [{w:800,h:480},{w:480,h:240},{w:353,h:203}]){
 const left=c.box('hud',scene,{...prefs,hudMediaX:'-35',hudMediaY:'-25'});
 const right=c.box('hud',scene,{...prefs,hudMediaX:'35',hudMediaY:'25'});
 const small=c.box('hud',scene,{...prefs,hudMediaSize:'60%'});
 assert(left.x<right.x&&left.y<right.y,'placement controls move the card even on a compact HUD');
 assert(small.w<right.w&&small.h<right.h,'scale control changes both dimensions');
}
assert(m.valid('hudMediaX','250')&&m.valid('hudMediaY','-250')&&m.valid('hudMediaSize','20%'));
const far=m.values({hudMediaSize:'20%',hudMediaX:'250',hudMediaY:'250'});
const old=c.box('hud',{w:800,h:480},{...far,hudMediaX:'120',hudMediaY:'120'}),next=c.box('hud',{w:800,h:480},far);
assert(next.x>old.x&&next.y>old.y,'extended range produces actual diagonal movement at smaller sizes');
assert.equal(next.y+next.h,378);assert.equal(next.x+next.w,605);
const side=c.box('hud',{w:800,h:480},m.values({hudMediaSize:'60%',hudMediaX:'250',hudMediaY:'250'}));
assert(side.x>=362&&side.y+side.h===378&&side.y>238,'60% card moves below old boundary on the right');
const leftLow=c.box('hud',{w:800,h:480},m.values({hudMediaSize:'60%',hudMediaX:'-250',hudMediaY:'250'}));
assert(leftLow.y+leftLow.h===310,'left side keeps original speed clearance');
assert(c.hudOffset(far,'hudMediaY')<250);
assert(m.available('hudMediaSize',{clusterMedia:true}));
assert(!m.available('hudMediaSize',{}));
console.log('Cluster/HUD: independent destination and display options; playback-only, bounded placement.');
const Canvas=require('../kit/runtime/canvas').Canvas, draw=require('../apps/m_tube/cluster-media-card').render;
const rgba={w:4,h:4,data:new Uint8Array(64).fill(255)};
const data=c.content(prefs,'panel',session);
const card=draw(Canvas,260,150,data,rgba);
assert(card.d.some(x=>x>0));
assert.equal(card.d[3],0,'transparent corner');
assert(draw(Canvas,260,150,null,null).d.every(x=>x===0));
assert(draw(Canvas,260,150,{...data,cover:false,shadow:false,progress:false},rgba).d.every(x=>x===0));
const wide={w:9,h:3,data:new Uint8Array(9*3*4)};
for(let y=0;y<3;y++)for(let x=0;x<9;x++){
 const i=(y*9+x)*4;
 wide.data.set(x>=3&&x<=5?[0,210,0,255]:[240,0,0,255],i);
}
const coverOnly=draw(Canvas,100,60,{...data,cover:true,shadow:false,progress:false},wide);
assert(coverOnly.d.some((v,i)=>i%4===1&&v===210));
assert(!coverOnly.d.some((v,i)=>i%4===0&&v===240),'square cover must use the centre and not squash the full panorama');
console.log('Metadata card draws on a transparent surface and hides all disabled elements.');

const preview=require('../apps/m_tube/cluster-media-preview');
const shown=preview.state(prefs,true);
assert.deepEqual(shown.map(x=>[x.name,!!x.card]),[['DKOMBI',true],['HUD',true]]);
assert.deepEqual(shown[1].rect,c.box('hud',{w:800,h:480},prefs));
assert.deepEqual([shown[1].card.cover,shown[1].card.progress],[true,false]);
assert(preview.state(m.values({clusterMediaDestination:'off'}),true).every(x=>!x.card));

const base=m.values({hudMediaSize:'60%',hudMediaX:'250',hudMediaY:'250'}),scene={w:800,h:480};
const original=c.box('hud',scene,base),wideCard=c.box('hud',scene,{...base,hudMediaWidth:'120%'}),tall=c.box('hud',scene,{...base,hudMediaHeight:'120%'});
assert.equal(original.h,wideCard.h);assert.equal(original.w,tall.w);assert(wideCard.w>original.w&&tall.h>original.h);
for(const w of ['20%','60%','120%'])for(const h of ['20%','60%','120%'])for(const x of ['-250','0','250'])for(const y of ['-250','0','250'])assert(c.hudRectAllowed(c.box('hud',scene,{...base,hudMediaWidth:w,hudMediaHeight:h,hudMediaX:x,hudMediaY:y})));
const fonts=[];class FakeCanvas{constructor(w,h){this.d=new Uint8Array(w*h*4);}text(s,x,y,n){fonts.push(n);}textWidth(s,n){return s.length*n*.6;}fillRect(){}}
for(const textSize of ['normal','large','extra'])draw(FakeCanvas,216,72,{...data,hud:true,textSize,cover:false,shadow:false,progress:true},null);
assert(fonts[2]>fonts[0]&&fonts[4]>fonts[2]);
console.log('Independent HUD dimensions, legacy migration, bounded geometry and readable type scaling passed.');
