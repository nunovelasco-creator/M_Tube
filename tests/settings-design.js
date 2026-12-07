'use strict';
const assert=require('assert'),path=require('path');
const app=path.resolve('dist/m_tube/source/javascript/');
const screen=require(path.join(app,'screen')),navigation=require(path.join(app,'navigation')),model=require(path.join(app,'settings-model'));
const prefs=model.values({theme:'dark'}),data={prefs:prefs,capabilities:{audioProbe:true,region:true,engine:true,provider:true}},n=navigation.createNavigation(),calls=[];
let text,focus;
function frame(cv,ui){
 text=[];focus=[];
 const targets=ui.draw(Object.assign({fillRect:()=>{},roundRect:(x,y,w,h,r,c)=>{if(c==='#68d2ff')focus.push([x,y,w,h]);},text:t=>text.push(t)},cv),data);
 assert(targets.every(x=>x.x>=0&&x.y>=0&&x.x+x.w<=screen.width&&x.y+x.h<=screen.height));
 return targets.map(x=>x.id);
}
const ui=screen.createScreen({navigation:n,search:()=>{},shutdown:()=>{},option:k=>calls.push(k)});
n.open('settings');
let targets=frame({},ui);
assert(!targets.includes('settings-integrations'));
assert(!targets.includes('settings-quality'));
assert(text.includes('Ecrã e tema'));
assert(text.includes('Subscrições'));
assert(text.every(s=>!/pending|por integrar/i.test(s)));
assert(focus.length===1);
ui.move(1);frame({},ui);assert.strictEqual(ui.focus(),'search-history');ui.move(1);frame({},ui);assert.strictEqual(ui.focus(),'back');
ui.activate('settings-display'); targets=frame({},ui);
assert(targets.includes('option-font'));
assert(!targets.includes('option-beside'));
assert(text.includes('Escuro'));
assert(!text.some(t=>t.includes('Tema   ·')));
assert(ui.activate('option-font'));assert.deepStrictEqual(calls,['font']);
ui.activate('back');frame({},ui);ui.activate('settings-about');targets=frame({},ui);
assert(text.includes('Versão instalada'));
assert(!targets.includes('option-version'));
assert(targets.includes('option-audioProbe'));ui.activate('option-audioProbe');
assert.deepStrictEqual(calls,['font','audioProbe']);
assert(targets.includes('option-userManual'));ui.activate('option-userManual');targets=frame({},ui);assert(text.includes('Primeiros passos'));assert(targets.includes('manual-next'));ui.activate('manual-next');frame({},ui);assert(text.includes('Ecrã inteiro e zoom'));ui.activate('manual-close');frame({},ui);
data.capabilities.audioProbe=false;
assert(!frame({},ui).includes('option-audioProbe'));
console.log('Packaged PT-PT settings, visible focus, native bounds, functional rows and read-only version passed.');
const allCaps={audioProbe:true,region:true,engine:true,provider:true,googleAccount:true,videoQuality:true,clusterMedia:true,mguDiagnostics:true,audioRoutes:true};
const fullNav=navigation.createNavigation(),fullUI=screen.createScreen({navigation:fullNav,search:()=>{},shutdown:()=>{},option:k=>calls.push(k)});
fullNav.open('settings');data.capabilities=allCaps;
let ids=frame({},fullUI);assert(ids.includes('settings-about'),'About must remain on first page with all capabilities');assert(ids.includes('categories-next'),'overflow categories must be reachable');
const allIds=new Set(ids);assert(fullUI.activate('categories-next'));ids=frame({},fullUI);ids.forEach(x=>allIds.add(x));assert(ids.includes('categories-prev'));
assert(allIds.has('settings-data'));assert(fullUI.activate('categories-prev'));frame({},fullUI);assert(fullUI.activate('settings-about'));ids=frame({},fullUI);assert(ids.includes('option-audioProbe'));assert(ids.includes('option-mguDiagnostics'));assert(fullUI.activate('back'));frame({},fullUI);assert(fullUI.activate('settings-player'));ids=frame({},fullUI);
assert(ids.includes('option-pcmProgressive'));assert(ids.includes('option-oapProgressive'));assert(ids.includes('option-muxedTrial'));assert.equal(model.values().muxedTrial,'off');assert(fullUI.activate('option-muxedTrial'));assert.equal(calls[calls.length-1],'muxedTrial');
assert(text.includes('PCM CarLife (teste experimental)'));assert(text.includes('Áudio OAP progressivo (experimental)'));
assert(fullUI.activate('option-pcmProgressive'));assert.equal(calls[calls.length-1],'pcmProgressive');
assert(fullUI.activate('option-oapProgressive'));assert.equal(calls[calls.length-1],'oapProgressive');
assert.equal(model.values().pcmProgressive,'off');assert.equal(model.values({pcmProgressive:'on'}).pcmProgressive,'on');
fullUI.close();
console.log('Full capability settings pagination and About sound test passed.');

// Every rendered control has all three stripes; changing theme updates its face,
// and carbon buttons each reuse the same material asset for the selected style.
const record={imageById:new Map(),setImage(id,w,h,d){this.imageById.set(id,{w:w,h:h,d:d});}};
const appearanceNav=navigation.createNavigation(),appearance=screen.createScreen({navigation:appearanceNav,record:record,search:()=>{},shutdown:()=>{}});
appearanceNav.open('settings');
function inspect(theme,style){
 const marks=[],cards=[],images=[];
 const cv={fillRect:()=>{},roundRect:()=>{},text:()=>{},line:()=>{},card:(x,y,w,h,r,stops)=>cards.push(stops),
  quad:(points,c)=>marks.push({x:points[0][0],y:points[3][1],c:c}),image:(id,x,y,w,h)=>images.push({id:id,x:x,y:y,w:w,h:h})};
 const targets=appearance.draw(cv,{prefs:{theme:theme,backgroundStyle:style},capabilities:{audioProbe:true,region:true}});
 targets.forEach(b=>{
  assert.deepStrictEqual(marks.filter(m=>m.y===b.y+6&&[b.x+9,b.x+18,b.x+27].includes(m.x)).map(m=>m.c),['#56bceb','#2654a9','#e52b43']);
 });
 assert.strictEqual(cards.length,targets.length);
 return {targets:targets,cards:cards,images:images};
}
const dark=inspect('dark'),light=inspect('light');
assert.notDeepStrictEqual(dark.cards,light.cards);
[inspect('carbon','hexa'),inspect('carbon','m-carbon')].forEach(view=>{
 assert.strictEqual(view.images.length,view.targets.filter(t=>!t.id.startsWith('rail-')).length+1,'sidebar buttons have no wallpaper image of their own');
 assert.strictEqual(new Set(view.images.slice(1).map(img=>img.id)).size,1);
});
assert.notStrictEqual(inspect('carbon','hexa').images[1].id,inspect('carbon','m-carbon').images[1].id);
appearance.close();
console.log('Three M stripes per control; bevels and button faces follow the selected theme and material.');
