'use strict';
const assert=require('assert').strict,path=require('path');
const appPath=path.resolve('dist/m_tube/source/javascript');
const req=name=>require(path.join(appPath,name));
const nav=req('navigation').createNavigation(),settings=req('settings-model'),screen=req('screen');
const prefs=settings.values(),data={prefs:prefs,capabilities:{}},called=[],taps=[];
const ui=screen.createScreen({navigation:nav,search(){},shutdown(){},setPreference:(k,v)=>{prefs[k]=v;},option:k=>{called.push(k);const r=settings.find(k);prefs[k]=r[3][(r[3].indexOf(prefs[k])+1)%r[3].length];}});
let labels,cv,targets;
function draw(own=true){
 labels=[];cv={own:own,fillRect(){},roundRect(){},line(){},quad(){},text(t){labels.push(t);}};
 targets=ui.draw(cv,data);
 assert(targets.every(q=>q.x>=0&&q.y>=0&&q.x+q.w<=screen.width&&q.y+q.h<=screen.height));
}
function rows(){return targets.filter(x=>x.id.indexOf('option-')===0).map(x=>x.id);}
function tap(id){const q=targets.find(x=>x.id===id);assert(q,id);assert(ui.tap(q.x+q.w/2,q.y+q.h/2));}
nav.open('settings');draw();assert(!targets.some(x=>x.id==='settings-clusterMedia'));
data.capabilities.clusterMedia=true;draw();tap('settings-clusterMedia');draw();
assert.equal(cv.preferredPageTarget,'option-clusterMediaDestination');
assert.deepEqual(rows(),['option-clusterMediaDestination','option-kombiCover','option-kombiShade','option-kombiProgress','option-kombiPreview']);
assert(ui.confirm());assert.deepEqual(called,['clusterMediaDestination']);
draw();tap('settings-next');draw();assert.equal(cv.preferredPageTarget,'option-kombiShadeTransparency');assert.equal(rows().length,6);tap('settings-next');draw();assert.equal(cv.preferredPageTarget,'settings-prev');assert(labels.includes('DKOMBI'));assert(!labels.includes('HUD'));tap('back');draw();assert.equal(cv.preferredPageTarget,'settings-clusterMedia');tap('settings-hudSettings');draw();assert.equal(cv.preferredPageTarget,'option-hudCover');
assert.deepEqual(rows(),['option-hudCover','option-hudShade','option-hudTitle','option-hudArtist','option-hudProgress']);
tap('option-hudArtist');draw();assert.equal(prefs.hudArtist,'off');
tap('settings-next');draw();assert.equal(cv.preferredPageTarget,'option-hudMediaWidth');
assert.deepEqual(rows(),['option-hudMediaWidth','option-hudMediaHeight','option-hudMediaX','option-hudMediaY','option-hudMediaDiagonal','option-hudAlignment']);
assert(labels.includes('140 px'));assert.equal(targets.find(x=>x.id==='step-minus-hudMediaWidth').label,'-');assert.equal(targets.find(x=>x.id==='step-plus-hudMediaWidth').label,'+');tap('step-minus-hudMediaWidth');draw();assert(labels.includes('50%'));tap('step-plus-hudMediaWidth');draw();assert(labels.includes('60%'));
prefs.hudMediaX='40';prefs.hudMediaY='-40';draw();assert(labels.includes(require(path.join(appPath,'hud-position-editor')).rect(prefs).x+' px'));assert(labels.includes(require(path.join(appPath,'hud-position-editor')).rect(prefs).y+' px'));
tap('settings-next');draw();assert.equal(cv.preferredPageTarget,'option-hudMediaVisibility');assert(labels.includes('Sempre visível'));tap('step-plus-hudMediaVisibility');draw();assert(labels.includes('5 s'));tap('settings-next');draw();assert.equal(cv.preferredPageTarget,'settings-prev');
assert(labels.includes('Pré-visualização na app'));assert(!labels.includes('DKOMBI')&&labels.includes('HUD'));
assert.deepEqual(rows(),[]);
tap('settings-prev');draw();assert.equal(cv.preferredPageTarget,'option-hudMediaVisibility');tap('settings-prev');draw();assert.equal(cv.preferredPageTarget,'option-hudMediaWidth');
tap('settings-prev');draw();assert.equal(cv.preferredPageTarget,'option-hudCover');
tap('back');draw();assert.equal(cv.preferredPageTarget,'settings-hudSettings');
tap('settings-clusterMedia');draw();assert.equal(cv.preferredPageTarget,'option-clusterMediaDestination');
data.capabilities.clusterMedia=false;draw();
assert.deepEqual(rows(),[]);assert(!targets.some(x=>x.id==='settings-clusterMedia'||x.id==='settings-hudSettings'));
console.log('Opt-in DKOMBI/HUD menu: bounded hit targets, grouped pages, displayed geometry and rotary focus through the native preference hint.');
