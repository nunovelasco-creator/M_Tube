'use strict';
const assert=require('assert'),path=require('path');
const a=require('../src/mgu-display-adapter');
const p={v2_enabled:'on',v2_dkombiEnabled:'on',v2_hudEnabled:'off',v2_showTitle:'off',v2_showArtist:'on',v2_showTime:'on',v2_showProgress:'off',v2_artistPx:'40'};
assert.equal(a.effective(p).clusterMediaDestination,'kombi');
assert.equal(a.effective(Object.assign({},p,{v2_enabled:'off'})).clusterMediaDestination,'off');
assert.equal(a.effective(Object.assign({},p,{v2_hudEnabled:'on'})).clusterMediaDestination,'both');
assert.equal(a.effective({}).clusterMediaDestination,'off');
const t=a.track(p,{title:'Track',artist:'Artist',duration:100,position:30});
assert.equal(t.showTitle,false);assert.equal(t.progress,false);assert.equal(t.showTime,true);
let drawn=[];const m=a.draw({textWidth:(s,n)=>s.length*n*.5,text:(s)=>drawn.push(s)},520,300,t,0,[],[],{draw:()=>{throw Error('disabled bar');}});
assert(!drawn.includes('Track'));assert(drawn.includes('Artist'));assert(m.bar===null);
if(process.argv[2]){
 const app=path.resolve(process.argv[2]);const model=require(path.join(app,'settings-model')),cluster=require(path.join(app,'cluster-media'));
 assert.equal(model.values({}).v2_enabled,'off');assert(model.valid('v2_titlePx','48'));
 const session={state:'playing',item:{id:'local',title:'Track',author:'Artist',seconds:100},position:30};
 assert.equal(cluster.content(model.values({}),'panel',session),null);
 assert.equal(cluster.content(model.values(p),'hud',session),null);
 const card=cluster.content(model.values(p),'panel',session);assert(card);assert.equal(card.showTitle,false);assert.equal(card.v2Metadata.artistPx,40);
}
console.log('PASS V2 display menu mapping, visibility, metadata and renderer bridge');
