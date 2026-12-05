'use strict';
const assert=require('assert').strict;
const Canvas=require('../kit/runtime/canvas').Canvas;
const card=require('../apps/m_tube/cluster-media-card');
const values=require('../apps/m_tube/settings-model').values;
const create=require('../apps/m_tube/cluster-media-controller').create;
const permitted={panel:true,hud:true},layers=new Map(),output={};
let number=0;
const controller=create({Canvas,output:{
 scene:t=>t==='panel'?{w:1920,h:720}:{w:800,h:480},
 canShow:t=>permitted[t],
 create(t,r){layers.set(++number,{t,r});return number;},
 draw(id,bytes){const {t,r}=layers.get(id);output[t]={r,bytes:Buffer.from(bytes)};return true;},
 drop(id){const l=layers.get(id);if(l)delete output[l.t];layers.delete(id);}
}});
function render(t,c,art){
 const out=output[t];
 assert(out,t+' should have a rendered layer');
 assert(out.bytes.equals(Buffer.from(card.render(Canvas,out.r.w,out.r.h,c,art).d)),t+' should render the same playback information');
}
const prefs=values({clusterMediaDestination:'both',hudCover:'on',hudShade:'on',hudProgress:'on',kombiCover:'on',kombiShade:'on',kombiProgress:'on'});
const img={w:1,h:1,data:new Uint8Array([241,70,91,255])};
const img2={w:1,h:1,data:new Uint8Array([30,128,245,255])};
const song={id:'first',title:'Primeira faixa',author:'Artista',seconds:120};
const next={id:'next',title:'Segunda faixa',author:'Outro artista',seconds:240};
function play(item,position){return {state:'playing',item,position};}
function details(i,p){return {id:i.id,title:i.title,artist:i.author,position:p,duration:i.seconds,ratio:p/i.seconds,cover:true,shadow:true,progress:true};}
controller.update(prefs,play(song,24),{id:'first',image:img,version:1});
for(const t of ['panel','hud'])render(t,details(song,24),img);
permitted.hud=false;
controller.update(prefs,play(next,36),{id:'first',image:img,version:1});
assert(!output.hud);
render('panel',details(next,36),null);
permitted.hud=true;
controller.update(prefs,play(next,42),{id:'next',image:img2,version:2});
for(const t of ['panel','hud'])render(t,details(next,42),img2);
const hudTitleOnly=values({...prefs,hudCover:'off',hudShade:'off'});
controller.update(hudTitleOnly,play(next,42),{id:'next',image:img2,version:2});
render('panel',details(next,42),img2);
render('hud',{...details(next,42),cover:false,shadow:false},img2);
// The same actual engine duration and position must reach both displays,
// including after the picture is retired and metadata duration is wrong.
const background={state:'playing',kind:'audio',visible:false,item:next,position:75,duration:150,playbackId:4};
controller.update(prefs,background,{id:'next',image:img2,version:2});
for(const t of ['panel','hud'])render(t,{...details(next,75),duration:150,ratio:.5},img2);
controller.update(prefs,{...background,position:90},{id:'next',image:img2,version:2});
for(const t of ['panel','hud'])render(t,{...details(next,90),duration:150,ratio:.6},img2);
controller.update(prefs,{...background,position:155},{id:'next',image:img2,version:2});
for(const t of ['panel','hud'])render(t,{...details(next,150),duration:150,ratio:1},img2);
controller.close();
assert.deepEqual(output,{});
console.log('HUD and DKOMBI: same track, artwork and position; recovery after denial and independent settings verified.');
