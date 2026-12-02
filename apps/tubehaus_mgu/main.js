'use strict';
// Native App Kit source. No video output until trusted vehicle/lifecycle adapter is validated.
const mgu=require('./kit/mgu');
const fs=require('fs');
const path=require('path');
const catalog=require('./catalog');
const i18n=require('./i18n');
const mediaSession=require('./media-session');
const playerView=require('./player-view');
const library=require('./library');
const playback=require('./playback');
const playQueue=require('./play-queue');
const mediaWheel=require('./media-wheel');
const settingsModel=require('./settings-model');
const theme=require('./m-theme');
const sources=require('./media-sources');
const nativeVideo=require('./native-video');
const nativeAudio=require('./native-audio');
const vehicleState=require('./vehicle-state');
const nativeSpeller=require('./native-speller');
const audioPolicy=require('./audio-policy');
const onlineAudio=require('./online-audio');
const clips=require('./clip-session');
const serverMedia=require('./server-media');
const publicMedia=require('./public-media');
const aacFile=require('./aac-file');
const uplink=require('./uplink');
const engine=require('./tubehaus-engine'),thumbnailCache=require('./thumbnails');
const W=1600,H=600;
const demo=[{id:'sample00001',title:'Panoramic player — Fit / Fill / Stretch',author:'Local UI demo',seconds:0},{id:'sample00002',title:'Media library',author:'Local UI demo',seconds:0}];
mgu.run({async start(ctx){
 const ui=ctx.ui,log=ctx.log;
 uplink.configure(ctx.dataDir);
 if(typeof ctx.onLayout==='function')ctx.onLayout(()=>dirty());
 const settings=ctx.settings;
 let settingsCategory=null,settingsIndex=0,playlistOffset=0;const preferencesPath=path.join(ctx.dataDir,'tubehaus-preferences.json');let prefs=settingsModel.values(null);try{if(fs.statSync(preferencesPath).size<4096)prefs=settingsModel.values(JSON.parse(fs.readFileSync(preferencesPath,'utf8')));}catch(e){}
 function pt(){return settings.get('language')==='pt-PT';}
 function settingsTitle(row){return row[pt()?1:2];}
 function settingRows(){return settingsCategory?settingsModel.rows[settingsCategory]||[]:settingsModel.categories;}
 function selectSetting(i){const row=settingRows()[i];if(!row)return;settingsIndex=i;if(!settingsCategory){settingsCategory=row[0];settingsIndex=0;dirty();return;}const key=row[0];if(key==='server'){editServer();return;}if(key==='language'){if(ui.open)ui.open('SETTINGS');return;}if(!row[3])return;const next=row[3][(row[3].indexOf(prefs[key])+1)%row[3].length];try{const updated=Object.assign({},prefs);updated[key]=next;fs.writeFileSync(preferencesPath+'.new',JSON.stringify(updated)+'\n',{mode:0o600});fs.renameSync(preferencesPath+'.new',preferencesPath);prefs=updated;status='saved';}catch(e){status='saveError';}dirty();}
 const t=k=>i18n.t(settings.get('language'),k);
 const buttonKeys={BTN_PREV:'previous',BTN_NEXT:'next',BTN_OPEN:'details',BTN_PAGE:'view',BTN_MODE:'mode',BTN_REFRESH:'refresh',BTN_SETTINGS:'settings',BTN_AUDIO:'audioOnly',BTN_SHUTDOWN:'shutdown',BTN_SECTION:'section',BTN_ACTION:'actions',BTN_PLAY:'play',BTN_STOP:'stop'};
 function translateButtons(){Object.keys(buttonKeys).forEach(id=>{try{Promise.resolve(ui.text(id,t(buttonKeys[id]))).catch(()=>{});}catch(e){}});}
let rows=demo.slice(),selected=0,page='library',mode=0,status='offline',request=null,generation=0,rev=1,drawn=-1;
 const lib=library.createLibrary({dir:ctx.dataDir}),queue=playQueue.createQueue();
 const sections=['home','shorts','subscriptions','music','library','history','settings','search','favorites','later','downloads'];
 const rail=sections.slice(0,7),libraryLinks=['history','later','favorites','downloads','playlists'];let libraryIndex=0;
 const navigation=[];let favoritesTab='favorites',playlistId='saved',playlistOpen=false;
 let sourceRows=[];try{sourceRows=sources.readSources(ctx.dataDir);}catch(e){if(log&&log.warn)log.warn('Invalid authorized media catalog');}
 let section='home',results=[],query='',actionIndex=-1,spelling=false,pendingSearch=false;
 let networkError='',sectionFocus=false,navIndex=0,controllerOn=false,knobPos=null,knobPressed=false,knobDir=null;
 function releaseController(){if(controllerOn){controllerOn=false;try{ctx.controller.grab(false);}catch(e){}}knobPos=null;knobPressed=false;knobDir=null;dirty();}
 function canControl(){try{return visible()&&!closed&&!globalStopped&&typeof ui.hasFocus==='function'&&ui.hasFocus('MAIN')===true&&!!ctx.controller&&typeof ctx.controller.grab==='function'&&typeof ctx.controller.onInput==='function';}catch(e){return false;}}
 function enableController(){if(controllerOn||spelling||!canControl())return;try{ctx.controller.grab(true);controllerOn=true;sectionFocus=true;navIndex=Math.max(0,rail.indexOf(section));dirty();}catch(e){releaseController();}}
 function config(){const p=path.join(ctx.dataDir,'tubehaus.json');try{if(fs.statSync(p).size>4096)throw Error('Config exceeds limit');const c=JSON.parse(fs.readFileSync(p,'utf8'));if(c.server)serverMedia.baseUrl(c.server);return c;}catch(e){if(e.code==='ENOENT')return {};throw e;}}
 function inputReady(){return visible()&&(!ui.hasFocus||ui.hasFocus('MAIN')===true);}
 function flushSearch(){if(pendingSearch&&!spelling&&inputReady()&&section==='search'&&!closed&&!globalStopped){pendingSearch=false;refresh();}}
 function openSpeller(kind){if(spelling||!inputReady()||closed||globalStopped)return;cancel();releaseController();spelling=true;engineError='';dirty();const pt=settings.get('language')==='pt-PT';const title=kind==='search'?(pt?'Pesquisar vídeos':'Search videos'):(pt?'Endereço do servidor':'Server address');nativeSpeller.spell(ctx.app,title).then(value=>{if(value===null||closed||globalStopped||section!==(kind==='search'?'search':'settings'))return;if(kind==='search'){const next=value.trim();if(next&&next.length<=120){query=next;pendingSearch=true;}else if(next){status='invalid';}}else saveServer(value.trim());},()=>{status='invalid';engineError='native-keyboard-unavailable';}).then(()=>{spelling=false;dirty();flushSearch();},()=>{spelling=false;dirty();});}
 function editServer(){openSpeller('server');}
 function saveServer(value){try{if(value.length>250)throw Error('Address too long');const direct=!value||value==='https://';const u=direct?null:serverMedia.baseUrl(value);const p=path.join(ctx.dataDir,'tubehaus.json'),tmp=p+'.new';fs.writeFileSync(tmp,JSON.stringify(u?{server:u.href}:{})+'\n',{mode:0o600});fs.renameSync(tmp,p);status='saved';}catch(e){status='invalid';}dirty();}
 const actions=['favorites','later','playlistAdd','subscribe'];
 function currentRows(){const d=lib.snapshot();if(section==='search')return results;if(section==='home'){const items=d.history.concat(d.later,d.favorites,sourceRows),seen=new Set();return items.filter(v=>{if(v.short===true||v.isShort===true||seen.has(v.id))return false;seen.add(v.id);return true;}).slice(0,40);}if(section==='library')return [];if(section==='music')return [];if(section==='favorites'&&favoritesTab==='playlists'){const p=d.playlists.find(x=>x.id===playlistId);return playlistOpen&&p?p.items:[];}if(section==='subscriptions')return d.subscriptions.map(c=>({id:c.id,title:c.title,author:'',seconds:0,channel:true}));if(section==='favorites'||section==='later'||section==='history')return d[section];return [];}
 function rememberNavigation(){navigation.push({section:section,page:page,selected:selected,tab:favoritesTab,playlistId:playlistId,playlistOpen:playlistOpen});if(navigation.length>40)navigation.shift();}
 function back(){if(spelling)return;if(page==='library'&&section==='settings'&&settingsCategory){settingsCategory=null;settingsIndex=0;dirty();return;}if(page==='fullscreen'){playerWindow();return;}if(page==='player'||page==='details'||page==='audio'){go('library');return;}if(section==='favorites'&&favoritesTab==='playlists'&&playlistOpen){playlistOpen=false;rows=[];selected=0;dirty();return;}const prev=navigation.pop();if(!prev){if(section!=='home')selectSection('home',true);return;}section=prev.section;favoritesTab=prev.tab;playlistId=prev.playlistId;playlistOpen=prev.playlistOpen;rows=currentRows();selected=Math.min(prev.selected,Math.max(0,rows.length-1));navIndex=Math.max(0,rail.indexOf(section));sectionFocus=false;go('library');}
 function setFavoriteTab(tab){favoritesTab=tab;playlistOpen=false;playlistOffset=0;rows=currentRows();selected=0;dirty();}
 function topSearch(){if(section!=='search'){selectSection('search');if(results.length)openSpeller('search');}else openSpeller('search');}
 function openLibraryLink(i){const k=libraryLinks[i];if(!k)return;selectSection(k==='playlists'?'favorites':k);if(k==='playlists')setFavoriteTab('playlists');else if(k==='favorites')setFavoriteTab('favorites');}
 function selectSection(v,restore){if(sections.indexOf(v)<0)return;if(v!==section&&!restore)rememberNavigation();cancel();section=v;if(v==='settings'){settingsCategory=null;settingsIndex=0;}if(v==='library')libraryIndex=0;sectionFocus=false;navIndex=Math.max(0,rail.indexOf(v));pendingSearch=false;actionIndex=-1;rows=currentRows();selected=0;status=v==='shorts'||v==='downloads'?'pending':v==='home'?'pending':rows.length?'previewOnly':'empty';go('library');if(v==='search'&&!results.length)openSpeller('search');}
 function doAction(i){const item=rows[selected];if(!item||demo.indexOf(item)>=0)return;try{let added;if(item.channel){if(i!==3)return;added=lib.toggleSubscription({id:item.id,title:item.title});}else if(i===0||i===1){added=lib.toggleVideo(i===0?'favorites':'later',item);}else if(i===2){added=lib.togglePlaylist(playlistId,item);}else{if(!item.authorId){status='pending';dirty();return;}added=lib.toggleSubscription({id:item.authorId,title:item.author});}status=added?'saved':'removed';if(section!=='search'){rows=currentRows();selected=Math.min(selected,Math.max(0,rows.length-1));}actionIndex=-1;go('library');}catch(e){status='saveError';dirty();}}
 function dirty(){rev++;}
 const media=mediaSession.createMediaSession(dirty),view=playerView.createPlayerView();
 // Live BMW observation is separate from the independent platform authorization port.
 // Do not assume a power enum or treat the application being open as permission.
 let globalStopped=false,closed=false;
 const platformAuthorization=ctx.mediaAuthorization;
 let observedVehicle={speedKmh:null,gearbox:null,selection:null,power:null,parked:false};
 const vehicle=vehicleState.watchVehicle(ctx,v=>{const changed=JSON.stringify(v)!==JSON.stringify(observedVehicle);observedVehicle=v;if(changed){dirty();player.check();}});
 const authorization={allowed:kind=>{if(globalStopped||closed)return false;const v=vehicle.snapshot();if(kind==='audio')return audioPolicy.awake(v.power)&&!!ctx.signals&&typeof ctx.signals.proxy==='function'&&typeof ctx.signals.call==='function'&&(!platformAuthorization||(typeof platformAuthorization.allowed==='function'&&platformAuthorization.allowed('audio')===true));return platformAuthorization?(typeof platformAuthorization.allowed==='function'&&platformAuthorization.allowed('video')===true&&(v.parked===true||v.nativeParked===true)):(v.parked===true||v.nativeParked===true);},audioOnly:f=>{try{return onlineAudio.waveInfo(fs.readFileSync(f)).seconds>0;}catch(e){return false;}}};
 let activeClip=null,activeEngine=null,engineError='',backgroundRequest=false;
 function openAudio(o){return nativeAudio.startNativeAudio({sig:ctx.signals,root:o.root,file:o.file,allowed:o.allowed,audioOnly:o.audioOnly});}
 const native=nativeVideo.createNativeVideo({ctx:ctx,authorization:{allowed:()=>!!authorization&&authorization.allowed('video')===true&&(page==='fullscreen'||page==='player')},record:require('./kit/record'),redraw:dirty});
 const record=require('./kit/record');
 const thumb=thumbnailCache.create({record:record,visible:visible,native:()=>!!(ctx.display&&ctx.display.active('MAIN')&&ctx.display.gpu&&ctx.display.gpu.native&&ctx.display.gpu.onScreen===true),drop:id=>{const g=ctx.display&&ctx.display.gpu;if(g&&typeof g.dropNativeImage==='function')g.dropNativeImage(id);},redraw:dirty});
 const player=playback.createPlayback({authorization:authorization,sources:()=>sourceRows,change:()=>{dirty();},ended:r=>{activeClip=null;activeEngine=null;engineError=r&&/^[a-z-]{1,48}$/.test(r.reason||'')?r.reason:'';if(page==='fullscreen')go('player');status=r&&r.reason==='ended'?'stopped':'mediaError';if(r&&r.reason==='ended'&&prefs.autoplay==='on'){const next=queue.step(1);if(next&&authorization.allowed('audio')){requestPlay('audio',next,true);return;}}if(!visible())vehicle.stop();dirty();},open:(kind,source,permit)=>{
  if(kind==='video'){
   if(source.videoFormat==='tubehaus'){
    const h=engine.start({source:source,allowed:()=>permit()&&native.allowed(),record:record,redraw:dirty,drop:id=>{const g=ctx.display&&ctx.display.gpu;if(g&&typeof g.dropVideo==='function')g.dropVideo(id);}});
    activeEngine=h;h.done.then(()=>{if(activeEngine===h){activeEngine=null;dirty();}});return h;
   }
   if(source.videoFormat==='ts'){
    const h=clips.startClip({root:ctx.dataDir,videoUrl:source.video,audioUrl:source.audioUrl,videoAllowed:()=>native.allowed(),audioAllowed:()=>authorization.allowed('audio'),record:require('./kit/record'),redraw:dirty,drop:id=>{const g=ctx.display.gpu;if(g&&typeof g.dropVideo==='function')g.dropVideo(id);},openAudio:openAudio});
    activeClip=h;h.done.then(()=>{if(activeClip===h){activeClip=null;dirty();}});return h;
   }
   const done=native.start(source.video);return {done:done,stop:()=>native.stop()};
  }
  if(source.audioUrl&&source.audioFormat==='m4a')return aacFile.start({root:ctx.dataDir,url:source.audioUrl,bytes:source.bytes,allowed:permit,open:openAudio});
  if(source.audioUrl)return onlineAudio.startOnlineAudio({root:ctx.dataDir,url:source.audioUrl,allowed:permit,open:openAudio});
  return openAudio({root:path.join(ctx.dataDir,'audio'),file:path.join(ctx.dataDir,'audio',source.audio),allowed:permit,audioOnly:authorization.audioOnly});
 }});
 function parkReason(kind){const v=vehicle.snapshot();if(kind==='audio')return 'audio-state';if(v.speedKmh===null)return 'speed-unavailable';if(v.speedKmh!==0)return 'vehicle-moving';if(v.parked===true||v.nativeParked===true)return 'vehicle-authorization';if(v.brake!=='applied')return v.brake===null?'parking-brake-unavailable':'parking-brake';if(v.gearbox!=='P'&&v.selection!=='P'&&v.condition!=='not-ready')return 'park-or-not-ready';return 'vehicle-authorization';}
 function requestPlay(kind,queuedItem,background){if(!queuedItem&&kind==='video'&&prefs.audio==='on')kind='audio';const item=queuedItem||rows[selected];if(!item||item.channel||background&&kind!=='audio')return;cancel();if(!queuedItem)queue.set(rows,item.id);engineError='';if(!player.allowed(kind)){status='blocked';engineError=parkReason(kind);dirty();return;}try{sourceRows=sources.readSources(ctx.dataDir);}catch(e){status='mediaError';dirty();return;}
  function play(){backgroundRequest=false;if(!player.allowed(kind)){status='blocked';engineError=parkReason(kind);dirty();return;}if(!background||visible())go(kind==='video'?'fullscreen':'audio');try{player.start(item,kind);status='requested';}catch(e){status='mediaError';}dirty();}
  if(sourceRows.some(v=>v.id===item.id&&v[kind])){play();return;}
  const token=generation;try{const cfg=config(),permit=()=>token===generation&&(background||visible())&&player.allowed(kind);if(cfg.server)request=serverMedia.resolve(cfg.server,item,permit);else if(kind==='audio')request=engine.ready()?engine.resolveAudio(item.id,{allowed:permit,root:ctx.dataDir}):publicMedia.resolveAudio(item.id,permit);else if(engine.ready()){const h=engine.resolve(item.id,{allowed:permit,root:ctx.dataDir});request={cancel:h.cancel,promise:h.promise.then(v=>({id:item.id,title:item.title,video:v.url,videoFormat:'tubehaus'}))};}else{status='sourceMissing';engineError='player-dependencies-missing';dirty();return;}}catch(e){status='sourceMissing';dirty();return;}backgroundRequest=background===true;status='searching';dirty();
  request.promise.then(source=>{if(token!==generation||(!background&&!visible()))return;request=null;backgroundRequest=false;sourceRows=sourceRows.filter(v=>v.id!==item.id).concat([source]);play();},err=>{if(token===generation){request=null;backgroundRequest=false;status='sourceMissing';const reason=err&&/^[A-Z0-9_-]{1,48}$/.test(String(err.code||''))?String(err.code):String(err&&err.message||'source-unavailable');engineError=/^[a-zA-Z0-9 _-]{1,60}$/.test(reason)?reason:'source-unavailable';dirty();}});
 }
 ui.onClick('BTN_PLAY',()=>{if(page==='fullscreen')playerWindow();else if(page==='player')restoreVideo();else requestPlay(page==='audio'?'audio':'video');});
 ui.onClick('BTN_STOP',stopPlayback);
 function cinema(on){try{return !!(ctx.display&&typeof ctx.display.setCinema==='function'&&ctx.display.setCinema(on));}catch(e){return false;}}
 function go(p){if(p!=='fullscreen')cinema(false);if(p!=='fullscreen'&&p!=='player'&&player.snapshot()&&player.snapshot().kind==='video')player.hidden();page=view.set(p);if(p!=='details')actionIndex=-1;if(p==='fullscreen'||p==='player')sectionFocus=false;dirty();}
 function playerWindow(){if(page==='fullscreen'){go('player');return true;}return false;}
 function restoreVideo(){const a=player.snapshot();if(a&&a.kind==='video'&&player.allowed('video')){go('fullscreen');return;}requestPlay('video');}
 function stopPlayback(){cancel();wheel.reset();queue.clear();player.stop('user-stop');if(page==='fullscreen')go('player');engineError='';status='stopped';dirty();}
 function shutdown(){closed=true;wheel.reset();queue.clear();releaseController();vehicle.stop();cancel();player.stop('shutdown');media.close();go('library');status='stopped';try{if(ui.close)Promise.resolve(ui.close('MAIN')).catch(()=>{});}catch(e){}}
 ui.onClick('BTN_SHUTDOWN',shutdown);
 function audioOnly(){const current=queue.current()||rows[selected],continuing=player.hidden();go(view.closeVideo());if(!continuing&&current)requestPlay('audio',current,true);}
 function stepPlayback(delta){const next=queue.step(delta);if(!next)return;cancel();const token=generation;player.stop('track-change').then(()=>{if(token===generation&&!closed&&!globalStopped)requestPlay('audio',next,true);});}
 const wheel=mediaWheel.createWheel({owns:()=>!closed&&!globalStopped&&player.ownsAudioFocus(),step:stepPlayback});
 if(ctx.signals&&typeof ctx.signals.watch==='function')Promise.resolve().then(()=>ctx.signals.watch('de.bmw.infotainment.controlelements.SteeringWheelPushButton','1',{statusSearchSwitch1:wheel.event},log)).catch(()=>{if(log&&log.warn)log.warn('Optional steering wheel media input unavailable');});
 ui.onClick('BTN_AUDIO',audioOnly);
 ui.onClick('BTN_SECTION',()=>{sectionFocus=!sectionFocus;navIndex=Math.max(0,rail.indexOf(section));dirty();});
 ui.onClick('BTN_ACTION',()=>{if(section==='search'&&page==='library'){openSpeller('search');return;}if(rows[selected]&&demo.indexOf(rows[selected])<0){go('details');actionIndex=rows[selected].channel?3:0;dirty();}});
 if(typeof ctx.onTap==='function')ctx.onTap((x,y)=>{if(spelling)return;if(page!=='fullscreen'&&y>=10&&y<=65&&x>=1480&&x<=1590){shutdown();return;}if(page!=='fullscreen'&&y>=10&&y<=65&&x>=1360&&x<1480){back();return;}if(page==='fullscreen'){playerWindow();return;}if(page==='player'){if(x>=246&&x<1160&&y>=105&&y<420){restoreVideo();return;}if(y>=440&&y<490&&x>=246&&x<1570){if(x<570)restoreVideo();else if(x<900)audioOnly();else if(x<1230)stopPlayback();else go('library');return;}}if(y>=12&&y<=65&&x>=440&&x<1320){topSearch();return;}if(x<220&&y>=80&&y<570){selectSection(rail[Math.floor((y-80)/70)]);return;}if(page==='library'&&section==='library'&&x>=246&&x<1570&&y>=135&&y<535){openLibraryLink(Math.floor((y-135)/80));return;}if(page==='library'&&section==='favorites'&&x>=246&&y>=80&&y<130){setFavoriteTab(x<560?'favorites':'playlists');return;}if(page==='library'&&section==='favorites'&&favoritesTab==='playlists'&&!playlistOpen&&x>=246&&x<1100&&y>=131&&y<550){const p=lib.snapshot().playlists[playlistOffset+Math.floor((y-131)/49)];if(p){playlistId=p.id;playlistOpen=true;rows=currentRows();selected=0;dirty();}return;}if(page==='library'&&section==='settings'&&x>=246&&x<1570&&y>=135&&y<535){const i=settingsCategory?Math.floor((y-135)/68):Math.floor((y-135)/94)*3+Math.floor((x-246)/444);selectSetting(i);return;}if(page==='audio'&&x>=284&&x<=584&&y>=312&&y<=370){requestPlay('video');return;}if(page==='library'&&section==='search'&&y>=80&&y<130&&x>=246){openSpeller('search');return;}if(page==='library'&&x>=246&&x<886&&y>=131&&y<461){const i=Math.floor(selected/5)*5+Math.floor((y-131)/66);if(rows[i]){selected=i;if(rows[i].channel)go('details');else{go('details');requestPlay('video');}}return;}if(page==='details'&&x>=246&&x<1176&&y>=460&&y<495){if(x<705)requestPlay('video');else requestPlay('audio');return;}if(page==='details'&&x>=1200&&x<1570&&y>=225&&y<425){const i=Math.floor((y-225)/50);if(i<actions.length)doAction(i);}});
 if(ctx.app&&typeof ctx.app.on==='function')ctx.app.on('shutdown',()=>{thumb.close();closed=true;wheel.reset();queue.clear();releaseController();vehicle.stop();cancel();player.stop('shutdown');media.close();});
 if(typeof ctx.onPanic==='function')ctx.onPanic(on=>{globalStopped=on!==false;media.globalStop(on);if(on!==false){wheel.reset();queue.clear();releaseController();vehicle.stop();cancel();player.stop('global-stop');status='stopped';dirty();}else if(visible()&&!closed)vehicle.start().catch(()=>vehicle.stop());});
 function cancel(){generation++;backgroundRequest=false;if(request){request.cancel();request=null;}}
 function visible(){return typeof ui.isVisible==='function'&&ui.isVisible('MAIN')===true;}
 function refresh(){
  cancel();
  if(!visible()){status='open';dirty();return;}
  let cfg;
  try{cfg=config();if(!query.trim()&&typeof cfg.query==='string')query=cfg.query.slice(0,120);if(!query.trim())throw Error('Set query');}
  catch(e){status='configure';dirty();return;}
  const token=generation;networkError='';status='searching';dirty();
  try{request=cfg.server?catalog.search(cfg.server,query.trim()):publicMedia.search(query.trim(),()=>token===generation&&visible(),undefined,settings.get('language'));}catch(e){status='invalid';dirty();return;}
  request.promise.then(items=>{if(token!==generation||!visible())return;results=items;section='search';rows=results;selected=0;status='metadata';go('library');},err=>{if(token===generation){status='failed';const c=String(err&&err.code||'SEARCH_RESPONSE');networkError=/^[A-Z0-9_]{1,48}$/.test(c)?c:'SEARCH_RESPONSE';if(log&&log.warn)log.warn('TubeHaus search: '+networkError);dirty();}}).then(()=>{if(token===generation)request=null;});
 }
 function move(step){if(spelling)return;if(page==='fullscreen'||page==='player')return;if(!sectionFocus&&page==='library'&&section==='library'){libraryIndex=(libraryIndex+step+libraryLinks.length)%libraryLinks.length;dirty();return;}if(sectionFocus){navIndex=(navIndex+step+rail.length)%rail.length;dirty();return;}if(page==='library'&&section==='settings'){const n=settingRows().length;if(n)settingsIndex=(settingsIndex+step+n)%n;dirty();return;}if(page==='library'&&section==='favorites'&&favoritesTab==='playlists'&&!playlistOpen){const n=lib.snapshot().playlists.length;if(n){selected=(selected+step+n)%n;playlistOffset=Math.floor(selected/8)*8;dirty();}return;}if(page==='details'&&actionIndex>=0){actionIndex=rows[selected]&&rows[selected].channel?3:(actionIndex+step+actions.length)%actions.length;dirty();return;}if(rows.length){selected=(selected+step+rows.length)%rows.length;dirty();}}
 ui.onClick('BTN_PREV',()=>{if(player.snapshot()&&(page==='audio'||page==='player'||page==='fullscreen'))stepPlayback(-1);else move(-1);});ui.onClick('BTN_NEXT',()=>{if(player.snapshot()&&(page==='audio'||page==='player'||page==='fullscreen'))stepPlayback(1);else move(1);});
 function confirm(){if(spelling)return;if(playerWindow())return;if(page==='player'){restoreVideo();return;}if(sectionFocus){selectSection(rail[navIndex]);return;}if(page==='library'&&section==='library'){openLibraryLink(libraryIndex);return;}if(page==='library'&&section==='search'&&!rows.length){openSpeller('search');return;}if(page==='library'&&section==='settings'){selectSetting(settingsIndex);return;}if(page==='library'&&section==='favorites'&&favoritesTab==='playlists'&&!playlistOpen){const p=lib.snapshot().playlists[selected];if(p){playlistId=p.id;playlistOpen=true;rows=currentRows();selected=0;dirty();}return;}if(page==='details'&&actionIndex>=0){doAction(actionIndex);return;}if(page==='details'&&rows[selected]){requestPlay('video');return;}if(rows[selected]){if(page==='audio')restoreVideo();else if(page==='library'&&!rows[selected].channel){go('details');requestPlay('video');}else go('details');}}
 ui.onClick('BTN_OPEN',confirm);
 if(ctx.controller&&typeof ctx.controller.onInput==='function')ctx.controller.onInput(v=>{
  if(!controllerOn&&page!=='fullscreen')return;if(!canControl()){releaseController();return;}if(!v)return;
  const p=v.frontRotaryEncoderPushButton,d=v.frontRotaryEncoderDeflection,pos=v.frontRotaryEncoderOperation;if(p===15||p==='SIGNAL_UNGUELTIG')return;
  if(Number.isInteger(pos)&&pos>=0&&pos<=65535){if(knobPos!==null){const delta=((pos-knobPos+32768)&65535)-32768;if(delta&&Math.abs(delta)<=64)move(delta>0?1:-1);}knobPos=pos;}
  const pressed=p===1||p===2||p==='DREHGEBER_KURZ_GEDRUECKT'||p==='DREHGEBER_LANG_GEDRUECKT';if(pressed&&!knobPressed)confirm();knobPressed=pressed;
  const dir=typeof d==='number'?({1:'N',2:'N',4:'E',5:'E',7:'S',8:'S',10:'W',11:'W'})[d]:typeof d==='string'&&/^(NORD|OST|SUED|WEST)_(KURZ|LANG)_GEDRUECKT$/.test(d)?({NORD:'N',OST:'E',SUED:'S',WEST:'W'})[d.split('_')[0]]:null;
  if(dir&&dir!==knobDir){if(dir==='W'){if(page==='fullscreen'){playerWindow();}else if(page!=='library'){go('library');}else{sectionFocus=true;navIndex=Math.max(0,rail.indexOf(section));dirty();}}else if(dir==='E'){if(sectionFocus)confirm();else if(page==='details'&&actionIndex<0){actionIndex=0;dirty();}else confirm();}else move(dir==='S'?1:-1);}knobDir=dir||null;
 });
 if(typeof ui.onFocus==='function')ui.onFocus((name,on)=>{if(name==='MAIN'){if(!on)releaseController();else {enableController();flushSearch();}}});
 ui.onClick('BTN_PAGE',()=>{if(playerWindow())return;if(page==='player'){restoreVideo();return;}go(view.cycle());});
 ui.onClick('BTN_MODE',()=>{mode=(mode+1)%3;dirty();});
 ui.onClick('BTN_REFRESH',()=>{if(section==='search')refresh();else selectSection(section);});
 if(typeof ui.onVisible==='function')ui.onVisible((name,on)=>{if(name==='MAIN'){media.visibility(on);if(!on){releaseController();const before=player.snapshot(),item=queue.current();if(!backgroundRequest)cancel();const continuing=player.hidden();go(view.hide());if(prefs.background==='off'){player.stop('hidden');if(!backgroundRequest)vehicle.stop();}else if(!continuing&&before&&before.kind==='video'&&item&&!closed&&!globalStopped&&authorization.allowed('audio'))requestPlay('audio',item,true);else if(!player.snapshot()&&!backgroundRequest)vehicle.stop();if(!media.state().shutdown)status='hidden';}else {if(media.state().shutdown){closed=false;media.reopen();}if(!globalStopped&&!closed)vehicle.start().catch(()=>vehicle.stop());enableController();flushSearch();}drawn=-1;dirty();}});
 settings.onChange(()=>{translateButtons();dirty();});
 translateButtons();
 selectSection('home');
 if(visible()&&!globalStopped&&!closed)vehicle.start().catch(()=>vehicle.stop());
 if(lib.loadError()){status='saveError';dirty();}
 function render(){
  if(!visible()){player.hidden();return;}
  player.check();if(controllerOn&&!canControl())releaseController();else if(!controllerOn)enableController();
  const a=player.snapshot();if(page==='fullscreen'&&(!a||a.kind!=='video'))go('player');
  const cinemaOn=cinema(page==='fullscreen'&&!!a&&a.kind==='video'&&native.allowed());
  if(prefs.hideThumbs==='off'&&(page==='library'||page==='details'))thumb.load(rows.slice(Math.floor(selected/5)*5,Math.floor(selected/5)*5+5).filter(v=>!v.channel).map(v=>v.id));
  if(drawn===rev)return;
  drawn=rev;
  const cv=ctx.canvas(W,H).clear('#101216');
  const C={bg:'#090e15',panel:'#141e29',edge:'#263849',text:'#f2f5fa',dim:'#9eb0c4',cyan:'#00baff',blue:'#174ec7',red:'#f0223c'};
  const label=(s,x,y,size,color)=>cv.text(String(s||'').normalize('NFC'),x,y,prefs.font==='large'&&size<28?size+2:size,color||C.text,{literal:true});
  const rect=(x,y,w,h,c)=>cv.fillRect(x,y,w,h,c);
  const card=(x,y,w,h,active)=>theme.panel(cv,x,y,w,h,12,!!active);
  function stripe(x,y,w,h){const n=Math.floor(w/3);rect(x,y,n,h,C.cyan);rect(x+n,y,n,h,C.blue);rect(x+2*n,y,w-2*n,h,C.red);}
  function trim(s,n){s=String(s||'');return s.length>n?s.slice(0,n-1)+'…':s;}
  function time(t){return Math.floor(t/60)+':'+('0'+Math.floor(t%60)).slice(-2);}
  const item=rows[selected];
  const modes=['fit','fill','stretch'].map(t);
  function title(v){return v===demo[0]?t('demoTitle'):v===demo[1]?t('demoLibrary'):v.title;}
  function author(v){return demo.indexOf(v)>=0?t('demoAuthor'):v.author;}
  function drawPreview(x,y,w,h){
   rect(x,y,w,h,'#030507');
   stripe(x,y,w,3);
   label(t('player'),x+24,y+42,21,C.dim);
   label(trim(t('disabled'),Math.floor(w*.8/15)),x+Math.round(w*.10),y+Math.round(h*.47),27);
   label(trim(t('parked'),Math.floor((w*.8)/11)),x+Math.round(w*.10),y+Math.round(h*.47)+39,19,C.dim);
   rect(x,y+h-52,w,52,C.panel);
   stripe(x+16,y+h-46,Math.min(w-32,180),3);
   label(t('preview')+'  /  '+modes[mode],x+20,y+h-16,20,C.cyan);
   label(t('noMedia'),x+w-140,y+h-16,18,C.dim);
  }
  function drawVideo(x,y,w,h){return !!(activeEngine&&activeEngine.draw(cv,x,y,w,h))||!!(activeClip&&activeClip.draw(cv,x,y,w,h))||native.draw(cv,x,y,w,h);}
  if(page==='fullscreen'){
   cv.clear('#000000');
   const area=cinemaOn&&ctx.display.cinemaArea();
   if(area&&typeof cv.xf==='function'){cv.xf(1,0,0);drawVideo(area.x,area.y,area.w,area.h);cv.xf();}
   else drawVideo(0,0,W,H);
  }else{
   theme.carbon(cv,W,H);
   rect(0,0,W,74,'#13161b');stripe(0,71,W,3);
   label('TubeHaus',28,47,34);
   label('MGU V3.1',225,47,19,C.dim);
   card(440,12,880,50,false);
   label(trim(query||t('query'),48),465,45,24,query?C.text:C.dim);
   theme.icon(cv,'search',1284,37,C.cyan);
   card(1360,12,105,50,false);card(1480,12,105,50,false);
   theme.icon(cv,'back',1412,37,C.text);theme.icon(cv,'power',1532,37,C.red);
   rect(0,75,220,H-75,'#14171c');
   rail.forEach((name,i)=>{
    const y=80+i*70,active=section===name||(name==='library'&&['favorites','later','downloads'].indexOf(section)>=0),focused=sectionFocus&&navIndex===i;
    if(active||focused)card(10,y,200,64,true);
    theme.icon(cv,name,36,y+31,active||focused?C.cyan:C.dim);
    const title=name==='music'?(pt()?'Música':'Music'):name==='history'?(pt()?'Retomar':'Resume'):t(name);
    label(trim(title,15),61,y+39,21,active||focused?C.text:C.dim);
   });
   if(page==='player'){
    rect(246,102,930,318,'#000000');
    if(!drawVideo(246,102,930,318))label(t(status),265,155,22,C.dim);
    label(trim(a?a.title:item?title(item):t('noVideo'),23),1200,152,24);
    label(trim(t(status),27),1200,192,20,C.dim);
    [[246,320,'fullscreen'],[576,320,'audioOnly'],[906,320,'stop'],[1236,334,'library']].forEach(b=>{card(b[0],440,b[1]-10,48,false);label(t(b[2]),b[0]+15,471,20,C.text);});
   }else if(page==='audio'){
    card(246,102,1328,350,false);stripe(246,102,1328,3);
    label(t('audioPreview'),284,160,29,C.cyan);label(trim(a?a.title:item?title(item):t('noVideo'),65),284,218,30);
    label(t(player.snapshot()&&player.snapshot().kind==='audio'?'requested':'audioUnavailable'),284,266,23,C.dim);
    card(284,312,300,58,true);label(t('restore'),304,348,22);
   }else if(page==='library'&&section==='library'){
    const d=lib.snapshot();label(t('library'),246,113,30,C.text);
    libraryLinks.forEach((k,i)=>{const y=135+i*80;card(246,y,1320,68,i===libraryIndex);theme.icon(cv,k==='playlists'?'library':k,278,y+34,C.cyan);label(t(k),310,y+30,25);const count=k==='playlists'?d.playlists.length:k==='downloads'?0:d[k].length;label(String(count)+(k==='playlists'?'':' '+t('videos')),310,y+55,19,C.dim);theme.icon(cv,'next',1530,y+34,C.dim);});
   }else if(page==='library'&&section==='settings'){
    const cat=settingsModel.categories.find(x=>x[0]===settingsCategory);
    label(cat?settingsTitle(cat):t('settings'),246,113,28,C.cyan);
    if(!cat){
     settingRows().forEach((row,i)=>{const x=246+(i%3)*444,y=135+Math.floor(i/3)*94;card(x,y,430,80,i===settingsIndex);label(settingsTitle(row),x+18,y+47,23);});
    }else{
     const options=settingRows();
     if(!options.length)label(pt()?'Funcionalidades Android ainda por adaptar ao MGU':'Android features not yet adapted to MGU',266,195,24,C.dim);
     options.forEach((row,i)=>{const y=135+i*68,key=row[0];card(246,y,1320,60,i===settingsIndex);label(settingsTitle(row),266,y+39,24);let value=prefs[key];if(key==='version')value='V3.1';if(key==='language')value=settings.get('language');if(key==='server'){try{value=config().server||t('directMode');}catch(e){value='—';}}if(value==='on')value=pt()?'Ativo':'On';else if(value==='off')value=pt()?'Inativo':'Off';else if(value==='normal')value='Normal';else if(value==='large')value=pt()?'Grande':'Large';label(trim(value,45),950,y+39,22,C.dim);});
    }
   }else if(page==='library'&&section==='favorites'&&favoritesTab==='playlists'&&!playlistOpen){
    rect(246,80,300,42,C.panel);label(t('favorites'),264,110,24);rect(560,80,420,42,C.blue);label(t('playlists'),580,110,24);
    lib.snapshot().playlists.slice(playlistOffset,playlistOffset+8).forEach((p,i)=>{const y=131+i*49;card(246,y,850,44,playlistOffset+i===selected);label(trim(p.name||t('playlists'),55),264,y+29,23);label(String(p.items.length),1020,y+29,22,C.dim);});
   }else if(page==='library'){
    if(section==='favorites'){rect(246,80,300,42,favoritesTab==='favorites'?C.blue:C.panel);label(t('favorites'),264,110,24);rect(560,80,420,42,favoritesTab==='playlists'?C.blue:C.panel);label(t('playlists'),580,110,24);}else label((section==='search'?'⌕  ':'')+t(section).toUpperCase()+'  /  '+rows.length+(section==='subscriptions'?'':' '+t('videos'))+(section==='search'?'  ·  '+trim(query,30):''),246,113,22,C.cyan);
    if(!rows.length)label(t(section==='shorts'||section==='downloads'||section==='music'?'pending':'empty'),246,190,25,C.dim);
    const start=Math.floor(selected/5)*5;
    rows.slice(start,start+5).forEach((v,i)=>{
     const y=131+i*66,active=start+i===selected;
     card(246,y,640,58,active);
     if(active){rect(246,y,4,58,C.cyan);rect(882,y,4,58,C.red);}
     rect(258,y+8,78,42,'#263649');if(prefs.hideThumbs==='off'&&!thumb.draw(cv,v.id,258,y+8,78,42))label('▶',282,y+35,20,C.dim);
     label(trim(title(v),32),350,y+25,25);
     label(trim(author(v),31)+'  ·  '+time(v.seconds),350,y+49,20,C.dim);
    });
    if(prefs.hideThumbs==='off'&&(!item||!thumb.draw(cv,item.id,912,101,662,300)))drawPreview(912,101,662,300);
    label(trim(item?title(item):t('noVideo'),40),918,437,27);
   }else{
    if(item&&item.channel){rect(246,102,930,350,C.panel);label(trim(item.title,50),280,173,30);label(t('subscriptions'),280,220,24,C.cyan);}else if(prefs.hideThumbs==='off'&&(!item||!thumb.draw(cv,item.id,246,102,930,350)))drawPreview(246,102,930,350);
    if(item&&!item.channel){rect(246,460,450,35,C.blue);label(t('play'),265,484,20);rect(706,460,470,35,C.panel);label(t('audioOnly'),725,484,20);}
    label(trim(item?title(item):t('noVideo'),22),1200,152,24);
    label(trim(item?author(item):'',24),1200,187,19,C.dim);
    if(item&&demo.indexOf(item)<0){actions.forEach((k,i)=>{if(item.channel&&i!==3)return;const y=225+i*50;rect(1200,y,370,43,i===actionIndex?'#174ec7':C.panel);label(trim(t(k),25),1215,y+29,20);});}else label(t('previewOnly'),1200,253,19,C.dim);
   }
   label(trim((status==='metadata'?rows.length+' ':'')+t(status)+(status==='failed'&&networkError?' · '+networkError+' · '+uplink.status():'')+(engineError?' · '+engineError:''),100),246,580,19,C.dim);
  }
  return ui.image('MAIN_GFX',cv);
 }
 ctx.loop('MAIN',4,render);
 if(log&&log.info)log.info('TubeHaus media browser ready; playback requires native authorization');
}});
