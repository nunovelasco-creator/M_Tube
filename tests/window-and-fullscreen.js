'use strict';
const assert=require('assert'),path=require('path'),fs=require('fs'),os=require('os');
const from=s=>require(path.resolve('dist/m_tube/source/javascript/',s));
const {Display}=from('kit/display'),spec=from('kit/app-spec.json'),{createApplication}=from('application');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'m-tube-fullscreen-')),draws=[];
const clip={id:'DemoVideo01',title:'Playback fixture'};
let opened=0,stopped=0,position=10;
const display=Object.create(Display.prototype);
Object.assign(display,{screen:spec.screens[0],
 gpu:{ready:true,native:true,touch:true,screen:{w:1920,h:720},place:()=>{}},
 settings:{get:()=> 'full'},log:{info(){},error(_label,e){throw e;}},
 recorders:new Map(),_grab(){},_hmiBar(){},buttons:()=>[],_layoutChanged(){},
 _shown:()=>true,own:()=>true,_tabList:()=>({tabs:[],settings:-1,sel:-1}),
 _compose:()=>last,_send(){},_reach(){},_claimTabs(){},_press(){},_repaint(){},theme:()=>({bg:'#101216'}),chromeRec:{tabRects:[]}});
display._place();
let last;
const app=createApplication({dir:dir,search:()=>Promise.resolve([clip]),openAudio:()=>{throw Error('audio fallback not expected');},
 nativePresentation:{verified:true,allowed:()=>true,open:()=>{
  opened++;let ended;
  return {done:new Promise(done=>{ended=done;}),stop:reason=>{stopped++;ended({reason:reason});},position:()=>position,
   draw:(_cv,rect)=>{draws.push({rect:rect,pos:position});return true;}};
 }}});
function paint(){
 last=display.canvas(1600,520);
 const targets=app.draw(last);last.pageController=(step,current)=>app.controller(step,current);
 targets.forEach(t=>last.target(t.x,t.y,t.w,t.h,()=>app.activate(t.id),t.id,10));
 display.present('MAIN_GFX',last,()=>Promise.resolve());
 return targets;
}
function knob(v){display._dispatchAppController({frontRotaryEncoderOperation:30,frontRotaryEncoderPushButton:v,frontRotaryEncoderDeflection:0});}
function tilt(d){display._dispatchAppController({frontRotaryEncoderOperation:30,frontRotaryEncoderPushButton:0,frontRotaryEncoderDeflection:d});}
function touch(x,y){display._touch(1,x,y);display._touch(3,x,y);}
(async()=>{
 assert.deepStrictEqual([display.place.x,display.place.y,display.place.w,display.place.h,display.place.immersive],[0,0,1920,720,true]);
 await app.searchQuery('Fixture');
 paint();display.focusKey='tgt:item-'+clip.id;
 assert(await app.choose(clip));
 assert(paint().some(t=>t.id==='video-window'));
 assert.strictEqual(display.focusKey,'tgt:video-window');
 const normal=draws[draws.length-1].rect;assert(normal.w<1600&&normal.h<600);
 assert(!app.fullScreen());
 let claims=[];display.gpu.claim=v=>{claims=v;};display.headH=()=>80;display.headEnd=0;Display.prototype._claimTabs.call(display,null,null);assert(claims.some(q=>q.x<=500&&q.x+q.w>500&&q.y<=20&&q.y+q.h>20),'immersive search header touch claim');
 knob(0);knob(1);knob(1);position=18;
 let buttons=paint();assert(app.fullScreen());assert.deepStrictEqual(buttons.map(b=>b.id),['video-zoom','video-window']);
 assert.deepStrictEqual(draws[draws.length-1],{rect:{x:0,y:0,w:1920,h:720},pos:18});
 assert.strictEqual(last.chrome,null);
 tilt(1);paint();assert(app.fullScreen());assert.equal(app.data().prefs.fullscreenZoom,'on');assert.equal(draws[draws.length-1].rect.zoom,true);
 tilt(2);paint();assert.equal(app.data().prefs.fullscreenZoom,'on','holding upward must not toggle');tilt(0);tilt(7);paint();assert(app.fullScreen());assert.equal(app.data().prefs.fullscreenZoom,'off');assert(!draws[draws.length-1].rect.zoom);tilt(0);
 app.move('N');paint();assert.equal(app.data().prefs.fullscreenZoom,'on','fallback controller path');app.move('S');paint();assert.equal(app.data().prefs.fullscreenZoom,'off');
 const z=buttons.find(b=>b.id==='video-zoom');
 // The device only delivers touch inside a renderer claim. Direct _touch calls
 // alone previously hid the fact that the entire zoom button was unclaimed.
 Display.prototype._claimTabs.call(display,null,null);
 const ownsPoint=(x,y)=>claims.some(q=>x>=q.x&&x<q.x+q.w&&y>=q.y&&y<q.y+q.h);
 assert(ownsPoint(z.x+1,z.y+1)&&ownsPoint(z.x+z.w-1,z.y+z.h-1),'whole zoom button inside existing app touch claim');
 assert(!ownsPoint((20-display.place.ox)/display.place.scale,z.y+z.h/2),'native left column still unclaimed');
 const zx=z.x+z.w/2,zy=z.y+z.h/2;assert(ownsPoint(zx,zy));touch(zx,zy);buttons=paint();assert(app.fullScreen());assert.equal(app.data().prefs.fullscreenZoom,'on');assert.equal(draws[draws.length-1].rect.zoom,true);assert.equal(JSON.parse(fs.readFileSync(path.join(dir,'preferences-v3.json'),'utf8')).fullscreenZoom,'on');
 assert(app.activate('video-zoom'));paint();assert.equal(app.data().prefs.fullscreenZoom,'off');assert(!draws[draws.length-1].rect.zoom);assert(app.activate('video-window'));paint();assert(app.activate('video-window'));paint();display.focusKey='tgt:video-window';
 knob(0);knob(1);buttons=paint();assert(!app.fullScreen());assert.deepStrictEqual(draws[draws.length-1].rect,normal);
 assert(buttons.some(b=>b.id==='item-'+clip.id),'search route stayed open');tilt(1);paint();tilt(0);tilt(7);paint();tilt(0);assert(!app.fullScreen());assert.equal(app.data().prefs.fullscreenZoom,'off','ordinary navigation does not change zoom');
 touch(normal.x+20,normal.y+20);paint();assert(app.fullScreen());
 touch(1599,599);paint();assert(!app.fullScreen(),'touch at far edge exits full-screen');
 assert.strictEqual(opened,1);assert.strictEqual(stopped,0);
 assert.strictEqual(app.data().media.item.id,clip.id);
 await app.shutdown();assert.strictEqual(stopped,1);
 console.log('ID7 edge-to-edge surface; two consecutive iDrive presses and touch toggles; same route and playback session.');
})().catch(e=>{console.error(e);process.exitCode=1;});
