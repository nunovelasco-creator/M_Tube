'use strict';
// MGU integration limited to documented audio, keyboard, touch and controller ports.
// Do not claim a native video presentation adapter until its contract is verified.
const appModel=require('./application'),metadata=require('./public-media'),speller=require('./native-speller'),thumb=require('./thumbnails'),nativeAudio=require('./native-audio'),aac=require('./aac-file'),resolver=require('./resolver'),uplink=require('./uplink'),policy=require('./audio-policy');
const screen=require('./screen');
const os=require('os'),fs=require('fs'),av=require('./av-session'),vehicle=require('./vehicle-state');
function start(ctx,record){
 const ui=ctx.ui,sig=ctx.signals;let closed=false,panic=false,power=null,powerAt=0,powerProxy=null,timer=null,revision=1,drawn=-1,paintedAt=0,controllerOn=false,position=null,pressed=false,deflection=null,keyboard=false,visible=false;
 const dirty=()=>{revision++;};
 function logError(e){if(ctx.log&&ctx.log.error)ctx.log.error('TubeHaus',e);}
 function isVisible(){try{return ui.isVisible('MAIN')===true;}catch(e){return false;}}
 function awake(){return !closed&&!panic&&Date.now()-powerAt<=1800&&policy.awake(power);}
 function audioAllowed(){return !closed&&!panic&&sig&&typeof sig.proxy==='function'&&typeof sig.call==='function';}
 function nativeImage(){try{return ctx.display&&ctx.display.active('MAIN')===true&&ctx.display.gpu&&ctx.display.gpu.native===true&&ctx.display.gpu.onScreen===true;}catch(e){return false;}}
 function dropImage(id){const g=ctx.display&&ctx.display.gpu;if(g&&typeof g.dropNativeImage==='function')g.dropNativeImage(id);}
 const thumbnailURLs=new Map(),thumbnailSource=require('./thumbnail-source');
 const images=thumb.create({record:record,fetch:(id,allowed)=>thumbnailSource.thumbnail(id,allowed,undefined,thumbnailURLs.get(id)),visible:()=>isVisible()&&!closed&&!panic,redraw:dirty,drop:dropImage});
 const park=vehicle.watchVehicle(ctx,dirty);
 function searchSource(q,allowed,prefs){
  const h=metadata.search(q,allowed,undefined,prefs.language,prefs.region);
  return {cancel:h.cancel,promise:h.promise.then(rows=>{
   if(allowed())for(const row of rows){if(row.thumbnail) thumbnailURLs.set(row.id,row.thumbnail);}
   while(thumbnailURLs.size>160)thumbnailURLs.delete(thumbnailURLs.keys().next().value);
   return rows;
  })};
 }
 function videoBlock(){
  try{
   if(!awake())return 'video-lifecycle';
   if(!focused())return 'video-focus';
   const p=park.snapshot();
   if(!p.parked)return p.speedKmh===null?'video-speed-unavailable':p.speedKmh!==0?'video-moving':'video-park-signal';
   const g=ctx.display&&ctx.display.gpu;
   if(!nativeImage()||!g||!g.info||g.info.video!==true||g.info.frontGate!==true||typeof record.setVideo!=='function')return 'video-renderer';
   if(!resolver.ready())return 'media-dependencies';
   return null;
  }catch(e){return 'video-host-error';}
 }
 function videoAllowed(){return videoBlock()===null;}
 function openVideo(item,o){
  let lost=null;
  const allowed=()=>{const reason=videoBlock();if(reason&&!lost)lost=reason;return o.allowed()&&reason===null;};
  return av.start({root:fs.realpathSync(os.tmpdir()),record:record,allowed:allowed,blockedReason:()=>lost,redraw:dirty,ffmpeg:resolver.dependencies().ffmpeg,resolve:permit=>resolver.resolve(item.id,{kind:'av',quality:app.data().prefs.quality,allowed:permit,root:ctx.dataDir}),openAudio:q=>nativeAudio.startNativeAudio({sig:sig,root:q.root,file:q.file,audioOnly:q.audioOnly,allowed:q.allowed,position:q.position}),dropVideo:id=>{const g=ctx.display.gpu;if(g&&g.dropVideo)g.dropVideo(id);}});
 }
 uplink.configure(ctx.dataDir);
 async function openAudio(item,o){
  const allowed=()=>o.allowed()===true&&audioAllowed();
  if(!allowed())throw Error('audio-route-unavailable');
  if(item.localProbe===true)return aac.startProbe({root:fs.realpathSync(os.tmpdir()),allowed:allowed,open:q=>nativeAudio.startNativeAudio({sig:sig,root:q.root,file:q.file,audioOnly:q.audioOnly,allowed:q.allowed,position:0})});
  let source;
  if(resolver.ready()){
   try{source=await resolver.resolveAudio(item.id,{allowed:allowed,root:ctx.dataDir}).promise;}
   catch(e){if(!allowed())throw Error('audio-lifecycle');}
  }
  if(!source){
   try{source=await metadata.resolveAudio(item.id,allowed).promise;}
   catch(e){throw Error(allowed()?'audio-source-unavailable':'audio-lifecycle');}
  }
  if(!allowed())throw Error('audio-lifecycle');
  return aac.start({root:fs.realpathSync(os.tmpdir()),url:source.audioUrl,bytes:source.bytes,muxed:source.muxed===true,ffmpeg:resolver.dependencies().ffmpeg,position:o.position,allowed:allowed,open:q=>nativeAudio.startNativeAudio({sig:sig,root:q.root,file:q.file,audioOnly:q.audioOnly,allowed:q.allowed,position:q.position})});
 }
 const app=appModel.createApplication({dir:ctx.dataDir,capabilities:{videoQuality:true,region:true,audioProbe:true},record:record,dropImage:dropImage,openAudio:openAudio,nativePresentation:{verified:true,allowed:videoAllowed,reason:videoBlock,open:openVideo},search:searchSource,spell:async title=>{keyboard=true;release();try{return await speller.spell(ctx.app,title);}finally{keyboard=false;dirty();}},loadThumbnails:images.load,drawThumbnail:images.draw,redraw:dirty,closePage:()=>{release();return ui.close&&ui.close('MAIN');},close:()=>{closed=true;images.close();release();stopPower();park.stop();if(ui.close)return ui.close('MAIN');}});
 function stopPower(){clearTimeout(timer);timer=null;const p=powerProxy;powerProxy=null;power=null;powerAt=0;if(p&&p.shutdown)try{Promise.resolve(p.shutdown()).catch(()=>{});}catch(e){}}
 async function startPower(){
  if(!sig||typeof sig.proxy!=='function')return;
  try{const p=await sig.proxy('de.bmw.infotainment.lifecycle.lifecycle.Lifecycle','Front');if(closed||panic){if(p.shutdown)await p.shutdown();return;}powerProxy=p;
   async function poll(){if(closed||panic||powerProxy!==p)return;const at=Date.now();try{const v=await p.getValue('powerStateDetailed',700);if(powerProxy!==p||closed||panic)return;power=JSON.stringify(v);powerAt=at;}catch(e){power=null;powerAt=0;}if(powerProxy===p&&!closed&&!panic)timer=setTimeout(poll,500);}
   poll();
  }catch(e){power=null;powerAt=0;}
 }
 function focused(){try{return !closed&&!panic&&!keyboard&&app.visible()&&isVisible()&&ui.hasFocus('MAIN')===true;}catch(e){return false;}}
 function release(){if(controllerOn){controllerOn=false;try{ctx.controller.grab(false);}catch(e){}}position=null;pressed=false;deflection=null;}
 function grab(){if(!focused()||!ctx.controller||typeof ctx.controller.grab!=='function')return;if(!controllerOn)try{ctx.controller.grab(true);controllerOn=true;}catch(e){release();}}
 // Native Recorder targets are registered on every frame. App Kit uses
 // these same rectangles for touch and for the rotary controller in its ID7 layout.
 if(typeof ctx.onTap==='function')ctx.onTap((x,y)=>{if(focused())app.tap(x,y);});
 if(ctx.display)ctx.display.appOwnController=true;
 if(ctx.controller&&typeof ctx.controller.onInput==='function')ctx.controller.onInput(v=>{
  if(!controllerOn||!focused()||!v)return;
  const n=Number(v.frontRotaryEncoderOperation),p=v.frontRotaryEncoderPushButton,d=v.frontRotaryEncoderDeflection;
  if(Number.isInteger(n)&&n>=0&&n<=65535){if(position!==null){const delta=((n-position+32768)&65535)-32768;if(delta&&Math.abs(delta)<=64)app.move(delta>0?1:-1);}position=n;}
  const down=Number(p)===1||Number(p)===2||p==='DREHGEBER_KURZ_GEDRUECKT'||p==='DREHGEBER_LANG_GEDRUECKT';if(down&&!pressed)app.confirm();pressed=down;
  const dir=typeof d==='number'?({1:'N',2:'N',4:'E',5:'E',7:'S',8:'S',10:'W',11:'W'})[d]:typeof d==='string'&&/^(NORD|OST|SUED|WEST)_(KURZ|LANG)_GEDRUECKT$/.test(d)?({NORD:'N',OST:'E',SUED:'S',WEST:'W'})[d.split('_')[0]]:null;
  if(dir&&dir!==deflection)app.move(dir==='S'||dir==='E'?1:-1);deflection=dir||null;
 });
 if(sig&&typeof sig.watch==='function')Promise.resolve().then(()=>sig.watch('de.bmw.infotainment.controlelements.SteeringWheelPushButton','1',{statusSearchSwitch1:app.wheel},ctx.log)).catch(()=>{});
 function visibility(on){visible=on;if(on){app.show();grab();dirty();}else{release();if(!keyboard&&app.visible())app.hide().catch(logError);}}
 if(ui.onVisible)ui.onVisible((name,on)=>{if(name==='MAIN')visibility(on);});
 if(ui.onFocus)ui.onFocus((name,on)=>{if(name==='MAIN'){if(on)grab();else release();dirty();}});
 if(ctx.onLayout)ctx.onLayout(dirty);
 if(ctx.app&&ctx.app.on)ctx.app.on('shutdown',()=>app.shutdown().catch(logError));
 if(ctx.onPanic)ctx.onPanic(on=>{panic=on!==false;if(panic){release();stopPower();app.shutdown();}else if(!closed)startPower();});
 startPower();park.start().catch(()=>park.stop());visibility(isVisible());
 ctx.loop('MAIN',4,()=>{if(closed||panic||!isVisible())return;if(focused())grab();else release();// The native compositor requires a heartbeat even on a static page.
 const keepAlive=ctx.display&&ctx.display.active('MAIN')===true&&Date.now()-paintedAt>=850;
 if(drawn===revision&&!keepAlive)return;
 drawn=revision;paintedAt=Date.now();
 const cv=ctx.canvas(screen.width,screen.height).clear('#101216');
 // A reported compositor rectangle is input geometry, not an instruction to resize its surface.
 cv.appArea=ctx.display&&ctx.display.gpu&&ctx.display.gpu.area;
 const targets=app.draw(cv);
 if(typeof cv.target==='function')targets.forEach(t=>cv.target(t.x,t.y,t.w,t.h,()=>{if(focused())return app.activate(t.id);},t.id,10));
 return ui.image('MAIN_GFX',cv);});
 return app;
}
module.exports={start:start};
