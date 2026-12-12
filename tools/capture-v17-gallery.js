'use strict';
// Capture the exact V1.7 published renderer. Offline sample media only.
// No device, provider calls, account tokens or AI-generated screenshots.
const fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.resolve(process.argv[2]),out=path.resolve(process.argv[3]);
const {Canvas}=require(path.join(root,'kit/runtime/canvas'));
fs.mkdirSync(out,{recursive:true});
const records=[];
const colors=['#2a6083','#3d436b','#315f59','#805547','#50456e','#47647a','#6a4f64','#3e5863'];
for(const lang of ['en','pt-PT']){
 const pt=lang==='pt-PT',base=path.join(root,'dist','m_tube','source','javascript');
 const req=n=>require(path.join(base,n)),model=req('settings-model'),nav=req('navigation').createNavigation();
 const titles=pt?['Paisagem alpina','Luzes da cidade','Costa atlântica','Concerto ao vivo','Estrada de montanha','Pôr do sol','Horizonte azul','Noite de verão']:['Alpine landscape','City lights','Atlantic coast','Concert lights','Mountain road','Sunset','Blue horizon','Summer night'];
 const items=titles.map((title,i)=>({id:'DemoVideo0'+i,title,author:pt?'Amostra offline':'Offline sample',seconds:240+i*60}));
 const images=new Map(),record={imageById:images,setImage(id,w,h,d){images.set(id,{w,h,d});}};
 const artwork=items.map((_,i)=>{const c=new Canvas(640,360);c.gradientRect(0,0,640,360,[[0,colors[i]],[1,'#101722']]);for(let j=0;j<7;j++)c.fillRect(22+j*88,180-(j*29+i*19)%120,44,180+(j*29+i*19)%120,colors[(i+2)%colors.length]);c.text('OFFLINE SAMPLE',30,330,24,'#ffffff',{literal:true});return c;});
 const picture=(cv,id,x,y,w,h)=>{const i=items.findIndex(v=>v.id===id);if(i<0)return false;const a=artwork[i];cv.drawImage(a.d,a.w,a.h,x,y,w,h);return true;};
 const prefs=model.values({theme:'carbon',backgroundStyle:'m-carbon',language:lang,clusterMediaDestination:'both',hudCover:'on',hudShade:'on',hudProgress:'on',kombiCover:'on',kombiShade:'on',kombiProgress:'on',streamEngine:'tubehaus-direct',sabrTransport:'on'});
 const data={prefs,capabilities:{audioProbe:true,region:true,videoQuality:true,clusterMedia:true,googleAccount:false,mguDiagnostics:true,audioRoutes:true},items,favorites:items.slice(0,1),playlists:[{id:'saved',items:items.slice(1,2)}],media:{state:'idle'},logs:[],sabrPlayerReady:true,hudAlignment:true};
 const ui=req('screen').createScreen({navigation:nav,language:()=>lang,record,dropImage:id=>images.delete(id),search(){},shutdown(){},option(){},setPreference(k,v){prefs[k]=v;},inspectAudio(){},clearLogs(){},resetSidebar(){},beginHudEditor(){},endHudEditor(){},hudPosition(){},shadePosition(){},video(){},audio(){},toggleFavorite(){},togglePlaylist(){},drawThumbnail:picture,drawVideo(cv,r){return picture(cv,items[0].id,r.x,r.y,r.w,r.h);}});
 let targets=[];
 function frame(name,required=[],forbidden=[]){
  const cv=new Canvas(1600,600);cv.own=true;cv.extra=80;cv.place={immersive:true};
  cv.image=(id,x,y,w,h)=>{const a=images.get(id);if(a)cv.drawImage(a.d,a.w,a.h,x,y,w,h);};
  targets=ui.draw(cv,data);assert(targets.length,name);
  for(const id of required)assert(targets.some(t=>t.id===id),name+': missing '+id);
  for(const id of forbidden)assert(!targets.some(t=>t.id===id),name+': unexpected '+id);
  if(name){const file=name+'-'+lang+'.png';fs.writeFileSync(path.join(out,file),cv.png());records.push(file);}
  return targets;
 }
 function press(id){assert(ui.activate(id),'cannot activate '+id);frame('');}
 nav.open('home');frame('01-home');
 nav.open('search',{query:pt?'Música e paisagens':'Music and landscapes'});const search=frame('02-search-six',['item-DemoVideo00','item-DemoVideo05'],['favorite-DemoVideo00','audio-DemoVideo00']);assert.equal(search.filter(t=>t.id.startsWith('item-')).length,6);
 nav.open('library');frame('03-library',['favorite-DemoVideo00','save-DemoVideo00','audio-DemoVideo00']);
 data.media={state:'playing',kind:'video',item:items[0],position:75,duration:240,progress:{cache:{loaded:18,capacity:24}}};frame('04-windowed',['video-window']);
 press('video-window');frame('05-fullscreen',['video-window']);press('video-window');data.media={state:'idle'};frame('');
 press('rail-settings');frame('06-settings',['settings-player','settings-clusterMedia','settings-hudSettings'],['settings-tubehausAdvanced','settings-quality']);
 press('settings-player');frame('07-player',['option-streamEngine','settings-tubehausAdvanced','settings-quality','settings-music','settings-playbackTests']);
 press('option-streamEngine');frame('08-engines',['engine-auto','engine-bube','engine-tubehaus-direct','engine-tubehaus-server']);
 press('engine-tubehaus-server');frame('09-external-server',['engine-server-address','engine-server-test','engine-server-auth']);
 press('engine-tubehaus-direct');press('engine-close');
 press('settings-tubehausAdvanced');frame('10-sabr-quality',['option-sabrPlayerInfo','option-tubehausMaxQuality','option-tubehausCodec']);
 press('settings-next');frame('11-sabr-buffer',['option-sabrStartupSeconds','option-sabrDiskMB']);
 press('settings-next');frame('12-sabr-tools',['option-sabrStats','option-sabrClearCache','option-sabrReset']);
 press('option-sabrStats');frame('13-streaming-statistics',['stats-close']);press('stats-close');press('back');
 press('settings-quality');frame('14-quality',['option-quality','option-videoCacheFrames']);press('back');press('settings-playbackTests');frame('15-playback-tests',['option-oapProgressive','option-pcmProgressive']);press('back');press('back');
 press('settings-clusterMedia');frame('16-dkombi',['option-kombiCover','option-clusterMediaDestination']);
 press('kombi-shade-open');frame('17-dkombi-shade',['option-kombiShadeWidth','step-minus-kombiShadeWidth']);press('kombi-shade-editor');frame('18-dkombi-editor',['shade-zoom-out']);press('shade-close');press('back');press('settings-next');press('settings-next');frame('19-dkombi-preview');press('back');
 press('settings-hudSettings');frame('20-hud-content',['option-hudCover','option-hudArtist']);press('settings-next');frame('21-hud-position',['option-hudMediaWidth','step-minus-hudMediaWidth']);press('hud-position-open');frame('22-hud-editor',['hud-zoom-out']);press('hud-position-close');press('settings-next');frame('23-hud-presentation',['option-hudMediaVisibility']);press('settings-next');frame('24-hud-preview');
 ui.close();
}
for(const lang of ['en','pt-PT']){
 const base=path.join(root,'dist','m_tube_g','source','javascript'),req=n=>require(path.join(base,n)),nav=req('navigation').createNavigation(),images=new Map(),record={imageById:images,setImage(id,w,h,d){images.set(id,{w,h,d});}};
 const data={prefs:req('settings-model').values({language:lang,backgroundStyle:'m-carbon'}),capabilities:{googleAccount:true,clusterMedia:true,videoQuality:true,region:true},googleAccount:{state:'signed-out'},items:[],media:{state:'idle'}};
 const ui=req('screen').createScreen({navigation:nav,language:()=>lang,record,search(){},shutdown(){},option(){}});
 const draw=()=>{const cv=new Canvas(1600,600);cv.own=true;cv.extra=80;cv.place={immersive:true};cv.image=(id,x,y,w,h)=>{const a=images.get(id);if(a)cv.drawImage(a.d,a.w,a.h,x,y,w,h);};return {cv,targets:ui.draw(cv,data)};};
 nav.open('settings');assert(draw().targets.some(t=>t.id==='settings-google'));assert(ui.activate('settings-google'));let f=draw();assert(f.targets.some(t=>t.id==='option-googleSignIn'));let file='25-google-account-'+lang+'.png';fs.writeFileSync(path.join(out,file),f.cv.png());records.push(file);ui.close();
}
for(const [src,name] of [['apps/m_tube/icon.png','launcher-standard.png'],['dist/m_tube_g.png','launcher-google.png']]){fs.copyFileSync(path.join(root,src),path.join(out,name));records.push(name);}
fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify({source:'39340e914ce3b46cc24605099bc8835df01dfc53',version:'1.7.0',type:'offline-software-renderer',files:records},null,2)+'\n');
console.log('Captured '+records.length+' PNGs from exact V1.7 renderer and packaged launcher assets.');
