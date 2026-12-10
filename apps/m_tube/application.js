'use strict';
// Platform-neutral composition root. Real media adapters are supplied by the MGU host;
// no invented SDK methods, vehicle signal reads, or system configuration changes.
const navigation=require('./navigation'),settings=require('./settings-store'),library=require('./library'),session=require('./session'),screen=require('./screen'),wheel=require('./media-wheel');
function createApplication(o){
 if(!o||!o.dir||typeof o.openAudio!=='function')throw Error('Host audio adapter required');
 const nav=navigation.createNavigation(),lib=library.createLibrary({dir:o.dir});
 const journal=require('./technical-log').create({dir:o.dir}),recent=require('./search-history').create({dir:o.dir});
 function log(stage,code,level){journal.add(stage,code,level);if(o.redraw)o.redraw();}
 log('APP','START','INFO');
 const musicFocus=require('./music-focus').create({port:o.musicFocusPort,log:log});let routeEpoch=0,routeBusy=false,pcmEpoch=0,pcmBusy=false,pcmReport=null,pcmReference='NOT_RUN',pcmRefEpoch=0,pcmRelease=null;let pcmCarlife=null;let closed=false,visible=true,query=recent.entries()[0]||'',results=[],searchRequest=null,searchEpoch=0,searchState='idle',error=null,spelling=false,diagnostic='',diagnosticEpoch=0;
 const cluster=o.capabilities&&o.capabilities.clusterMedia===true&&o.clusterController||null;
 const clusterArt=cluster&&typeof cluster.wantsArtwork==='function'&&require('./cluster-artwork').create({fetch:o.fetchClusterArtwork,allowed:allowClusterArtwork,change:refreshCluster});
 let clusterSuspended=false,hudAlignment=false,kombiPreview=false,renderer,hudDraft=null,shadeDraft=null;
 function previewActive(){return kombiPreview&&visible&&renderer&&renderer.isKombiPreviewPage();}
 function alignmentActive(){return hudAlignment&&visible&&renderer&&renderer.isHudAlignmentPage();}
 function shadeActive(){return visible&&!closed&&renderer&&renderer.isShadeEditor();}
 function effectivePrefs(){return Object.assign(prefs.snapshot(),alignmentActive()&&hudDraft||{},shadeActive()&&shadeDraft||{});}
 function shadePosition(pair,save){if(!shadeActive()||!pair||Object.keys(pair).some(k=>!/^kombiShade(?:X|Y|Diagonal|PositionX|PositionY|Width|Height)$/.test(k)))return false;if(save){shadeDraft=null;return prefs.setMany(pair);}shadeDraft=pair;change();return true;}
 function endShadeEditor(){shadeDraft=null;change();}
 function beginHudEditor(){if(!cluster||closed||!visible||!renderer.isHudAlignmentPage())return false;hudDraft=null;hudAlignment=true;change();return true;}
 function endHudEditor(){hudDraft=null;hudAlignment=false;change();}
 function hudPosition(pair,save){if(!alignmentActive()||closed)return false;hudDraft=pair;if(save){hudDraft=null;return prefs.setMany(pair);}change();return true;}
 function allowClusterArtwork(id){
  if(closed||clusterSuspended)return false;
  const snap=media.clusterSnapshot();
  return snap.state==='playing'&&snap.item&&snap.item.id===id&&cluster.wantsArtwork(prefs.snapshot(),snap,alignmentActive(),previewActive())===true;
 }
 function refreshCluster(){
  if(!cluster||closed||clusterSuspended)return;
  try{
   const snapshot=media.clusterSnapshot(),ps=effectivePrefs();
   let art=null;
   if(snapshot.item&&snapshot.item.localProbe===true&&snapshot.item.clusterProbe===true){
    if(clusterArt)clusterArt.clear();
    // Authored local artwork for physical card calibration; no network request.
    art={id:snapshot.item.id,version:0,image:{w:3,h:3,data:new Uint8Array([37,106,180,255,36,72,151,255,216,39,58,255,37,106,180,255,36,72,151,255,216,39,58,255,37,106,180,255,36,72,151,255,216,39,58,255])}};
   }else if(clusterArt){
    const needs=cluster.wantsArtwork(ps,snapshot,alignmentActive(),previewActive())===true;
    art=clusterArt.forTrack(needs?snapshot.item:null);
   }
   cluster.update(ps,snapshot,art,alignmentActive(),previewActive());
  }catch(e){if(clusterArt)clusterArt.clear();try{cluster.clear();}catch(e){}}
 }
 const change=()=>{if(hudAlignment&&!alignmentActive()){hudAlignment=false;hudDraft=null;}if(kombiPreview&&!previewActive())kombiPreview=false;if(shadeDraft&&!shadeActive())shadeDraft=null;refreshCluster();if(o.redraw)o.redraw();};
 const prefs=settings.createSettings({dir:o.dir,capabilities:o.capabilities||{},change:change,error:e=>{error='preferences-error';change();}});
 const media=session.createSession({openAudio:o.openAudio,nativePresentation:o.nativePresentation,prepareNext:o.prepareNext,takePrepared:o.takePrepared,cancelPrepared:o.cancelPrepared,videoQuality:()=>prefs.get('quality'),videoCache:()=>prefs.get('videoCacheFrames'),preferMuxed:()=>prefs.get('muxedTrial')==='on',change:change,log:log,autoplay:()=>prefs.get('autoplay')==='on'&&prefs.get('calm')!=='on',record:(v,p,kind,completed)=>{if(!v.localProbe&&prefs.get('historyOff')!=='on')try{lib.recordPlayback(v,p,Date.now(),kind,completed);}catch(e){error='library-save-error';change();}}});
 const controls=wheel.createWheel({owns:media.ownsAudioFocus,verify:media.verifyAudioFocus,identity:media.wheelIdentity,step:d=>media.step(d),pressFallbackMs:400,log:(c,l)=>log('WHEEL',c,l)});
 let videoDrawn=false;
 renderer=screen.createScreen({navigation:nav,language:()=>prefs.get('language'),record:o.record,dropImage:o.dropImage,search:search,searchQuery:searchQuery,clearSearchHistory:()=>{recent.clear();query='';change();},shutdown:powerOff,setting:change,option:option,setPreference:setPreference,beginHudEditor:beginHudEditor,endHudEditor:endHudEditor,hudPosition:hudPosition,shadePosition:shadePosition,endShadeEditor:endShadeEditor,clearLogs:()=>{routeEpoch++;routeBusy=false;journal.clear();change();},inspectAudio:inspectAudio,inspectSmartx:inspectSmartx,pcmReferenceTest:pcmReferenceTest,pcmReferenceConfirm:pcmReferenceConfirm,pcmReleaseTest:pcmReleaseTest,pcmCarlifeTest:typeof o.pcmCarlife==='function'?pcmCarlifeTest:undefined,resetSidebar:()=>{require('./settings-model').rows.sidebar.forEach(r=>prefs.set(r[0],'on'));change();},video:choose,audio:audio,selectQueued:id=>media.selectQueued(id),skip:d=>media.skip(d),toggleFavorite:toggleFavorite,togglePlaylist:togglePlaylist,drawVideo:(cv,r)=>{const drawn=media.drawVideo(cv,r);videoDrawn=videoDrawn||drawn;return drawn;},drawThumbnail:o.drawThumbnail,loadThumbnails:o.loadThumbnails});
 function list(){const d=lib.snapshot(),r=nav.current();
  if(r.route==='search')return results;
  if(r.route==='resume'||r.route==='history')return d.history;
  if(r.route==='music')return d.musicHistory;
  if(r.route==='library'){const saved=d.playlists.find(p=>p.id==='saved');return saved?saved.items:[];}
  if(r.route==='playlist'){const p=d.playlists.find(x=>x.id===r.id);return p?p.items:[];}
  if(r.route==='playlists')return d.playlists;
  if(r.route==='favorites')return d.favorites;
  if(r.route==='later')return d.later;
  if(r.route==='subscriptions')return d.subscriptions.map(v=>Object.assign({channel:true},v));
  return [];
 }
 function data(){return Object.assign(lib.snapshot(),{prefs:effectivePrefs(),capabilities:o.capabilities||{},googleAccount:o.googleAccount?o.googleAccount.view():null,query:query,searchHistory:prefs.get('historyOff')==='on'?[]:recent.entries(),hudAlignment:!!alignmentActive(),kombiPreview:!!previewActive(),items:list(),media:media.snapshot(),searchState:searchState,diagnostic:diagnostic,pcmReport:pcmReport,pcmBusy:pcmBusy,pcmReference:pcmReference,pcmRelease:pcmRelease,pcmCarlife,logs:journal.entries(),error:error||media.snapshot().error});}
 function cancelSearch(){searchEpoch++;if(spelling){spelling=false;if(typeof o.cancelSpell==='function')try{o.cancelSpell();}catch(e){}}if(searchRequest&&typeof searchRequest.cancel==='function')try{searchRequest.cancel();}catch(e){}searchRequest=null;}
 async function search(){
  if(closed||spelling||typeof o.spell!=='function')return false;
  const spellEpoch=searchEpoch,token={};spelling=token;let q;try{q=await o.spell('Pesquisar vídeos');}catch(e){if(!closed&&spellEpoch===searchEpoch){error='keyboard-unavailable';change();}return false;}finally{if(spelling===token)spelling=false;}
  if(closed||!visible||spellEpoch!==searchEpoch||typeof q!=='string'||!q.trim())return false;
  return searchQuery(q);
 }
 async function searchQuery(q){
  if(closed||typeof o.search!=='function')return false;
  q=String(q).trim().slice(0,120);if(!q)return false;
  cancelSearch();const token=searchEpoch;query=q;if(prefs.get('historyOff')!=='on')recent.add(q);results=[];searchState='loading';error=null;log('SEARCH','START','INFO');nav.open('search',{query:q});change();
  try{
   const h=o.search(q,()=>!closed&&token===searchEpoch,prefs.snapshot());searchRequest=h;
   const rows=await(h&&h.promise?h.promise:h);
   if(closed||token!==searchEpoch)return false;
   results=(Array.isArray(rows)?rows:[]).slice(0,100).filter(v=>v&&typeof v.id==='string'&&/^[A-Za-z0-9_-]{11}$/.test(v.id)&&v.title);searchState='ready';searchRequest=null;log('SEARCH','RESULTS_'+results.length,'INFO');change();return true;
  }catch(e){if(!closed&&token===searchEpoch){searchState='error';error='search-unavailable';searchRequest=null;log('SEARCH','UNAVAILABLE','ERROR');change();}return false;}
 }
 function setPreference(k,v){const ok=prefs.set(k,v);if(ok&&k==='historyOff'&&v==='on'){recent.clear();query='';change();}if(ok&&k==='backgroundStyle'&&prefs.get('theme')!=='carbon')prefs.set('theme','carbon');return ok;}
 async function inspectAudio(){
  if(closed||routeBusy||typeof o.inspectAudio!=='function')return false;
  routeBusy=true;const token=++routeEpoch;log('AUDIO_ROUTE','ROUTE_SCAN_START','INFO');
  try{const events=await o.inspectAudio();if(closed||token!==routeEpoch)return false;for(const e of events)log('AUDIO_ROUTE',e.code,e.level);return true;}
  catch(e){if(!closed&&token===routeEpoch)log('AUDIO_ROUTE','ROUTE_SCAN_FAILED','ERROR');return false;}
  finally{if(token===routeEpoch)routeBusy=false;}
 }
 async function inspectSmartx(){
  if(closed||!visible||pcmBusy||!o.capabilities||o.capabilities.pcmDiagnostics!==true||typeof o.inspectSmartx!=='function')return false;
  const token=++pcmEpoch,previous=pcmReport;pcmBusy=true;change();
  try{const report=await o.inspectSmartx();if(closed||token!==pcmEpoch)return false;pcmReport=require('./smartx-inventory').compare(report,previous);pcmReport.suite=require('./pcm-test-suite').assess(report,process);for(const k of ['format','continuity','privileges','catalog','source','front','local'])log('AUDIO_ROUTE','PCM_TEST_'+k.toUpperCase()+'_'+pcmReport.suite[k],'INFO');log('AUDIO_ROUTE',report.catalog==='READABLE'?'PCM_INVENTORY_OK':'PCM_INVENTORY_PARTIAL','INFO');log('AUDIO_ROUTE','PCM_ONLINE_'+report.online,'INFO');log('AUDIO_ROUTE','PCM_AM_'+report.phase,'INFO');log('AUDIO_ROUTE','PCM_LOCAL_'+report.local.phase+'_'+report.local.state,'INFO');for(const c of report.candidates||[])log('AUDIO_ROUTE','PCM_'+c.name+'_'+c.state,'INFO');return true;}
  catch(e){if(!closed&&token===pcmEpoch)log('AUDIO_ROUTE','PCM_INVENTORY_FAILED','ERROR');return false;}
  finally{if(token===pcmEpoch){pcmBusy=false;change();}}
 }
 async function pcmReferenceTest(){
  if(closed||!visible||pcmBusy||!o.capabilities||o.capabilities.pcmDiagnostics!==true||o.capabilities.audioProbe!==true)return false;
  const snapshot=media.snapshot();if(snapshot.state==='playing'||snapshot.state==='opening'){pcmReference='BUSY';log('AUDIO_ROUTE','PCM_REF_BUSY','INFO');change();return false;}
  const token=++pcmRefEpoch;pcmReference='STARTING';change();
  let ok=false;try{ok=await option('audioProbe');}catch(e){}
  if(closed||token!==pcmRefEpoch)return false;
  pcmReference=ok?'AWAITING_CONFIRMATION':'FAILED';log('AUDIO_ROUTE','PCM_REF_'+pcmReference,ok?'INFO':'ERROR');change();return ok;
 }
 function pcmReferenceConfirm(heard){
  if(closed||!visible||pcmReference!=='AWAITING_CONFIRMATION'||typeof heard!=='boolean')return false;
  pcmReference=heard?'HEARD':'NOT_HEARD';log('AUDIO_ROUTE','PCM_REF_'+pcmReference,'INFO');change();return true;
 }
 async function pcmCarlifeTest(){
  if(closed||!visible||pcmBusy||typeof o.pcmCarlife!=='function')return false;
  const idle=()=>{const s=media.snapshot();return s.state!=='playing'&&s.state!=='opening';};
  if(!idle()){pcmCarlife='APP_PLAYBACK_ACTIVE';change();return false;}
  const token=++pcmEpoch;pcmBusy=true;pcmCarlife='RUNNING';change();
  const allowed=()=>!closed&&visible&&token===pcmEpoch&&idle();
  try{const r=await o.pcmCarlife(allowed);if(token!==pcmEpoch)return false;pcmCarlife=r;log('AUDIO_ROUTE','CARLIFE_TEST_'+r,'INFO');return r==='PCM_SENT_CONFIRM_SOUND';}
  catch(e){if(token===pcmEpoch)pcmCarlife='TEST_FAILED';return false;}
  finally{if(token===pcmEpoch){pcmBusy=false;change();}}
 }
 async function pcmReleaseTest(){
  if(closed||!visible||pcmBusy||!o.capabilities||o.capabilities.pcmDiagnostics!==true||o.capabilities.audioProbe!==true||typeof o.inspectSmartx!=='function')return false;
  const epoch=++pcmEpoch;pcmBusy=true;pcmRelease={state:'RUNNING'};change();
  const allowed=()=>!closed&&visible&&epoch===pcmEpoch;
  const idle=()=>{const s=media.snapshot();return s.state!=='playing'&&s.state!=='opening'&&!s.item;};
  try{
   const r=await require('./pcm-release-test').run({allowed,idle,scan:o.inspectSmartx,delay:ms=>new Promise(resolve=>setTimeout(resolve,ms)),start:async()=>{
     if(!allowed()||!idle())return null;
     const ok=await option('audioProbe');const s=media.snapshot();
     return ok&&s.item&&s.item.localProbe===true&&s.item.id==='audiotest00'&&Number.isInteger(s.playbackId)?s.playbackId:null;
   },stopOwn:token=>media.stopOwnProbe(token)});
   if(!allowed())return false;
   pcmRelease=r;log('AUDIO_ROUTE','PCM_RELEASE_'+r.state,'INFO');log('AUDIO_ROUTE','PCM_CLEANUP_'+r.cleanup,'INFO');
   if(r.after)log('AUDIO_ROUTE','PCM_POST_SMARTX_'+r.after.smartx,'INFO');
   return true;
  }catch(e){if(allowed()){pcmRelease={state:'SCAN_FAILED'};log('AUDIO_ROUTE','PCM_RELEASE_SCAN_FAILED','ERROR');}return false;}
  finally{if(epoch===pcmEpoch){pcmBusy=false;change();}}
 }
 function option(k){
  if(k==='googleStatus')return true;
  if(k==='googleSignIn'||k==='googleSignOut'){if(closed||!visible||!o.googleAccount)return false;return k==='googleSignIn'?o.googleAccount.start():o.googleAccount.signOut();}
  if(k==='mguDiagnostics'&&typeof o.diagnostics==='function'&&!closed){const token=++diagnosticEpoch;diagnostic=prefs.get('language')==='pt-PT'?'A verificar':'Checking';change();
   return Promise.resolve().then(()=>o.diagnostics()).then(v=>{if(!closed&&token===diagnosticEpoch){diagnostic=String(v).slice(0,72);log('MGU',diagnostic,'INFO');change();}return true;},()=>{if(!closed&&token===diagnosticEpoch){diagnostic='?';log('MGU','DIAGNOSTIC_FAILED','ERROR');change();}return false;});}

  if(k==='kombiPreview'){
   if(!cluster||closed||!visible||!renderer.isKombiPreviewPage())return false;
   kombiPreview=!kombiPreview;change();return true;
  }
  if(k==='hudAlignment'){
   if(!cluster||closed||!visible||!renderer.isHudAlignmentPage())return false;
   hudAlignment=!hudAlignment;change();return true;
  }
  if(k==='clearMusicHistory'){lib.clearMusicHistory();change();return true;}if(k==='version')return true;if(k==='audioProbe'&&o.capabilities&&o.capabilities.audioProbe===true){const v={id:'audiotest00',title:prefs.get('language')==='pt-PT'?'Teste de som local':'Local sound test',localProbe:true,clusterProbe:!!cluster};error=null;return media.play([v],v.id,'audio',0);}return prefs.cycle(k);}
 function choose(v){
  if(closed||!v)return Promise.resolve(false);
  const r=nav.current();
  if(r.route==='playlists'){nav.open('playlist',{id:v.id});change();return Promise.resolve(true);}
  if(v.channel)return Promise.resolve(false);
  error=null;const d=lib.snapshot(),kind=r.route==='music'||prefs.get('audio')==='on'&&v.kind==='music'?'audio':'video';
  const p=(kind==='audio'?d.musicHistory:d.history).find(x=>x.id===v.id);
  const items=queueItems(v),pos=prefs.get('resume')==='on'&&p&&!p.completed?p.position:0;
  // Do not silently downgrade a requested video to audio: expose a separate audio action.
  return media.play(items,v.id,kind,pos).then(ok=>{if(!ok){error=media.snapshot().error||(kind==='video'?'native-video-unavailable':'audio-unavailable');change();}return ok;});
 }
 function queueItems(v){const r=nav.current(),d=lib.snapshot();if(r.route==='home'){const shelf=navigation.homeRows(d,prefs.snapshot()).find(s=>s.items.some(x=>x.id===v.id));return shelf?shelf.items:[v];}const rows=list();return rows.some(x=>x.id===v.id)?rows:[v];}
 function audio(v){const items=queueItems(v);error=null;const p=lib.snapshot().musicHistory.find(x=>x.id===v.id),pos=prefs.get('resume')==='on'&&p&&!p.completed?p.position:0;return media.play(items,v.id,'audio',pos).then(ok=>{if(!ok)error=media.snapshot().error||'audio-unavailable';change();return ok;});}
 function toggleFavorite(v){try{const b=lib.toggleVideo('favorites',v);change();return b;}catch(e){error='library-save-error';change();return false;}}
 function toggleLater(v){const b=lib.toggleVideo('later',v);change();return b;}
 function createPlaylist(id,name){lib.createPlaylist(id,name);change();}
 function togglePlaylist(id,v){try{const b=lib.togglePlaylist(id,v);change();return b;}catch(e){error='library-save-error';change();return false;}}
 function stopHudAlignment(){hudDraft=null;if(hudAlignment||kombiPreview){hudAlignment=false;kombiPreview=false;change();}}
 function hide(){hudDraft=null;hudAlignment=false;kombiPreview=false;visible=false;return media.hide();}
 function show(){if(!closed&&!closingPage){musicFocus.activate();clusterSuspended=false;visible=true;media.show();change();}}
 // OAP keeps the JS instance when only the RHMI page is closed.
 let closingPage;
 function powerOff(){
  if(closed)return Promise.resolve();
  if(closingPage)return closingPage;
  hudAlignment=false;kombiPreview=false;clusterSuspended=true;if(clusterArt)clusterArt.clear();if(cluster)try{cluster.clear();}catch(e){}
  visible=false;pcmEpoch++;pcmRefEpoch++;pcmBusy=false;pcmReport=null;pcmRelease=null;pcmReference='NOT_RUN';diagnosticEpoch++;routeEpoch++;routeBusy=false;diagnostic='';cancelSearch();controls.reset();error=null;searchState='idle';query=prefs.get('historyOff')==='on'?'':recent.entries()[0]||'';results=[];
  if(o.googleAccount)o.googleAccount.cancel();
  media.hideForClose();nav.reset();change();
  const stopped=media.stop('power');
  function closePage(){if(o.closePage)return o.closePage();}
  const page=Promise.resolve().then(closePage);
  const report=e=>{if(o.logError)o.logError(e);};
  const cleanup=Promise.resolve(stopped).catch(report).then(()=>musicFocus.release()).catch(report);
  closingPage=Promise.all([page.then(()=>true,e=>{report(e);return false;}),cleanup]).then(v=>{closingPage=null;if(!v[0]&&!closed){error='close-page-error';show();change();}return v[0];});
  return closingPage;
 }
 let shuttingDown;
 async function finishShutdown(){
  try{renderer.close();await media.shutdown();}
  finally{try{await musicFocus.release();}finally{if(o.close)await o.close();}}
 }
 function shutdown(){
  if(shuttingDown)return shuttingDown;
  closed=true;pcmEpoch++;pcmRefEpoch++;pcmBusy=false;pcmReport=null;pcmRelease=null;pcmReference='NOT_RUN';if(clusterArt)clusterArt.close();if(cluster)try{cluster.close();}catch(e){}
  if(o.googleAccount)o.googleAccount.cancel();
  cancelSearch();controls.reset();
  shuttingDown=Promise.resolve().then(finishShutdown);
  return shuttingDown;
 }
 function draw(cv){videoDrawn=false;try{return renderer.draw(cv,data());}finally{if(!videoDrawn)media.unpresentVideo();}}
 return {log:log,inspectAudio:inspectAudio,draw:draw,touch:(phase,x,y)=>renderer.touch(phase,x,y),hit:renderer.hit,activate:id=>{const a=renderer.activate(id);if(a)change();return a;},tap:(x,y)=>{const a=renderer.tap(x,y);if(a)change();return a;},move:d=>{renderer.move(d);change();},controller:(d,current)=>{const id=renderer.controller(d,current);if(id)change();return id;},confirm:()=>{const a=renderer.confirm();if(a)change();return a;},search:search,searchQuery:searchQuery,choose:choose,audio:audio,toggleFavorite:toggleFavorite,toggleLater:toggleLater,createPlaylist:createPlaylist,togglePlaylist:togglePlaylist,setPreference:setPreference,hide:hide,show:show,restoreVideo:media.restoreVideo,videoFocusLost:media.videoFocusLost,shutdown:shutdown,wheel:controls.event,resetWheel:controls.reset,refreshCluster:refreshCluster,stopHudAlignment:stopHudAlignment,data:data,powerOff:powerOff,visible:()=>visible,fullScreen:renderer.fullScreen};
}
module.exports={createApplication:createApplication};
