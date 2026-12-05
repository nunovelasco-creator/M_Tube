'use strict';
// Capture the actual application renderer with offline, clearly synthetic fixtures.
const fs=require('fs'),path=require('path'),assert=require('assert');
const {Canvas}=require('../kit/runtime/canvas'),base=path.resolve('apps/m_tube');
const model=require(path.join(base,'settings-model')),nav=require(path.join(base,'navigation')).createNavigation();
const card=require(path.join(base,'cluster-media-card')),mediaModel=require(path.join(base,'cluster-media'));
const out=path.resolve(process.argv[2]||'gallery-output');fs.mkdirSync(out,{recursive:true});
const items=['Alpine landscape','Night city lights','Coastal scenery','Concert lights'].map((title,i)=>({id:'DemoVideo0'+i,title,author:'Offline sample',seconds:240+i*60}));
const images=new Map(),record={imageById:images,setImage(id,w,h,d){images.set(id,{w,h,d});}};
function sample(i){const c=new Canvas(320,180);c.gradientRect(0,0,320,180,[[0,['#213956','#111a3d','#294853','#482254'][i]],[1,'#06080c']]);for(let j=0;j<7;j++)c.fillRect(12+j*43,90-(j*19+i*11)%68,24,90+(j*19+i*11)%68,['#45647c','#31518f','#327d80','#865278'][i]);c.text('SAMPLE ARTWORK',18,165,14,'#ffffff',{literal:true});return c;}
const artwork=items.map((_,i)=>sample(i));
function picture(cv,id,x,y,w,h){const i=items.findIndex(v=>v.id===id);if(i<0)return false;const a=artwork[i];cv.drawImage(a.d,a.w,a.h,x,y,w,h);return true;}
const prefs=model.values({theme:'carbon',backgroundStyle:'m-carbon',language:'en',clusterMediaDestination:'both',hudCover:'on',hudShade:'on',hudProgress:'on',kombiCover:'on',kombiShade:'on',kombiProgress:'on'});
const data={prefs,capabilities:{audioRoutes:true,clusterMedia:true,videoQuality:true,region:true},favorites:items.slice(0,2),history:items.slice(2),items,media:{state:'idle'},logs:[]};
const screen=require(path.join(base,'screen')).createScreen({navigation:nav,language:()=> 'en',record,search(){},shutdown(){},option(){},inspectAudio(){},clearLogs(){},resetSidebar(){},drawThumbnail:picture,drawVideo(cv,r){return picture(cv,items[0].id,r.x,r.y,r.w,r.h);}});
function frame(name){const cv=new Canvas(1600,520);cv.image=(id,x,y,w,h)=>{const a=images.get(id);if(a)cv.drawImage(a.d,a.w,a.h,x,y,w,h);};const t=screen.draw(cv,data);assert(t.length);fs.writeFileSync(path.join(out,name+'.png'),cv.png());return t;}
frame('01-home');
data.media={state:'playing',kind:'video',item:items[0],position:75,duration:240};frame('02-windowed');assert(screen.activate('video-window'));frame('03-fullscreen');assert(screen.activate('video-window'));data.media={state:'idle'};frame('04-home');
assert(screen.activate('rail-settings'));frame('05-settings');assert(screen.activate('settings-sidebar'));frame('06-sidebar');
assert(screen.activate('back'));frame('07-settings');assert(screen.activate('settings-logs'));data.logs=[{time:'2026-01-01T10:24:00Z',level:'INFO',stage:'APP',code:'START'},{time:'2026-01-01T10:24:01Z',level:'ERROR',stage:'VIDEO',code:'video-media-http-403'}];frame('08-logs');
for(const t of ['hud','panel']){const scene=t==='hud'?{w:800,h:480}:{w:1920,h:720},r=mediaModel.box(t,scene,prefs);const a=artwork[0],m=mediaModel.content(prefs,t,{state:'playing',item:items[0],position:75,duration:240});const cv=card.render(Canvas,r.w,r.h,m,{w:a.w,h:a.h,data:a.d});fs.writeFileSync(path.join(out,t+'-card.png'),cv.png());}
screen.close();console.log('Rendered real UI and static cluster card code with synthetic fixture data.');
