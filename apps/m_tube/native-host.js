'use strict';
// MGU integration through native SDK display, audio, keyboard, touch and controller ports.
// Preserve renderer foreground ownership; no vehicle-state inputs are added.
const appModel=require('./application'),metadata=require('./public-media'),speller=require('./native-speller'),thumb=require('./thumbnails'),nativeAudio=require('./native-audio'),aac=require('./aac-file'),resolver=require('./resolver'),uplink=require('./uplink');
const screen=require('./screen'),id7Video=require('./id7-video'),wheelInput=require('./wheel-input'),audioSource=require('./audio-source-session');
const os=require('os'),fs=require('fs'),playerSource=require('./player-source');
function start(ctx,record,presentationPort,clusterPorts,browserPorts,musicFocusPort,bubeEngine,progressiveEngine,tubehausEngine){
 const ui=ctx.ui,sig=ctx.signals;let closed=false,panic=false,revision=1,drawn=-1,paintedAt=0,controllerOn=false,position=null,pressed=false,deflection=null,keyboard=false,visible=false,keyboardEpoch=0,pendingSpell=null;
 const dirty=()=>{revision++;};
 function logError(e){if(ctx.log&&ctx.log.error)ctx.log.error('M_Tube',e);}
 function isVisible(){try{return ui.isVisible('MAIN')===true;}catch(e){return false;}}
 function audioAllowed(){return !closed&&!panic&&sig&&typeof sig.proxy==='function'&&typeof sig.call==='function';}
 function dropImage(id){const g=ctx.display&&ctx.display.gpu;if(g&&typeof g.dropNativeImage==='function')g.dropNativeImage(id);}
 const thumbnailURLs=new Map(),artwork=new Map(),thumbnailSource=require('./thumbnail-source');
 function cacheCover(id,jpeg){artwork.delete(id);artwork.set(id,jpeg);while(artwork.size>12)artwork.delete(artwork.keys().next().value);}
 function nativeMetadata(item){return {title:item.title,artist:item.author,cover:artwork.get(item.id)};}
 const images=thumb.create({record:record,fetch:(id,allowed)=>thumbnailSource.thumbnail(id,allowed,undefined,thumbnailURLs.get(id),jpeg=>cacheCover(id,jpeg)),visible:()=>isVisible()&&!closed&&!panic,redraw:dirty,drop:dropImage});
 function searchSource(q,allowed,prefs){
  const h=require('./stream-engine-mode').search(q,allowed,prefs);
  return {cancel:h.cancel,promise:h.promise.then(rows=>{
   if(allowed())for(const row of rows){if(row.thumbnail) thumbnailURLs.set(row.id,row.thumbnail);}
   while(thumbnailURLs.size>160)thumbnailURLs.delete(thumbnailURLs.keys().next().value);
   return rows;
  })};
 }
 uplink.configure(ctx.dataDir);require('./tubehaus-server-account').configure(ctx.dataDir);
 function trace(stage,code,level){if(app&&app.log)app.log(stage,code,level);}
 const modes=require('./stream-engine-mode');
 function streamEngine(){try{const p=app.data().prefs;return modes.route(p.streamEngine)+(modes.route(p.streamEngine)==='tubehaus-server'?':'+p.tubehausServer:'')+(modes.route(p.streamEngine)!=='bube'&&p.sabrTransport==='on'?':sabr':'');}catch(e){return 'bube';}}
 function resolveSource(id,kind,opts,mode){const prefs=app.data().prefs;if(modes.route(prefs.streamEngine)!=='bube'&&!require('./sabr-player-port').ready())throw Error('sabr-player-install-required');return modes.resolve(id,kind,opts,prefs);}
 const nextTrack=require('./next-track-prebuffer').create({root:fs.realpathSync(os.tmpdir()),resolve:(item,kind,opts,allowed)=>resolveSource(item.id,kind==='video'?'av':'audio',{root:ctx.dataDir,allowed,quality:opts.streamEngine==='tubehaus-direct:sabr'?require('./tubehaus-startup-quality').select(app.data().prefs,opts.quality):[360,480].includes(Number(opts.quality))?Number(opts.quality):720,prefetch:opts.streamEngine==='tubehaus-direct:sabr',log:trace,bubeApi:true,preferMuxed:false},opts.streamEngine),transfer:q=>require('./audio-spool').start(q),validate:f=>aac.infoFile(f,true),log:(code,level)=>trace('ENGINE',code,level)});
 function prepareNext(item,kind,opts){if(!audioAllowed()||!resolver.ready()||app.data().prefs.pcmProgressive==='on'||streamEngine()!=='bube'&&app.data().prefs.tubehausPrefetch==='off')return;nextTrack.prepare(item,kind,{...opts,streamEngine:streamEngine(),allowed:()=>audioAllowed()&&opts.allowed()===true});}
 function progressiveOap(){try{return app.data().prefs.oapProgressive==='on';}catch(e){return false;}}
 function audioClient(){try{const client=app.data().prefs.audioTransport;return client==='python'||client==='ffmpeg'?client:'node';}catch(e){return 'node';}}
 function sourceMetrics(source){for(const [key,n] of [['SOURCE_DURATION_S_',source.duration],['SOURCE_BITRATE_KBPS_',source.audioBitrate],['SOURCE_SIZE_KB_',source.bytes/1024]])if(Number.isFinite(n)&&n>0)trace('AUDIO_SOURCE',key+Math.min(999999,Math.round(n)),'INFO');}
 function openResolvedAudio(item,source,permit,position,beforePlay){
  sourceMetrics(source);trace('AUDIO','TRANSFER_START','INFO');
  const live=source.sabrLive===true?require('./sabr-direct-live').port(source):null;
  if(source.sabrLive&&(!live||!live.claim(permit)))throw Error('sabr-session-unavailable');
  let h;try{h=aac.start({root:fs.realpathSync(os.tmpdir()),url:source.audioUrl,bytes:source.bytes,preparedAudio:source.preparedAudio,userAgent:source.audioUserAgent||source.userAgent,beforePlay:beforePlay,client:live?'node':audioClient(),transferFactory:live?live.session.transfer:undefined,muxedLocalUrl:source.muxedLocalUrl,sourceDuration:source.duration,progressive:!!live||progressiveOap(),sabrProgressive:!!live,sabrStartupSeconds:source.sabrStartupSeconds,muxed:source.muxed===true,nativeMetadata:nativeMetadata(item),ffmpeg:resolver.dependencies().ffmpeg,log:(code,level)=>trace('AUDIO',code,level),onProgress:dirty,position:position,allowed:permit,open:q=>nativeAudio.startNativeAudio({log:(code,level)=>trace('AUDIO',code,level),sig:sig,root:q.root,file:q.file,audioOnly:q.audioOnly,allowed:q.allowed,position:q.position})});}catch(e){if(live)live.session.stop();throw e;}
  if(live){const done=h.done.then(r=>{live.session.stop();return r;},e=>{live.session.stop();throw e;});return Object.assign({},h,{done,stop:r=>{h.stop(r);live.session.stop();}});}return h;
 }
 function openAudio(item,o){
  const allowed=()=>o.allowed()===true&&audioAllowed();
  if(!allowed())throw Error('audio-route-unavailable');
  if(o.source)return openResolvedAudio(item,o.source,allowed,o.position,o.beforePlay);
  if(o.preparedSource&&o.preparedSource.id===item.id&&!o.preparedSource.muxed)return openResolvedAudio(item,o.preparedSource,allowed,o.position,o.beforePlay);
  if(item.localProbe===true)return aac.startProbe({root:fs.realpathSync(os.tmpdir()),allowed:allowed,open:q=>nativeAudio.startNativeAudio({log:(code,level)=>trace('AUDIO',code,level),sig:sig,root:q.root,file:q.file,audioOnly:q.audioOnly,allowed:q.allowed,position:0})});
  const direct=permit=>metadata.resolveAudio(item.id,permit);
  const mode=streamEngine(),primary=resolver.ready();trace('ENGINE',primary?'DIRECT_READY':'DEPENDENCIES_MISSING',primary?'INFO':'ERROR');
  return audioSource.start({allowed:allowed,resolve:mode!=='bube'?permit=>resolveSource(item.id,'audio',{allowed:permit,root:ctx.dataDir,log:trace},mode):primary?permit=>playerSource.start(item.id,'audio',{allowed:permit,root:ctx.dataDir,log:trace,bubeApi:true}):direct,
   fallback:mode!=='bube'?null:primary?direct:null,
   open:(source,permit)=>openResolvedAudio(item,source,permit,o.position,o.beforePlay)});
 }
 // An explicit qualified runtime may use the documented ID7 PCM port. Never
 // auto-discover a privileged audio device or consider installed binaries a grant.
 const installedEngine=browserPorts&&browserPorts.verified===true&&!browserPorts.binary?require('./mgu-engine-runtime').locate():null;
 if(installedEngine)browserPorts=Object.assign({},browserPorts,{binary:installedEngine.binary,installedRuntime:true,width:browserPorts.width||480,height:browserPorts.height||270});
 const browser=browserPorts&&browserPorts.verified===true&&browserPorts.pcmRuntime&&browserPorts.pcmRuntime.verified===true&&!browserPorts.audioPort?Object.assign({},browserPorts,{audioPort:require('./native-pcm-port').create({verified:true,sig:sig,binary:browserPorts.pcmRuntime.binary,allowed:()=>audioAllowed()&&browserPorts.pcmRuntime.canPlayAudio()===true})}):browserPorts;
 const browserConfig=browser&&browser.verified===true&&typeof browser.source!=='function'?Object.assign({},browser,{source:(item,permit,quality)=>playerSource.start(item.id,'av',{allowed:permit,quality:quality,root:ctx.dataDir,log:trace})}):browser;
 const nativePresentation=id7Video.create({displayPort:presentationPort,bubeEngine:bubeEngine,progressiveEngine:progressiveEngine,tubehausEngine:tubehausEngine,openTrackAudio:openAudio,browser:browserConfig,record:record,redraw:dirty,source:playerSource.DIRECT_MODE,resolverOptions:{root:ctx.dataDir,log:trace},log:trace,
  renderer:()=>ctx.display&&ctx.display.gpu,visible:focused,audioAllowed:audioAllowed,nativeMetadata:nativeMetadata,
  root:()=>fs.realpathSync(os.tmpdir()),shmRoot:'/dev/shm',
  openAudio:q=>nativeAudio.startNativeAudio({log:(code,level)=>trace('AUDIO',code,level),sig:sig,root:q.root,file:q.file,audioOnly:q.audioOnly,allowed:q.allowed,position:q.position})});
 const cluster=clusterPorts?(clusterPorts.client?require('./cluster-media-host'):require('./cluster-installed-host')).create(clusterPorts,require('./kit/canvas').Canvas):null;
 function cancelKeyboard(){keyboardEpoch++;if(pendingSpell&&typeof pendingSpell.cancel==='function')pendingSpell.cancel();pendingSpell=null;keyboard=false;dirty();}
 async function openKeyboard(title){
  const token=++keyboardEpoch;keyboard=true;release();
   trace('APP','KEYBOARD_OPEN_DEFERRED','INFO');
   await new Promise(r=>setImmediate(r));
  try{app.videoFocusLost().catch(logError);if(closed||panic||token!==keyboardEpoch)return null;
   const h=speller.spell(ctx.app,title,code=>trace('APP',code,'INFO'));pendingSpell=h;return await h;
  }finally{if(token===keyboardEpoch){pendingSpell=null;keyboard=false;dirty();displayPriority.sync();}}
 }
 const edition=require('./edition');
 const googleAccount=edition.google?require('./google-account').create({dir:ctx.dataDir,change:dirty}):null;
 const app=appModel.createApplication({dir:ctx.dataDir,googleAccount:googleAccount,musicFocusPort:musicFocusPort,inspectAudio:()=>require('./audio-route-diagnostics').scan(sig,{pcm:true}),capabilities:{googleAccount:edition.google,audioRoutes:!!(sig&&typeof sig.proxy==='function'&&typeof sig.call==='function'),region:true,audioProbe:true,mguDiagnostics:true,videoQuality:nativePresentation.verified,clusterMedia:!!cluster},clusterController:cluster&&cluster.controller,diagnostics:()=>require('./mgu-readiness').report({ctx:ctx,displayPort:presentationPort,clusterPorts:clusterPorts}),logError:logError,record:record,dropImage:dropImage,openAudio:openAudio,nativePresentation:nativePresentation,prepareNext:prepareNext,takePrepared:(item,kind,opts)=>nextTrack.take(item,kind,{...opts,streamEngine:streamEngine()}),cancelPrepared:()=>nextTrack.cancel(),search:searchSource,spell:openKeyboard,cancelSpell:cancelKeyboard,loadThumbnails:images.load,drawThumbnail:images.draw,redraw:dirty,closePage:()=>closePageOnce(),close:()=>{closed=true;require('./tubehaus-host').close();cancelKeyboard();artwork.clear();images.close();release();return Promise.all([wheel.stop(),ui.close&&ui.close('MAIN')]);}});
 const wheel=wheelInput.create({signals:sig,log:ctx.log,trace:(c,l)=>app.log('WHEEL',c,l),event:v=>app.wheel(v),reset:()=>app.resetWheel()});
 if(cluster)cluster.start(app);
 let closeRequest=null;
 function closePageOnce(){if(closeRequest)return closeRequest;release();Promise.resolve().then(()=>wheel.stop()).catch(logError);closeRequest=(async()=>{if(typeof ui.close!=='function')throw Error('close unavailable');for(let i=0;i<3;i++){try{await ui.close('MAIN');}catch(e){if(i===2)throw e;logError(e);}if(!isVisible())return true;await new Promise(r=>setTimeout(r,150));if(!isVisible())return true;}throw Error('MAIN still visible after close');})().then(v=>{closeRequest=null;return v;},e=>{closeRequest=null;throw e;});return closeRequest;}
 function focused(){try{return !closed&&!panic&&!keyboard&&app.visible()&&isVisible()&&ui.hasFocus('MAIN')===true;}catch(e){return false;}}
 function release(){if(controllerOn){controllerOn=false;try{ctx.controller.grab(false);}catch(e){}}position=null;pressed=false;deflection=null;}
 function kitOwns(){const d=ctx.display;return !!(d&&typeof d.own==='function'&&d.own());}
 function canSelect(){const d=ctx.display;return focused()||(kitOwns()&&d.active('MAIN')===true&&!closed&&!panic&&!keyboard&&app.visible()&&isVisible());}
 function grab(){if(kitOwns()||!focused()||!ctx.controller||typeof ctx.controller.grab!=='function')return;if(!controllerOn)try{ctx.controller.grab(true);controllerOn=true;}catch(e){release();}}
 // Native Recorder targets are registered on every frame. App Kit uses
 // these same rectangles for touch and for the rotary controller in its ID7 layout.
 if(typeof ctx.onTouch==='function')ctx.onTouch((phase,x,y)=>canSelect()&&app.touch(phase,x,y));
 if(typeof ctx.onTap==='function')ctx.onTap((x,y)=>{if(!kitOwns()&&focused())app.tap(x,y);});
 if(ctx.controller&&typeof ctx.controller.onInput==='function')ctx.controller.onInput(v=>{
  if(!controllerOn||!focused()||!v)return;
  const n=Number(v.frontRotaryEncoderOperation),p=v.frontRotaryEncoderPushButton,d=v.frontRotaryEncoderDeflection;
  if(Number.isInteger(n)&&n>=0&&n<=65535){if(position!==null){const delta=((n-position+32768)&65535)-32768;if(delta&&Math.abs(delta)<=64)app.move(app.fullScreen()?delta:(delta>0?1:-1));}position=n;}
  const down=Number(p)===1||Number(p)===2||p==='DREHGEBER_KURZ_GEDRUECKT'||p==='DREHGEBER_LANG_GEDRUECKT';if(down&&!pressed)app.confirm();pressed=down;
  const dir=typeof d==='number'?({1:'N',2:'N',4:'E',5:'E',7:'S',8:'S',10:'W',11:'W'})[d]:typeof d==='string'&&/^(NORD|OST|SUED|WEST)_(KURZ|LANG)_GEDRUECKT$/.test(d)?({NORD:'N',OST:'E',SUED:'S',WEST:'W'})[d.split('_')[0]]:null;
  if(dir&&dir!==deflection)app.move(dir);deflection=dir||null;
 });
 function visibility(on){visible=on;if(on){trace('APP','DISPLAY_VISIBLE','INFO');if(keyboard)return;app.show();if(!closed&&!panic)wheel.start().catch(logError);grab();dirty();}else{trace('APP','DISPLAY_HIDDEN','INFO');release();if(!keyboard&&app.visible())app.hide().catch(logError);}}
 if(ui.onVisible)ui.onVisible((name,on)=>{if(name==='MAIN')visibility(on);});
 if(ui.onFocus)ui.onFocus((name,on)=>{if(name==='MAIN'){if(on){if(!keyboard){grab();app.restoreVideo();}}else{release();app.stopHudAlignment();if(!keyboard)app.videoFocusLost().catch(logError);}dirty();}});
 // Renderer visibility may change without an RHMI focus callback (stock popup,
 // camera or competing HMI layer). Listen to the renderer itself, as well as RHMI.
 const displayPriority=require('./display-priority').create({
  getRenderer:()=>ctx.display&&ctx.display.gpu,
  focused:focused,
  lost:()=>{trace('APP','DISPLAY_FOCUS_LOST','INFO');if(!keyboard)app.videoFocusLost().catch(logError);},
  restored:()=>{trace('APP','DISPLAY_FOCUS_RESTORED','INFO');if(!keyboard)app.restoreVideo();dirty();}
 });
 if(ctx.onLayout)ctx.onLayout(()=>{trace('APP','DISPLAY_LAYOUT_CHANGED','INFO');displayPriority.sync();dirty();});
 if(ctx.app&&ctx.app.on)ctx.app.on('shutdown',()=>{displayPriority.close();app.shutdown().catch(logError);});
 if(ctx.onPanic)ctx.onPanic(on=>{panic=on!==false;if(panic){release();app.shutdown().catch(logError);}});
 if(!closed&&!panic)wheel.start().catch(logError);
 visibility(isVisible());displayPriority.sync();
 ctx.loop('MAIN',4,()=>{if(closed||panic){displayPriority.close();return;}displayPriority.sync();if(keyboard||!isVisible()||(ui.hasFocus&&ui.hasFocus('MAIN')!==true))return;if(!kitOwns()&&focused())grab();else release();// The native compositor requires a heartbeat even on a static page.
 const keepAlive=ctx.display&&ctx.display.active('MAIN')===true&&Date.now()-paintedAt>=850;
 if(drawn===revision&&!keepAlive)return;
 drawn=revision;paintedAt=Date.now();
 const cv=ctx.canvas(screen.width,screen.height).clear('#101216');
 const targets=app.draw(cv);cv.pageController=(step,current)=>app.controller(step,current);
 if(typeof cv.target==='function')targets.forEach(t=>cv.target(t.x,t.y,t.w,t.h,()=>{if(canSelect())return app.activate(t.id);},t.id,10));
 return ui.image('MAIN_GFX',cv);});
 return app;
}
module.exports={start:start};
