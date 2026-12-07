'use strict';
const assert=require('assert/strict'),path=require('path'),base=path.resolve('dist/m_tube/source/javascript'),req=n=>require(path.join(base,n));
const carbon=req('carbon-texture'),model=req('settings-model'),screen=req('screen'),nav=req('navigation').createNavigation();
assert(carbon.hasPhoto());
const src=carbon.generate(1600,600,'m-dashboard'),tiles=carbon.tiles(src,1600,600);
assert.deepEqual(tiles.map(t=>[t.x,t.y,t.w,t.h]),[[0,0,800,600],[800,0,800,600]]);
for(const t of tiles)for(let y=0;y<t.h;y++)assert(t.data.subarray(y*t.w*4,(y+1)*t.w*4).equals(src.subarray(((t.y+y)*1600+t.x)*4,((t.y+y)*1600+t.x+t.w)*4)));
let imgs=[],dropped=[];
const record={imageById:new Map(),setImage(id,w,h,d){assert(w<=1024&&h<=1024);assert.equal(d.length,w*h*4);this.imageById.set(id,{w,h,d});}};
const tex=carbon.create(record,id=>dropped.push(id)),cv={image:(id,x,y,w,h)=>imgs.push({id,x,y,w,h}),fillRect(){},roundRect(){},text(){},line(){},quad(){}};
for(const [x,y,w,h] of [[0,0,1600,600],[0,38,1600,482],[0,0,1920,720],[10,20,800,600]]){
 imgs=[];assert(tex.wallpaper(cv,'m-dashboard',x,y,w,h));assert.equal(imgs.length,2);
 const [a,b]=imgs;assert(Math.abs(a.x+a.w-b.x)<1e-8);assert(Math.abs((a.w+b.w)/a.h-1600/600)<1e-8);
 assert(a.x>=x-1e-8&&a.y>=y-1e-8&&b.x+b.w<=x+w+1e-8&&a.y+a.h<=y+h+1e-8);
 assert.equal(a.y,b.y);assert.equal(a.h,b.h);
}
assert.equal(record.imageById.size,2);
imgs=[];assert(tex.preview(cv,'m-dashboard',0,0,400,100));assert.equal(imgs.length,1);assert(Math.abs(imgs[0].w/imgs[0].h-8/3)<1e-8);
assert(tex.wallpaper(cv,'m-stripes',0,0,1600,600));assert.equal(dropped.length,2);tex.close();assert.equal(record.imageById.size,0);
const prefs=model.values({theme:'carbon',backgroundStyle:'m-dashboard'}),ui=screen.createScreen({navigation:nav,record,search(){},shutdown(){}});
nav.open('settings');imgs=[];const cap={audioProbe:true,region:true,videoQuality:true,clusterMedia:true,googleAccount:true,mguDiagnostics:true,audioRoutes:true};
const targets=ui.draw({...cv,own:true,extra:80,place:{immersive:true}},{prefs,capabilities:cap});
const cats=targets.filter(t=>t.id.startsWith('settings-'));
assert.equal(cats.length,12);assert(!targets.some(t=>t.id.startsWith('categories-')||t.id.startsWith('option-')));
assert(cats.every(t=>t.x>=0&&t.y>=0&&t.x+t.w<=1600&&t.y+t.h<=600));
assert.equal(imgs.length,2,'photograph used as background only, not button texture');
assert(ui.activate('settings-home'));let opts=ui.draw(cv,{prefs,capabilities:cap});assert(opts.some(t=>t.id==='option-homeResume'));assert(ui.activate('settings-next'));opts=ui.draw(cv,{prefs,capabilities:cap});assert(opts.some(t=>t.id==='option-hideThumbs'));assert(ui.activate('back'));assert(ui.draw(cv,{prefs,capabilities:cap}).some(t=>t.id==='settings-about'));
ui.close();assert.equal(record.imageById.size,0);
console.log('Real BMW image: exact pixels across renderer-safe tiles, aspect ratio on three layouts, preview, cleanup, single settings root and feed submenu passed.');
