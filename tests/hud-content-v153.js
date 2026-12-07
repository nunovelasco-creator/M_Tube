'use strict';
const assert=require('assert'),path=require('path'),base=path.resolve('dist/m_tube/source/javascript'),req=n=>require(path.join(base,n));
const m=req('settings-model'),model=req('cluster-media'),card=req('cluster-media-card'),texts=[];
class Canvas{constructor(w,h){this.d=new Uint8Array(w*h*4);}text(t){texts.push(t);}textWidth(s,n){return s.length*n*.6;}fillRect(){}}
const snap={state:'playing',item:{id:'DemoVideo01',title:'Title',author:'Artist'},position:1,duration:20};
let prefs=m.values({clusterMediaDestination:'hud',hudTitle:'off',hudArtist:'on',hudProgress:'off'});
card.render(Canvas,216,72,model.content(prefs,'hud',snap));assert(texts.includes('Artist'));assert(!texts.includes('Title'));assert(!texts.some(t=>t.includes(':')));
prefs=m.values({clusterMediaDestination:'hud',hudTitle:'on',hudArtist:'off',hudProgress:'off'});texts.length=0;card.render(Canvas,216,72,model.content(prefs,'hud',snap));assert(texts.includes('Title'));assert(!texts.includes('Artist'));
for(const width of ['20%','60%','120%'])for(const x of ['-250','-125','0','125','250'])for(const y of ['-250','0','250'])assert(model.hudRectAllowed(model.box('hud',{w:800,h:480},m.values({hudMediaWidth:width,hudMediaX:x,hudMediaY:y}))));
console.log('Independent HUD metadata and protected geometry passed.');
