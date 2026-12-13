'use strict';
// A single geometry table drives drawing, touch and rotary selection.
const nav=require('./navigation'),theme=require('./m-theme'),i18n=require('./i18n');
const model=require('./settings-model'),carbon=require('./carbon-texture');
const version=require('./version'),positionEditor=require('./hud-position-editor'),manual=require('./user-manual'),progressBar=require('./m-progress'),palette=require('./media-palette');
const edition=require('./edition');
const W=1600,H=520;
const railKeys={home:'railHome',subscriptions:'railSubscriptions',music:'musicTab',library:'railLibrary',favorites:'railFavorites',resume:'railResume',history:'railHistory'};
const LOG_PAGE=6;
const clusterPages=[["Mostrar reprodução · DKOMBI","Playback display · Cluster",["clusterMediaDestination","kombiCover","kombiShade","kombiProgress","kombiPreview"]],["HUD · Conteúdo","HUD · Content",["hudCover","hudShade","hudTitle","hudArtist","hudProgress"]],["HUD · Posição e tamanho","HUD · Position and size",["hudMediaWidth","hudMediaHeight","hudMediaX","hudMediaY","hudMediaDiagonal","hudAlignment"]],["HUD · Apresentação","HUD · Presentation",["hudMediaVisibility","hudMediaText","hudShadeTransparency"]],["DKOMBI · Sombra da capa","Cluster · Artwork shade",["kombiShadeTransparency","kombiShadeWidth","kombiShadeHeight","kombiShadeX","kombiShadeY","kombiShadeDiagonal"]],["Pré-visualização na app","In-app preview",[]]];
const descriptions={
 tubehausAdvanced:['Motor, qualidade, buffer e cache','Engine, quality, buffer and cache'],playbackTests:['Opções experimentais de reprodução','Experimental playback options'],
 display:['Escolhe o tema, o fundo e a letra','Choose the theme, background and text size'],
 sidebar:['Mostra ou oculta cada botão','Show or hide each shortcut'],
 logs:['Consulta e limpa o registo técnico','View and clear technical log'],
 language:['Personaliza o idioma e a região','Choose your language and region'],
 player:['Controla a reprodução e onde retomas','Control playback and where to resume'],
 music:['Ajusta o modo de reprodução de música','Adjust how music plays'],
 focus:['Escolhe o que aparece na interface','Choose what appears in the interface'],
 home:['Página inicial, feeds e filtros','Home, feeds and filters'],
 quality:['Resolução e cache de vídeo','Resolution and video cache'],
 music:['Áudio e histórico musical','Audio and music history'],
 google:['Conta e autenticação','Account and sign-in'],
 data:['Controla o registo do histórico','Control playback history'],
 clusterMedia:['Conteúdo e sombra DKOMBI','Cluster content and artwork shade'],hudSettings:['Conteúdo, posição e apresentação','Content, position and display'],
 about:['Consulta a versão e testa o som','Check the version and test sound']
};
const timeline=require('./progress-overlay-v17');
const settingsKeys=new Set(['sabrTransport','fullscreenBarTransparency','googleStatus','googleSignIn','googleSignOut','theme','backgroundStyle','font','logo','musicTab','language','region','autoplay','resume','streamEngine','pcmProgressive','oapProgressive','audioTransport','muxedTrial','audio','hideThumbs','hideWatched','quality','homeOff','calm','homeResume','homeFavorites','homeLater','homeRecommendations','homeSubscriptions','historyOff','audioProbe','mguDiagnostics','userManual','clearMusicHistory','mediaPalette','videoCacheFrames']);
model.rows.clusterMedia.concat(model.rows.sidebar,model.rows.tubehausAdvanced,model.rows.playbackTests).forEach(r=>settingsKeys.add(r[0]));
const valueLabels={
 auto:['Automático','Automatic'],bube:['Motor Bube','Bube engine'],'tubehaus-direct':['Motor TubeHaus direto','TubeHaus direct engine'],'tubehaus-server':['Servidor TubeHaus externo','External TubeHaus server'],
 kombi:['Só DKOMBI','Cluster only'],hud:['Só HUD','HUD only'],both:['DKOMBI e HUD','Cluster and HUD'],
 carbon:['Carbono','Carbon'],dark:['Escuro','Dark'],light:['Claro','Light'],midnight:['Midnight Blue','Midnight Blue'],graphite:['Grafite','Graphite'],motorsport:['Motorsport','Motorsport'],
 normal:['Normal','Normal'],large:['Grande','Large'],on:['Ativo','On'],off:['Inativo','Off'],
 'pt-PT':['Português (Portugal)','Português (Portugal)'],en:['English','English'],es:['Español','Español'],
 fr:['Français','Français'],de:['Deutsch','Deutsch'],it:['Italiano','Italiano'],nl:['Nederlands','Nederlands'],pl:['Polski','Polski']
};
// App Kit ID7 logical content: y=38..520. Keep drawing and hit targets in the same space.
function createScreen(o){
 const n=o.navigation,language=o.language||(()=> 'pt-PT'),texture=carbon.create(o.record,o.dropImage);
 let top=38,bottom=H;
 const pageY=y=>top+Math.round(y*(bottom-top)/600);
 const shadeEditor=require('./kombi-shade-editor');let shadeReturn=false,shadeEditing=false,shadeAnchor=null;
 function isShadeEditor(){return shadeEditing&&!searchMenu&&n.current().route==='settings'&&category==='clusterMedia'&&settingsPage===4;}
 function closeShadeEditor(){shadeEditing=false;shadeAnchor=null;if(o.endShadeEditor)o.endShadeEditor();}
 function shadeView(){return shadeEditor.viewport({x:280,y:pageY(154),w:760,h:pageY(522)-pageY(154)},true);}
 let statsMenu=false,engineMenu=false,tubehausDetailMenu=false;let targets=[],focusId='search',expanded=false,mediaId=null,fullIntent=null,category=null,settingsPage=0,settingsRootPage=0,manualPage=null,paletteMenu=false,wallPage=0,backgroundMenu=false,clusterFocus=null,searchMenu=false,recentPage=0,gridData=null,gridRoute=null,homePage=0,returnFocus=null,gridPending=false,hudEditor=false,dragAnchor=null;
 function closeHudEditor(){hudEditor=false;dragAnchor=null;if(o.endHudEditor)o.endHudEditor();}
 function isClusterMenu(){return category==='clusterMedia'||category==='hudSettings';}
 function clusterSequence(){return category==='hudSettings'?[1,2,3,5]:[0,4,5];}
 function moveClusterPage(index){if(shadeEditing)closeShadeEditor();if(index!==4)shadeReturn=false;if(hudEditor)closeHudEditor();settingsPage=index;clusterFocus=clusterPages[index][2].length?'option-'+clusterPages[index][2][0]:'settings-prev';focusId=clusterFocus;}
 function leaveSettings(){if(tubehausDetailMenu){tubehausDetailMenu=false;focusId=clusterFocus='logs-tubehaus-detail';return;}if(statsMenu){statsMenu=false;focusId=clusterFocus='option-sabrStats';return;}if(engineMenu){engineMenu=false;focusId=clusterFocus='option-streamEngine';return;}if(shadeEditing){closeShadeEditor();focusId=clusterFocus='kombi-shade-editor';return;}if(hudEditor){closeHudEditor();focusId='hud-position-open';return;}if(searchMenu){searchMenu=false;focusId='search';return;}if(manualPage!==null){manualPage=null;focusId=clusterFocus='option-userManual';return;}if(paletteMenu){paletteMenu=false;focusId=clusterFocus='option-mediaPalette';return;}if(category==='clusterMedia'&&settingsPage===4&&shadeReturn){const fromRoot=shadeReturn==='root';shadeReturn=false;if(fromRoot){category=null;settingsPage=0;focusId=clusterFocus='dkombi-shade-direct';}else{moveClusterPage(0);focusId=clusterFocus='kombi-shade-open';}return;}if(isClusterMenu()){const parent=category;category=null;settingsPage=0;focusId=clusterFocus='settings-'+parent;return;}if(backgroundMenu){backgroundMenu=false;focusId='option-backgroundStyle';return;}if(model.playbackChildren.includes(category)){const child=category;category='player';settingsPage=0;focusId=clusterFocus='settings-'+child;return;}if(category){const parent=category;category=null;settingsPage=0;focusId=clusterFocus='settings-'+parent;return;}n.back();}
 function playing(data){const m=data&&data.media;return m&&m.kind==='video'&&(m.state==='playing'||(m.state==='opening'&&m.phase))&&m.item&&typeof m.item.id==='string'&&typeof o.drawVideo==='function';}
 const timelineState=timeline.create(o.now);
 function toggleVideo(){if(!mediaId)return false;expanded=!expanded;if(expanded)timelineState.show();else timelineState.hide();fullIntent=expanded?{id:mediaId,selectionId:gridData&&gridData.media&&gridData.media.selectionId}:null;focusId='video-window';return true;}
 function isKombiPreviewPage(){return n.current().route==='settings'&&category==='clusterMedia'&&(settingsPage===0||settingsPage===4);}
 function isHudAlignmentPage(){return !searchMenu&&n.current().route==='settings'&&category==='hudSettings'&&settingsPage===2;}
 function editorView(){return positionEditor.viewport({x:280,y:pageY(154),w:760,h:pageY(522)-pageY(154)});}
 function editorTouch(phase,x,y){if(isShadeEditor()&&gridData&&o.shadePosition){const v=shadeView();if(phase===1){shadeAnchor=shadeEditor.begin(gridData.prefs,v,x,y);return !!shadeAnchor;}if(!shadeAnchor)return false;const p=shadeEditor.drag(gridData.prefs,v,shadeAnchor,x,y);if(phase===3)shadeAnchor=null;o.shadePosition(p,phase===3);return true;}if(!hudEditor||!isHudAlignmentPage()||!gridData||!gridData.hudAlignment||!o.hudPosition){dragAnchor=null;return false;}const v=editorView();if(phase===1){dragAnchor=positionEditor.begin(gridData.prefs,v,x,y);return !!dragAnchor;}if(!dragAnchor)return false;const p=positionEditor.drag(gridData.prefs,v,dragAnchor,x,y);if(phase===3)dragAnchor=null;o.hudPosition(p,phase===3);return true;}
 function fullScreen(){return expanded;}
 // North/south are absolute fit/fill commands, not repeated toggles. Keep
 // the normal foreground/controller path and persist the same touch preference.
 function fullscreenSeek(step){if(!expanded||!gridData||!playing(gridData)||!Number.isInteger(step)||step===0||Math.abs(step)>64)return false;if(o.seekVideo){o.seekVideo(step*5);timelineState.show();}focusId='video-window';return true;}
 function fullscreenTilt(step){if(!expanded||!gridData||!playing(gridData)||!['N','S'].includes(step))return false;const v=step==='N'?'on':'off';if(o.setPreference&&gridData.prefs.fullscreenZoom!==v)o.setPreference('fullscreenZoom',v);focusId='video-window';return true;}
 const pt=()=>language()==='pt-PT',t=k=>i18n.t(language(),k);
 function title(k){return k==='music'?(pt()?'Música':'Music'):k==='resume'?(pt()?'Retomar':'Resume'):t(k);}
 function usable(r,data){return settingsKeys.has(r[0])&&model.available(r[0],data.capabilities);}
 function optionValue(k,prefs){
  if(k==='backgroundStyle'){
   const v=carbon.styles.find(v=>v[0]===prefs.backgroundStyle);
   return v?v[1]:'';
  }
  const v=prefs[k];
  if(['kombiShadeX','kombiShadeY','kombiShadeDiagonal'].includes(k)){const r=shadeEditor.rect(prefs);return k==='kombiShadeDiagonal'?r.x+' / '+r.y+' px':(k==='kombiShadeX'?r.x:r.y)+' px';}
  if(k==='audioTransport')return v==='ffmpeg'?'Bube FFmpeg / OAP':v==='python'?'Python HTTPS':'Node.js HTTPS';
  if(k==='videoCacheFrames')return v+' frames · '+(pt()?'próxima faixa':'next track');
  if(k==='tubehausMaxQuality'&&Number(v)>720)return v+'p · '+(pt()?'limite atual 720p':'current cap 720p');
  if(k==='tubehausMaxQuality'||k==='tubehausStartupQuality')return v==='auto'?(k==='tubehausMaxQuality'?(pt()?'Máxima compatível':'Highest compatible'):(pt()?'Automática':'Automatic')):v+'p';
  if(k==='sabrStartupSeconds')return v+' s';if(k==='sabrDiskMB')return v+' MiB';if(k==='tubehausCodec')return ({h264:'H.264',vp9:'VP9',av1:'AV1'})[v]||(pt()?'Automático':'Auto');
  if(k==='quality')return v==='auto'?(pt()?'Máxima disponível':'Highest available'):v+'p';
  if(k==='hudMediaWidth'||k==='hudMediaHeight')return v==='auto'?(pt()?'Herdado ('+prefs.hudMediaSize+')':'Inherited ('+prefs.hudMediaSize+')'):v;
  if(k==='hudMediaText')return ({normal:pt()?'Normal':'Normal',large:pt()?'Grande':'Large',extra:pt()?'Muito grande':'Extra large'})[v]||v;
  if(k==='hudMediaVisibility')return v==='always'?(pt()?'Sempre visível':'Always visible'):v+' s';
  if(k==='hudMediaX'||k==='hudMediaY'||k==='hudMediaDiagonal'){
   const r=positionEditor.rect(prefs);
   return k==='hudMediaDiagonal'?r.x+' / '+r.y+' px':(k==='hudMediaX'?r.x:r.y)+' px';
  }
  return valueLabels[v]?valueLabels[v][pt()?0:1]:v||'';
 }
 function layout(data){
  const cur=n.current(),out=[];
  function add(id,x,y,w,h,label,icon,action,active,detail){out.push({id:id,x:x,y:pageY(y),w:w,h:pageY(y+h)-pageY(y),label:label,icon:icon,action:action,active:!!active,detail:detail});}
  const queue=data.media&&data.media.queue,canSkip=playing(data)&&typeof o.skip==='function'&&queue&&queue.length>1;
  function controls(x,y,w){if(!canSkip)return;const half=Math.floor((w-12)/2);if(queue.index>0)add('track-previous',x,y,half,48,pt()?'Anterior':'Previous','back',()=>o.skip(-1));if(queue.index+1<queue.length)add('track-next',x+half+12,y,half,48,pt()?'Seguinte':'Next','next',()=>o.skip(1));}
  if(expanded&&playing(data)){add('video-window',0,0,W,600,'','',toggleVideo,true);return out;}
  const railPrefs=model.values(data.prefs);
  const recent=Array.isArray(data.searchHistory)?data.searchHistory.slice(0,30):[];
  add('search',424,12,790,50,pt()?'Pesquisar':'Search','search',()=>{if(shadeEditing)closeShadeEditor();if(hudEditor)closeHudEditor();searchMenu=false;o.search();});
  add('search-history',1220,12,104,50,'','history',()=>{if(shadeEditing)closeShadeEditor();if(hudEditor)closeHudEditor();searchMenu=true;recentPage=0;focusId=recent.length?'recent-0':'search-new';});
  add('back',1360,12,105,50,'','back',()=>leaveSettings());
  add('power',1480,12,105,50,'','power',()=>o.shutdown());
  const rail=nav.rail.filter(k=>k==='settings'||railPrefs[railKeys[k]]!=='off'),railLimit=Math.min(600,Math.floor((bottom-top)*600/Math.max(1,bottom-top))),railStep=Math.min(70,Math.floor((railLimit-80)/Math.max(1,rail.length)));rail.forEach((k,i)=>add('rail-'+k,16,80+i*railStep,200,Math.min(railLimit-(80+i*railStep),Math.max(28,railStep-6)),title(k),k,()=>{if(shadeEditing)closeShadeEditor();if(hudEditor)closeHudEditor();searchMenu=false;backgroundMenu=false;paletteMenu=false;engineMenu=false;statsMenu=false;tubehausDetailMenu=false;manualPage=null;category=null;settingsPage=0;settingsRootPage=0;homePage=0;n.open(k);},cur.route===k));
  if(searchMenu){
   const pages=Math.max(1,Math.ceil(recent.length/6));recentPage=Math.min(recentPage,pages-1);
   add('search-new',246,150,1320,51,pt()?'Nova pesquisa':'New search','search',()=>{searchMenu=false;o.search();});
   recent.slice(recentPage*6,recentPage*6+6).forEach((q,i)=>add('recent-'+(recentPage*6+i),246,210+i*49,1320,43,q,'history',()=>{searchMenu=false;if(o.searchQuery)o.searchQuery(q);}));
   if(recentPage>0)add('recent-prev',246,530,320,48,t('previous'),'back',()=>{recentPage--;focusId='recent-'+recentPage*6;});
   if(recent.length)add('recent-clear',620,530,360,48,pt()?'Limpar pesquisas':'Clear searches','',()=>{recentPage=0;if(o.clearSearchHistory)o.clearSearchHistory();focusId='search-new';});
   if(recentPage+1<pages)add('recent-next',1230,530,336,48,t('next'),'next',()=>{recentPage++;focusId='recent-'+recentPage*6;});
   return out;
  }
  if(cur.route==='library')add('library-playlists',1230,85,336,48,t('playlists'),'library',()=>n.open('playlists'));
  if(cur.route==='settings'){
   if(isClusterMenu()&&!(data.capabilities&&data.capabilities.clusterMedia===true)){category=null;settingsPage=0;clusterFocus=null;}
   if(category==='about'&&manualPage!==null){
    const pages=pt()?manual.pt:manual.en;
    if(manualPage>0)add('manual-prev',246,530,320,48,t('previous'),'back',()=>manualPage--);
    if(manualPage+1<pages.length)add('manual-next',1230,530,336,48,t('next'),'next',()=>manualPage++);
    add('manual-close',680,530,440,48,pt()?'Voltar a Sobre':'Back to About','',()=>{manualPage=null;focusId=clusterFocus='option-userManual';});return out;
   }
   if(!category){
    if(data.capabilities&&data.capabilities.clusterMedia===true)add('dkombi-shade-direct',1070,80,496,48,pt()?'DKOMBI · Ajustar sombra':'Cluster · Adjust shade','',()=>{category='clusterMedia';moveClusterPage(4);shadeReturn='root';});
    const available=(data.categories||model.categories).filter(r=>r[0]==='about'||r[0]==='logs'||(model.rows[r[0]==='hudSettings'?'clusterMedia':r[0]]||[]).some(row=>usable(row,data)));
    const order=['display','player','clusterMedia','hudSettings','sidebar','home','language','google','data','logs','about'];
    const ordered=available.filter(r=>order.includes(r[0])).sort((a,b)=>order.indexOf(a[0])-order.indexOf(b[0]));
    ordered.forEach((r,i)=>add('settings-'+r[0],246+i%4*330,150+Math.floor(i/4)*103,316,91,pt()?r[1]:r[2],'',()=>{category=r[0];settingsPage=0;focusId=clusterFocus=category==='about'?'option-userManual':null;if(isClusterMenu())moveClusterPage(clusterSequence()[0]);if(o.setting)o.setting(r[0]);},false,(descriptions[r[0]]||['',''])[pt()?0:1]));
   }
   else if(category==='logs'){
    if(tubehausDetailMenu){add('logs-tubehaus-close',946,536,620,48,pt()?'Voltar':'Back','back',()=>{tubehausDetailMenu=false;focusId=clusterFocus='logs-tubehaus-detail';});return out;}
    if(data.tubehausDetail)add('logs-tubehaus-detail',582,536,632,48,pt()?'Motivo TubeHaus':'TubeHaus reason','',()=>{tubehausDetailMenu=true;focusId=clusterFocus='logs-tubehaus-close';});
    const entries=Array.isArray(data.logs)?data.logs:[],pages=Math.max(1,Math.ceil(entries.length/LOG_PAGE));settingsPage=Math.min(settingsPage,pages-1);
    if(typeof o.inspectAudio==='function'&&data.capabilities&&data.capabilities.audioRoutes===true)add('logs-audio-routes',770,149,444,50,pt()?'Diagnóstico áudio':'Audio diagnostics','',()=>{o.inspectAudio();settingsPage=0;});
    add('logs-clear',1230,149,336,50,pt()?'Limpar log':'Clear log','',()=>{if(o.clearLogs)o.clearLogs();settingsPage=0;focusId='logs-clear';});
    if(settingsPage>0)add('logs-prev',246,536,320,48,t('previous'),'back',()=>settingsPage--);
    if(settingsPage+1<pages)add('logs-next',1230,536,336,48,t('next'),'next',()=>settingsPage++);
   }else if(statsMenu){
    const p=data.media&&data.media.progress||{},prefs=model.values(data.prefs),unknown=pt()?'Não medido':'Not measured',cache=p.cache||{},status=[
     [pt()?'Motor selecionado':'Selected engine',valueLabels[prefs.streamEngine]?valueLabels[prefs.streamEngine][pt()?0:1]:prefs.streamEngine],
     [pt()?'Transporte SABR':'SABR transport',prefs.sabrTransport==='on'?(pt()?'Ligado':'On'):(pt()?'Desligado':'Off')],
     [pt()?'Velocidade de áudio':'Audio transfer rate',Number.isFinite(p.bytesPerSecond)?Math.round(p.bytesPerSecond/1024)+' KB/s':unknown],
     [pt()?'Resolução do controlador':'Controller resolution',Number.isFinite(p.quality)?p.quality+'p':unknown],
     [pt()?'Buffer atual':'Current buffer',Number.isFinite(cache.loaded)&&Number.isFinite(cache.capacity)?cache.loaded+' / '+cache.capacity+(cache.kind==='audio'?' s':''):unknown],
     [pt()?'Codec / frames perdidos / ressincronizações':'Codec / dropped frames / resyncs',unknown]];
    status.forEach((v,i)=>add('stats-'+i,246,150+i*54,1320,48,v[0]+'  ·  '+v[1],'',()=>{}));
    add('stats-logs',246,490,620,48,pt()?'Abrir logs técnicos':'Open technical logs','',()=>{statsMenu=false;category='logs';settingsPage=0;});
    add('stats-close',946,490,620,48,pt()?'Voltar':'Back','back',()=>{statsMenu=false;focusId=clusterFocus='option-sabrStats';});
   }else if(engineMenu){
    const prefs=model.values(data.prefs),modes=require('./stream-engine-mode').modes;
    modes.forEach((v,i)=>add('engine-'+v,246,88+i*48,1320,44,valueLabels[v][pt()?0:1],'',()=>{if(o.setPreference)o.setPreference('streamEngine',v);},prefs.streamEngine===v));
    if(prefs.streamEngine==='tubehaus-server'){
     add('engine-server-address',246,285,820,48,prefs.tubehausServer|| (pt()?'Endereço HTTPS do servidor':'Server HTTPS address'),'',()=>{if(o.option)o.option('tubehausServer');});
     add('engine-server-test',1080,285,486,48,data.tubehausServerStatus==='ok'?(pt()?'Ligação OK':'Connected'):data.tubehausServerStatus==='testing'?(pt()?'A testar…':'Testing…'):data.tubehausServerStatus==='error'?(pt()?'Falhou — testar novamente':'Failed — retry'):(pt()?'Testar ligação':'Test connection'),'',()=>{if(o.option)o.option('tubehausServerTest');});
     const account=data.tubehausAccount||{},label=account.state==='connected'?(pt()?'Terminar sessão local':'Local sign out'):account.state==='waiting'?(pt()?'Confirmar sessão · código ':'Confirm sign-in · code ')+account.code:(pt()?'Autenticar no servidor':'Sign in to server');
     add('engine-server-auth',246,337,1320,48,label,'',()=>{if(o.option)o.option('tubehausServerAuth');},false,account.state==='waiting'?(pt()?'No telemóvel: ':'On phone: ')+account.url:undefined);
    }
    if(prefs.streamEngine==='tubehaus-direct'||prefs.streamEngine==='tubehaus-server')add('engine-sabr',246,prefs.streamEngine==='tubehaus-server'?389:285,1320,48,(pt()?'Transporte SABR (experimental): ':'SABR transport (experimental): ')+(prefs.sabrTransport==='on'?(pt()?'Ligado':'On'):(pt()?'Desligado':'Off')),'',()=>{if(o.setPreference)o.setPreference('sabrTransport',prefs.sabrTransport==='on'?'off':'on');});
    add('engine-close',680,446,440,44,pt()?'Voltar':'Back','back',()=>{engineMenu=false;focusId=clusterFocus='option-streamEngine';});
   }else if(paletteMenu){
    const prefs=model.values(data.prefs),keys=['progressColor','bufferColor','mediaTextColor'];keys.forEach((key,row)=>{const vals=key==='mediaTextColor'?palette.keys:['M'].concat(palette.keys);vals.forEach((v,i)=>add('palette-'+key+'-'+v,246+i*120,195+row*112,112,65,palette.label(v,pt()),'',()=>{if(o.setPreference)o.setPreference(key,v);},prefs[key]===v));});
    add('palette-close',680,530,440,48,pt()?'Voltar':'Back','back',()=>{paletteMenu=false;focusId=clusterFocus='option-mediaPalette';});
   }else if(backgroundMenu){
    const prefs=model.values(data.prefs),styles=carbon.styles.filter(v=>v[0]!=='m-dashboard'||carbon.hasPhoto()),pages=Math.ceil(styles.length/6);wallPage=Math.min(wallPage,pages-1);
    styles.slice(wallPage*6,wallPage*6+6).forEach((v,i)=>add('background-'+v[0],246+i%3*444,154+Math.floor(i/3)*175,428,160,v[1],'',()=>{if(o.setPreference)o.setPreference('backgroundStyle',v[0]);},prefs.backgroundStyle===v[0]));
    if(wallPage>0)add('wall-prev',246,530,320,48,t('previous'),'back',()=>wallPage--);if(wallPage+1<pages)add('wall-next',1230,530,336,48,t('next'),'next',()=>wallPage++);
   }else{
    const rows=(model.rows[category==='hudSettings'?'clusterMedia':category]||[]).filter(r=>usable(r,data)),prefs=model.values(data.prefs);
    const cluster=isClusterMenu(),sequence=cluster?clusterSequence():null,pages=cluster?sequence.length:Math.max(1,Math.ceil(rows.length/5));
    if(cluster){if(!sequence.includes(settingsPage))moveClusterPage(sequence[0]);}else settingsPage=Math.min(settingsPage,pages-1);
    if(cluster&&settingsPage===4&&shadeEditing){const v=shadeView();out.push({id:'shade-position-canvas',x:Math.round(v.x),y:Math.round(v.y),w:Math.round(v.w),h:Math.round(v.h),label:'',action:()=>{}});const nudge=(dx,dy)=>{const r=shadeEditor.rect(gridData.prefs);if(o.shadePosition)o.shadePosition(shadeEditor.coordinates(gridData.prefs,r.x+dx,r.y+dy),true);};add('shade-up',1190,230,110,52,'↑','',()=>nudge(0,-1));add('shade-left',1072,286,110,52,'←','',()=>nudge(-1,0));add('shade-right',1308,286,110,52,'→','',()=>nudge(1,0));add('shade-down',1190,342,110,52,'↓','',()=>nudge(0,1));const zoom=step=>{if(o.shadePosition)o.shadePosition(shadeEditor.resize(gridData.prefs,step),true);};add('shade-zoom-out',1072,405,155,48,'- Zoom','',()=>zoom(-1));add('shade-zoom-in',1260,405,155,48,'+ Zoom','',()=>zoom(1));add('shade-close',1100,480,350,55,pt()?'Guardar e sair':'Save and close','back',()=>{closeShadeEditor();focusId=clusterFocus='kombi-shade-editor';});return out;}
    if(cluster&&settingsPage===2&&hudEditor){const v=editorView();out.push({id:'hud-position-canvas',x:Math.round(v.x),y:Math.round(v.y),w:Math.round(v.w),h:Math.round(v.h),label:'',action:()=>{}});const nudge=(dx,dy)=>{const r=positionEditor.rect(gridData.prefs);if(o.hudPosition)o.hudPosition(positionEditor.coordinates(gridData.prefs,r.x+dx,r.y+dy),true);};add('hud-position-up',1190,230,110,52,'↑','',()=>nudge(0,-1));add('hud-position-left',1072,286,110,52,'←','',()=>nudge(-1,0));add('hud-position-right',1308,286,110,52,'→','',()=>nudge(1,0));add('hud-position-down',1190,342,110,52,'↓','',()=>nudge(0,1));const zoom=step=>{if(o.hudPosition)o.hudPosition(positionEditor.resize(gridData.prefs,step),true);};add('hud-zoom-out',1072,405,155,48,'- Zoom','',()=>zoom(-1));add('hud-zoom-in',1260,405,155,48,'+ Zoom','',()=>zoom(1));add('hud-position-close',1100,480,350,55,pt()?'Guardar e sair':'Save and close','back',()=>{closeHudEditor();focusId='hud-position-open';});return out;}
     const pageRows=cluster?clusterPages[settingsPage][2].map(key=>rows.find(r=>r[0]===key)).filter(Boolean):rows.slice(settingsPage*5,settingsPage*5+5);
    pageRows.forEach((r,i)=>{
     const account=data.googleAccount||{};
     const accountLabels={unconfigured:pt()?'Configuração OAuth necessária':'OAuth configuration required','signed-out':pt()?'Sem sessão':'Signed out',requesting:pt()?'A solicitar código':'Requesting code',waiting:pt()?'Autorizar no telemóvel':'Authorize on phone',connected:account.channel||(pt()?'Conta ligada':'Connected'),expired:pt()?'Código expirado':'Code expired',denied:pt()?'Autorização recusada':'Authorization denied',error:pt()?'Erro de autenticação':'Authentication error','account-error':pt()?'Acesso API não confirmado':'API access unverified','revoke-error':pt()?'Sessão local limpa; revogação por confirmar':'Local sign-out; revocation unverified'};
     const value=r[0]==='sabrPlayerInfo'?(data.sabrPlayerReady?'1.0 · OK':'1.0 · '+(pt()?'Instalar':'Install')):r[0]==='sabrStats'?(data.sabrStats|| (pt()?'Abrir':'Open')):r[0]==='sabrClearCache'||r[0]==='sabrReset'?(pt()?'Executar':'Run'):r[0]==='googleStatus'?(accountLabels[account.state]||''):r[0]==='googleSignIn'?(account.state==='unconfigured'?(pt()?'Não configurado':'Not configured'):''):r[0]==='mguDiagnostics'?(data.diagnostic|| (pt()?'Verificar':'Check')):r[0]==='audioProbe'?(pt()?'Reproduzir':'Play'):(r[0]==='userManual'||r[0]==='mediaPalette')?(pt()?'Abrir':'Open'):r[0]==='kombiPreview'?(data.kombiPreview?(pt()?'Ocultar exemplo':'Hide sample'):(pt()?'Mostrar exemplo':'Show sample')):r[0]==='hudAlignment'?(data.hudAlignment?(pt()?'Desligar imagem':'Turn image off'):(pt()?'Mostrar (carro parado)':'Show (parked)')):optionValue(r[0],prefs);
     const stepper=cluster&&/^(kombiShade(?:Transparency|Width|Height|X|Y|Diagonal)|hudMedia(?:Width|Height|X|Y|Diagonal|Text|Visibility)|hudShadeTransparency)$/.test(r[0]);
     const compact=cluster&&(settingsPage===2||settingsPage===4),yy=(category==='about'?242:154)+i*(compact?59:73),hh=compact?53:62;
     if(stepper){
      const step=dir=>{
       if(!o.setPreference)return;
       const key=r[0];
       if(/^(hudMedia|kombiShade)(?:X|Y|Diagonal)$/.test(key)){o.setPreference(key,dir>0?'step+':'step-');return;}
       const opts=r[3],current=prefs[key];let at=opts.indexOf(current);
       if(current==='auto'&&key.startsWith('hudMedia'))at=opts.indexOf(prefs.hudMediaSize);
       const delta=/^kombiShade(?:Width|Height)$/.test(key)?5:1;
       const next=opts[Math.max(opts[0]==='auto'?1:0,Math.min(opts.length-1,at+dir*delta))];
       if(next!==undefined&&next!==current)o.setPreference(key,next);
      };
      add('option-'+r[0],246,yy,750,hh,pt()?r[1]:r[2],'',()=>{},false,value);
      out[out.length-1].stepper=true;
      add('step-minus-'+r[0],1010,yy,110,hh,'-','',()=>step(-1));
      add('step-plus-'+r[0],1440,yy,126,hh,'+','',()=>step(1));
      return;
     }
     add('option-'+r[0],246,yy,1320,hh,pt()?r[1]:r[2],r[0]==='audioProbe'?'music':'',()=>{if(r[0]==='sabrStats'){statsMenu=true;focusId=clusterFocus='stats-close';}else if(r[0]==='streamEngine'){engineMenu=true;focusId=clusterFocus='engine-'+prefs.streamEngine;}else if(r[0]==='userManual'){manualPage=0;focusId=clusterFocus='manual-next';}else if(r[0]==='mediaPalette'){paletteMenu=true;focusId=clusterFocus='palette-progressColor-M';}else if(r[0]==='backgroundStyle'){backgroundMenu=true;wallPage=0;focusId='background-'+prefs.backgroundStyle;}else if(o.option)o.option(r[0]);},false,value);
    });
    if(category==='player'&&settingsPage===pages-1){const children=model.playbackChildren.map(k=>model.categories.find(r=>r[0]===k)).filter(r=>r&&(model.rows[r[0]]||[]).some(row=>usable(row,data)));children.forEach((r,i)=>add('settings-'+r[0],246+i*330,Math.max(450,154+pageRows.length*73),316,78,pt()?r[1]:r[2],'',()=>{category=r[0];settingsPage=0;focusId=clusterFocus=null;if(o.setting)o.setting(r[0]);},false,(descriptions[r[0]]||['',''])[pt()?0:1]));}
    if(cluster&&settingsPage===0)add('kombi-shade-open',246,530,354,48,pt()?'Ajustar sombra DKOMBI':'Adjust cluster shade','',()=>{shadeReturn=true;moveClusterPage(4);});
    if(cluster&&settingsPage===4)add('kombi-shade-editor',576,530,322,48,pt()?'Editor visual':'Visual editor','',()=>{shadeEditing=true;shadeAnchor=null;focusId=clusterFocus='shade-close';});
    if(cluster&&settingsPage===4)add('kombi-shade-sample',910,530,300,48,data.kombiPreview?(pt()?'Ocultar exemplo DKOMBI':'Hide cluster sample'):(pt()?'Mostrar exemplo DKOMBI':'Show cluster sample'),'',()=>{if(o.option)o.option('kombiPreview');});
    if(cluster&&settingsPage===2)add('hud-position-open',610,530,600,48,pt()?'Editor visual de posição':'Visual position editor','',()=>{hudEditor=true;dragAnchor=null;if(o.beginHudEditor)o.beginHudEditor();clusterFocus=focusId='hud-position-close';});
     if(cluster?sequence.indexOf(settingsPage)>0:settingsPage>0)add('settings-prev',246,530,320,48,t('previous'),'back',()=>{if(cluster)moveClusterPage(sequence[sequence.indexOf(settingsPage)-1]);else settingsPage--;});
    if((cluster?sequence.indexOf(settingsPage):settingsPage)+1<pages)add('settings-next',1230,530,336,48,t('next'),'next',()=>{if(cluster)moveClusterPage(sequence[sequence.indexOf(settingsPage)+1]);else settingsPage++;});
    if(category==='sidebar'&&settingsPage===pages-1)add('sidebar-reset',246,154+pageRows.length*73,1320,62,pt()?'Repor todos os botões':'Restore all buttons','',()=>{if(o.resetSidebar)o.resetSidebar();});
   }
  }else if(cur.route==='search'){
   const items=Array.isArray(data.items)?data.items:[],start=Math.floor(cur.selection/6)*6;
   items.slice(start,start+6).forEach((v,i)=>add('item-'+v.id,246+i%3*444,135+Math.floor(i/3)*194,428,182,String(v.title||''),'',()=>{n.select(start+i);o.video(v);}));
   if(start>0)add('list-prev',246,540,320,48,t('previous'),'back',()=>n.select(start-6));
   if(start+6<items.length)add('list-next',1230,540,336,48,t('next'),'next',()=>n.select(start+6));
  }else if(cur.route!=='home'&&playing(data)&&cur.route!=='playlists'){
   add('video-window',246,135,768,canSkip?378:432,'','',toggleVideo,true);controls(246,522,768);
   const items=Array.isArray(data.items)?data.items:[],start=Math.floor(cur.selection/5)*5;
   items.slice(start,start+5).forEach((v,i)=>{const y=135+i*80,actions=cur.route==='library'&&typeof o.audio==='function'&&typeof o.toggleFavorite==='function'&&typeof o.togglePlaylist==='function'&&!v.channel;add('item-'+v.id,1040,y,actions?214:526,68,String(v.title||''),'',()=>{n.select(start+i);o.video(v);});if(actions){add('favorite-'+v.id,1262,y,92,68,'','favorites',()=>o.toggleFavorite(v),(data.favorites||[]).some(x=>x.id===v.id));add('save-'+v.id,1362,y,92,68,'','like',()=>o.togglePlaylist('saved',v),(data.playlists||[]).some(p=>p.id==='saved'&&p.items.some(x=>x.id===v.id)));add('audio-'+v.id,1462,y,104,68,'','music',()=>o.audio(v));}});
   if(start>0)add('list-prev',1040,540,248,48,t('previous'),'back',()=>n.select(start-5));
   if(start+5<items.length)add('list-next',1318,540,248,48,t('next'),'next',()=>n.select(start+5));
  }else if(cur.route==='home'){
   const shelves=nav.homeRows(data,data.prefs);
   if(playing(data)){
    add('video-window',246,135,768,canSkip?378:432,'','',toggleVideo,true);controls(246,522,768);
    const list=queue&&queue.upcoming||[];
    list.slice(0,5).forEach((v,i)=>add('video-'+v.id,1040,135+i*82,526,74,String(v.title||''),'',()=>{if(o.selectQueued)o.selectQueued(v.id);else o.video(v);}));
   }else{const pages=Math.max(1,Math.ceil(shelves.length/2));homePage=Math.min(homePage,pages-1);shelves.slice(homePage*2,homePage*2+2).forEach((s,j)=>s.items.slice(0,4).forEach((v,i)=>add('video-'+v.id,246+i*330,145+j*190,316,160,String(v.title||''),'',()=>o.video(v))));if(homePage>0)add('home-prev',246,540,320,48,t('previous'),'back',()=>homePage--);if(homePage+1<pages)add('home-next',1230,540,336,48,t('next'),'next',()=>homePage++);}
  }else{
   const items=Array.isArray(data.items)?data.items:[],start=Math.floor(cur.selection/5)*5;
   items.slice(start,start+5).forEach((v,i)=>{
    const audio=cur.route==='library'&&typeof o.audio==='function'&&!v.channel,y=135+i*80;
    const actions=audio&&typeof o.toggleFavorite==='function'&&typeof o.togglePlaylist==='function';
    const favorite=actions&&(data.favorites||[]).some(x=>x.id===v.id);
    const saved=actions&&(data.playlists||[]).some(p=>p.id==='saved'&&p.items.some(x=>x.id===v.id));
    const label=cur.route==='playlists'?(v.name||(pt()?'Guardados':'Saved')):String(v.title||v.name||'');
    add('item-'+v.id,246,y,actions?770:audio?1110:1320,68,label,'',()=>{n.select(start+i);o.video(v);});
    if(actions){add('favorite-'+v.id,1028,y,150,68,pt()?'Favorito':'Favorite','',()=>o.toggleFavorite(v),favorite);add('save-'+v.id,1190,y,168,68,pt()?'Gosto':'Like','',()=>o.togglePlaylist('saved',v),saved);}
    if(audio)add('audio-'+v.id,1370,y,196,68,t('audioOnly'),'music',()=>o.audio(v));
   });
   if(start>0)add('list-prev',246,540,320,48,t('previous'),'back',()=>n.select(start-5));
   if(start+5<items.length)add('list-next',1230,540,336,48,t('next'),'next',()=>n.select(start+5));
  }
  return out;
 }
 function transferText(data){const m=data&&data.media,p=m&&m.progress;if(!p)return '';if(p.stage==='progressive')return pt()?'A preparar streaming…':'Buffering stream…';if(p.stage==='recovering')return pt()?'A restabelecer ligação…':'Reconnecting…';if(p.stage==='video-buffer')return pt()?'A preparar primeira imagem…':'Preparing first frame…';if(p.stage==='remux')return pt()?'A preparar AAC…':'Preparing AAC…';if(p.stage==='validate')return pt()?'A validar AAC…':'Validating AAC…';if(p.stage==='oap')return pt()?'A iniciar leitor BMW…':'Starting BMW player…';if(p.stage!=='transfer'&&p.stage!=='muxed-transfer')return '';const mb=n=>(n/1048576).toFixed(2),kb=Math.round((p.bytesPerSecond||0)/1024);return (p.stage==='muxed-transfer'?'MP4 A/V · ':'AAC · ')+(p.percent===null?'':p.percent+'% · ')+mb(p.received||0)+(p.total?' / '+mb(p.total):'')+' MB · '+kb+' KB/s'+(Number.isFinite(p.etaSeconds)?' · '+Math.floor(p.etaSeconds/60)+'m '+p.etaSeconds%60+'s':'');}
 function loadingText(data){const phase=data&&data.media&&data.media.phase;const progress=['audio','buffering','recovering','stalled'].includes(phase)&&transferText(data);if(progress)return progress;const messages={recovering:['A restabelecer ligação…','Reconnecting…'],buffering:['A preparar streaming…','Buffering stream…'],source:['A obter a fonte de vídeo…','Resolving video source…'],audio:['A preparar o áudio BMW…','Preparing BMW audio…'],video:['A sincronizar a imagem…','Synchronizing video…']};return (messages[phase]||['A aguardar imagem…','Waiting for picture…'])[pt()?0:1];}
 function draw(cv,data){
  data=data||{};if(shadeEditing&&!isShadeEditor()){shadeEditing=false;shadeAnchor=null;}if(n.current().route!=='settings'||category!=='about')manualPage=null;if(hudEditor&&(!isHudAlignmentPage()||!data.hudAlignment)){hudEditor=false;dragAnchor=null;}const id=playing(data)?data.media.item.id:null;
  const startsVideo=id&&id!==mediaId;
  if(fullIntent&&data.media&&((fullIntent.selectionId&&data.media.selectionId&&data.media.selectionId!==fullIntent.selectionId)||['idle','closed','error'].includes(data.media.state)))fullIntent=null;
  if(id!==mediaId){expanded=!!(id&&fullIntent&&id===fullIntent.id);if(expanded)timelineState.show();else timelineState.hide();mediaId=id;if(id)focusId='video-window';}
  if(expanded&&fullIntent&&!fullIntent.selectionId&&data.media&&data.media.selectionId)fullIntent.selectionId=data.media.selectionId;
  const extra=!expanded&&cv.own&&Number.isFinite(cv.extra)?Math.max(0,cv.extra):0;
  top=cv.own&&cv.place&&cv.place.immersive===true?0:38;bottom=H+extra;
  if(extra)cv.extraUsed=true;
  gridData=data;const nextGrid=!expanded&&!searchMenu&&n.current().route==='search'&&(data.items||[]).length>0?n.current().query||'search':null;const entered=nextGrid!==null&&nextGrid!==gridRoute;if(nextGrid!==gridRoute){returnFocus=null;gridPending=false;}gridRoute=nextGrid;targets=layout(data);if(entered&&!startsVideo){const first=targets.find(x=>x.id.startsWith('item-'));if(first)focusId=first.id;}if(!targets.some(x=>x.id===focusId))focusId=gridRoute?(targets.find(x=>x.id.startsWith('item-'))||{id:'search'}).id:'search';gridPending=false;if(cv.own&&gridRoute)cv.preferredPageTarget=focusId;
  if(startsVideo&&cv.own&&targets.some(x=>x.id==='video-window'))cv.preferredPageTarget='video-window';
  if(clusterFocus){if(cv.own&&targets.some(x=>x.id===clusterFocus))cv.preferredPageTarget=clusterFocus;clusterFocus=null;}
  if(expanded){
   const p=cv.place,zoom=data.prefs&&data.prefs.fullscreenZoom==='on',v=targets.find(t=>t.id==='video-window');
   if(cv.own&&p&&p.full&&typeof cv.xf==='function'&&[p.w,p.h,p.scale,p.ox,p.oy].every(Number.isFinite)&&p.w>0&&p.h>0&&p.scale>0){
    // Use only the compositor-granted area; zoom is a crop, not a display override.
    cv.chrome=null;cv.xf(1,0,0);cv.fillRect(0,0,p.w,p.h,'#000000');
    const r={x:0,y:0,w:p.w,h:p.h};if(zoom)r.zoom=true;
    if(o.drawVideo(cv,r)===false)cv.text(loadingText(data),40,Math.round(p.h/2),24,'#f3f6fb',{literal:true,font:'m-tube-latin'});
    if(timelineState.visible())timeline.render(cv,r,data.media,model.values(data.prefs),true);
    cv.xf();
    Object.assign(v,{x:-p.ox/p.scale,y:-p.oy/p.scale,w:p.w/p.scale,h:p.h/p.scale});
   }else{
    cv.fillRect(0,top,W,bottom-top,'#000000');const r={x:0,y:top,w:W,h:bottom-top};if(zoom)r.zoom=true;
    if(o.drawVideo(cv,r)===false)cv.text(loadingText(data),80,Math.round((top+bottom)/2),24,'#f3f6fb',{literal:true,font:'m-tube-latin'});
    if(timelineState.visible())timeline.render(cv,r,data.media,model.values(data.prefs),true);
   }
   return targets.slice();
  }
  const prefs=model.values(data.prefs);if(prefs.hideThumbs!=='on'&&o.loadThumbnails)o.loadThumbnails(targets.filter(b=>/^(?:item|video)-[A-Za-z0-9_-]{11}$/.test(b.id)&&b.id!=='video-window').map(b=>b.id.replace(/^(item|video)-/,'')));
  const light=prefs.theme==='light',ink=light?'#17283b':'#f3f6fb',quiet=light?'#456079':'#9eb3cc';
  const base=light?'#e1e8f0':({midnight:'#08182e',graphite:'#17191d',motorsport:'#200d18'})[prefs.theme]||'#101722',surface=light?'#fbfdff':({midnight:'#142c49',graphite:'#30343a',motorsport:'#39202b'})[prefs.theme]||'#192536';
  cv.fillRect(0,0,W,bottom,base);
  if(prefs.theme==='carbon')texture.wallpaper(cv,prefs.backgroundStyle,0,top,W,bottom-top);
  cv.fillRect(0,top,W,pageY(72)-top,prefs.theme==='carbon'?'#0c1015b8':'#0e1623');
  // No fixed rail backing: the selected wallpaper fills gaps and hidden shortcuts.
  cv.fillRect(246,pageY(144),1320,1,light?'#bacddd':'#34475d');
  ['#51b7e7','#2654a9','#e52b43'].forEach((c,i)=>cv.fillRect(26+i*30,pageY(71),28,3,c));
  function cleanText(s){return String(s).normalize('NFC').replace(/[\u0000-\u001f\u007f]/g,' ');}
  function measure(s,size){const n=prefs.font==='large'?size+2:size;let m=0;if(typeof cv.textWidth==='function')try{m=cv.textWidth(s,n,{literal:true,font:'m-tube-latin'});}catch(e){}return m>0||!s?m:Array.from(s).length*n*.55;}
  function fitText(s,size,width){s=cleanText(s);if(measure(s,size)<=width)return s;const chars=Array.from(s);while(chars.length&&measure(chars.join('')+'...',size)>width)chars.pop();return measure('...',size)<=width?chars.join('')+'...':'';}
  function label(s,x,y,size,color){cv.text(cleanText(s),x,y,prefs.font==='large'?size+2:size,color,{literal:true,font:'m-tube-latin'});}
  function fitted(s,x,y,size,color,width){label(fitText(s,size,Math.max(0,width)),x,y,size,color);}
  if(prefs.logo==='on'){
   theme.mBadge(cv,26,pageY(40)-11);
   label('M_Tube',93,pageY(49),30,'#f3f6fb');
  }else label('M_Tube',26,pageY(49),30,'#f3f6fb');
  if(edition.google){label('G',242,pageY(49),26,'#4285f4');label('Google',269,pageY(49),19,'#f3f6fb');['#4285f4','#ea4335','#fbbc05','#34a853'].forEach((c,i)=>cv.fillRect(243+i*15,pageY(57),12,2,c));}
  const cur=n.current(),inSettings=!searchMenu&&cur.route==='settings',cat=inSettings&&model.categories.find(r=>r[0]===category);
  const titleY=pageY(126),clusterMenu=inSettings&&isClusterMenu(),routeTitle=inSettings&&statsMenu?(pt()?'Estatísticas de streaming':'Streaming statistics'):searchMenu?(pt()?'Pesquisas recentes':'Recent searches'):clusterMenu?(shadeEditing?(pt()?'DKOMBI · Editor da sombra':'Cluster · Shade editor'):hudEditor?(pt()?'HUD · Editor de posição':'HUD · Position editor'):clusterPages[settingsPage][pt()?0:1]):paletteMenu&&inSettings?(pt()?'Paleta de cores':'Color palette'):backgroundMenu&&inSettings?(pt()?'Fundo':'Background'):cat?(pt()?cat[1]:cat[2]):title(cur.route);
  label(routeTitle,246,titleY,34,ink);
  if(inSettings&&!category&&!(data.capabilities&&data.capabilities.clusterMedia===true))fitted(pt()?'DKOMBI: integração indisponível nesta unidade':'Cluster: integration unavailable on this unit',1010,titleY,18,quiet,550);
  if(searchMenu){const count=(data.searchHistory||[]).length;label(count?(recentPage+1)+' / '+Math.ceil(count/6):(pt()?'Sem pesquisas guardadas':'No saved searches'),1100,titleY,20,quiet);}
  if(inSettings&&category)label(clusterMenu?(category==='hudSettings'?'HUD':'DKOMBI')+'     '+(clusterSequence().indexOf(settingsPage)+1)+' / '+clusterSequence().length:pt()?'DEFINIÇÕES':'SETTINGS',1330,titleY,17,quiet);
  if(clusterMenu&&shadeEditing){const r=shadeEditor.draw(cv,prefs,shadeView(),label,pt());label(pt()?'Arrasta a sombra':'Drag the shade',1060,pageY(175),23,ink);label('X: '+r.x+'   Y: '+r.y+' px',1060,pageY(206),20,quiet);label(pt()?'DKOMBI 1920 × 720':'Cluster 1920 × 720',280,pageY(505),18,quiet);label('W: '+r.w+'   H: '+r.h+' px',1060,pageY(392),18,quiet);if(!require('./cluster-service-ports').request('panel',r,{w:1920,h:720})){const partial=require('./kombi-shade').overlap(r,{x:1135,y:190,w:520,h:300});label(partial?(pt()?'Sombra parcial: área atual':'Partial shade: current area'):(pt()?'Fora da área atual':'Outside current area'),1060,pageY(465),15,quiet);}}
  if(clusterMenu&&hudEditor){const r=positionEditor.draw(cv,prefs,editorView(),label,pt());label(pt()?'Arrasta o cartão HUD':'Drag the HUD card',1060,pageY(175),23,ink);label('X: '+r.x+'   Y: '+r.y+' px',1060,pageY(206),20,quiet);label('W: '+r.w+'   H: '+r.h+' px',1060,pageY(392),18,quiet);}
  if(clusterMenu&&settingsPage===clusterPages.length-1)
   require('./cluster-media-preview').draw(cv,prefs,pt(),label,pageY,ink,quiet,category==='hudSettings'?'hud':'panel');
  if(inSettings&&paletteMenu){['Barra de tempo','Barra de buffer','Cor do texto'].forEach((s,i)=>label(pt()?s:['Time bar','Buffer bar','Text color'][i],246,pageY(183+i*112),22,ink));}
  if(inSettings&&category==='logs'&&tubehausDetailMenu){
   const detail=data.tubehausDetail||{},message=detail.reason||(pt()?'O fornecedor não forneceu uma explicação textual.':'The provider supplied no textual explanation.');
   theme.round(cv,246,pageY(154),1320,pageY(506)-pageY(154),10,surface);
   fitted(pt()?'Resposta do fornecedor (filtrada, apenas nesta sessão)':'Provider response (filtered, this session only)',272,pageY(198),26,ink,1250);
   const lines=[];let line='';for(const word of message.split(' ')){const v=line?line+' '+word:word;if(line&&measure(v,22)>1200){lines.push(line);line=word;}else line=v;}if(line)lines.push(line);lines.slice(0,7).forEach((v,i)=>fitted(v,272,pageY(246+i*34),22,quiet,1200));
  }else if(inSettings&&category==='logs'){
   const entries=Array.isArray(data.logs)?data.logs:[],pages=Math.max(1,Math.ceil(entries.length/LOG_PAGE));
   label((pt()?'Eventos: ':'Events: ')+entries.length+' · '+(settingsPage+1)+' / '+pages,246,pageY(187),22,quiet);
   if(!entries.length)label(pt()?'Sem registos técnicos':'No technical events',266,pageY(266),25,ink);
   entries.slice(settingsPage*LOG_PAGE,(settingsPage+1)*LOG_PAGE).forEach((entry,i)=>{
    const y=pageY(211+i*53),level=entry.level==='ERROR'?'#ff8b79':quiet;
    theme.round(cv,246,y,1320,pageY(258+i*53)-y,7,surface);
    label(entry.time.slice(11,23)+'  '+entry.level,262,y+26,18,level);
    label((entry.stage+' · '+entry.code).slice(0,93),555,y+26,20,entry.level==='ERROR'?'#ff8b79':ink);
   });
  }
  if(inSettings&&category==='google'&&data.googleAccount&&data.googleAccount.state==='waiting'){
   const qr=require('./google-qr');
   const qSize=Math.min(172,pageY(595)-pageY(386));
   qr.draw(cv,data.googleAccount.url,1365,pageY(386),qSize);
   label(pt()?'Digitaliza o QR Code ou abre no telemóvel:':'Scan the QR code or open on your phone:',260,pageY(410),22,quiet);
   fitted(data.googleAccount.url,260,pageY(451),24,ink,1050);
   fitted((pt()?'Código: ':'Code: ')+data.googleAccount.code,260,pageY(503),38,ink,1050);
   fitted(pt()?'Introduz o código na página oficial Google.':'Enter the code on the official Google page.',260,pageY(550),20,quiet,1050);
  }
  if(inSettings&&category==='about'&&manualPage!==null){
   const pages=pt()?manual.pt:manual.en,entry=pages[manualPage];
   theme.round(cv,246,pageY(154),1320,pageY(508)-pageY(154),10,surface);
   fitted(entry[0],272,pageY(204),30,ink,1250);label((manualPage+1)+' / '+pages.length,1440,pageY(204),20,quiet);
   entry.slice(1).forEach((line,i)=>{const words=line.split(' '),rows=[];let row='';for(const word of words){const v=row?row+' '+word:word;if(row&&measure(v,22)>1250){rows.push(row);row=word;}else row=v;}if(row)rows.push(row);rows.slice(0,2).forEach((v,j)=>fitted(v,272,pageY(264+i*59+j*26),22,ink,1250));});
  }else if(inSettings&&category==='about'){
   theme.round(cv,246,pageY(154),1320,pageY(226)-pageY(154),10,surface);
   label(pt()?'Versão instalada':'Installed version',272,pageY(198),23,ink);
   label(version,1352,pageY(198),20,quiet);
  }
  if(!searchMenu&&cur.route==='home'&&!playing(data)&&!targets.some(b=>b.id.indexOf('video-')===0)){
   label(pt()?'Encontra o teu próximo vídeo':'Find your next video',272,pageY(258),38,ink);
   label(pt()?'Usa a pesquisa para encontrares vídeos e música.':'Use search to find videos and music.',273,pageY(316),24,quiet);
  }
  if(!searchMenu&&playing(data)&&cur.route==='home')label((pt()?'A seguir':'Up next'),1040,pageY(113),24,'#f2f5fa');
  targets.forEach(b=>{
   if(b.id==='hud-position-canvas'||b.id==='shade-position-canvas')return;
   const focus=!cv.own&&b.id===focusId;
   const catCard=inSettings&&b.id.indexOf('settings-')===0&&b.detail;
   const optionCard=inSettings&&b.id.indexOf('option-')===0;
   const rail=b.id.indexOf('rail-')===0;
   theme.raised(cv,b,{focus:focus,light:light,graphite:prefs.theme==='carbon',material:!rail&&prefs.theme==='carbon'&&['m-carbon','flow','blue-flakes','weave-duo','hexa'].includes(prefs.backgroundStyle)&&!b.id.startsWith('background-')?(x,y,w,h)=>texture.preview(cv,prefs.backgroundStyle,x,y,w,h):null});
   const mark=()=>theme.cornerMark(cv,b.x+9,b.y+6);
   if(b.id==='video-window'){cv.fillRect(b.x+5,b.y+5,b.w-10,b.h-10,'#000000');if(o.drawVideo(cv,{x:b.x+5,y:b.y+5,w:b.w-10,h:b.h-38})===false)fitted(loadingText(data),b.x+32,b.y+b.h/2,24,'#f3f6fb',b.w-64);timeline.render(cv,b,data.media,prefs,false);mark();return;}
   if(rail&&b.active)theme.round(cv,b.x+5,b.y+16,3,b.h-25,2,prefs.theme==='carbon'?'#e52b43':'#67c9f8');
   if(catCard){
    mark();
    fitted(b.label,b.x+17,b.y+b.h*.49,23,ink,b.w-38);
    fitted(b.detail,b.x+17,b.y+b.h*.79,16,quiet,b.w-34);
    theme.icon(cv,'next',b.x+b.w-22,b.y+b.h*.42,quiet);return;
   }
   if(optionCard&&b.stepper){
    mark();fitted(b.label,b.x+20,b.y+b.h/2+8,23,ink,b.w-40);
    theme.round(cv,1132,b.y+4,296,b.h-8,6,light?'#e5edf5':'#253951');
    const v=String(b.detail||''),vw=typeof cv.textWidth==='function'?cv.textWidth(v,21):v.length*12;
    fitted(v,1132+Math.max(8,Math.floor((296-vw)/2)),b.y+b.h/2+7,21,light?'#254966':'#bae5ff',280);return;
   }
   if(b.id.startsWith('step-minus-')||b.id.startsWith('step-plus-')){mark();label(b.label,b.x+b.w/2-9,b.y+b.h/2+9,28,ink);return;}
   if(optionCard){
    mark();    const valueW=Math.min(b.id==='option-mguDiagnostics'?790:355,Math.max(100,b.detail.length*11+45)),at=b.x+b.w-valueW-28;
    if(b.icon)theme.icon(cv,b.icon,b.x+24,b.y+b.h/2,quiet);
    label(b.label,b.x+(b.icon?46:20),b.y+b.h/2+8,23,ink);
    theme.round(cv,at,b.y+7,valueW,b.h-14,6,light?'#e5edf5':'#253951');
    label(b.detail,at+12,b.y+b.h/2+7,20,light?'#254966':'#bae5ff');
    theme.icon(cv,'next',b.x+b.w-17,b.y+b.h/2,quiet);return;
   }
   if(b.id.startsWith('engine-')&&require('./stream-engine-mode').modes.includes(b.id.slice(7))){mark();label(b.label,b.x+25,b.y+b.h/2+8,23,ink);theme.round(cv,b.x+b.w-58,b.y+12,32,32,15,b.active?'#51b7e7':'#35475a');if(b.active)theme.round(cv,b.x+b.w-50,b.y+20,16,16,8,'#ffffff');return;}
   if(b.id==='engine-server-auth'&&b.detail){mark();fitted(b.label,b.x+20,b.y+b.h/2-3,20,ink,b.w-40);fitted(b.detail,b.x+20,b.y+b.h-6,16,quiet,b.w-40);return;}
   if(b.id.startsWith('palette-')&&b.id!=='palette-close'){const key=b.id.split('-').pop();if(key==='M')progressBar.draw(cv,b.x+9,b.y+8,b.w-18,Math.max(6,b.h-24),1,false,'M');else cv.fillRect(b.x+9,b.y+8,b.w-18,Math.max(6,b.h-24),palette.hex(key));fitted(b.label,b.x+9,b.y+b.h-5,14,ink,b.w-18);if(b.active)cv.fillRect(b.x+2,b.y+2,4,b.h-4,'#ffffff');return;}
   if(b.id.startsWith('background-')){const key=b.id.slice(11);texture.preview(cv,key,b.x+9,b.y+14,b.w-18,b.h-51);mark();label(b.label,b.x+14,b.y+b.h-14,22,ink);if(b.active)label(pt()?'Ativo':'On',b.x+b.w-68,b.y+b.h-14,18,quiet);return;}
   const thumbId=/^(?:item|video)-([A-Za-z0-9_-]{11})$/.exec(b.id),thumb=thumbId&&prefs.hideThumbs!=='on'&&o.drawThumbnail;
   if(thumb){
    const tall=b.h>=120,tw=tall?b.w-18:Math.min(112,Math.floor(b.w*.24)),th=tall?b.h-45:b.h-12;
    const tx=b.x+9,ty=b.y+6;
    if(!o.drawThumbnail(cv,thumbId[1],tx,ty,tw,th))theme.round(cv,tx,ty,tw,th,7,'#303842');
    const x=tall?b.x+12:tx+tw+12,y=tall?b.y+b.h-12:b.y+b.h/2+8;
    fitted(b.label,x,y,22,ink,b.x+b.w-x-12);mark();return;
   }
   mark();
   if(b.icon)theme.icon(cv,b.icon,b.id==='power'||b.id==='back'?b.x+b.w/2:b.id==='search'?b.x+b.w-35:b.x+27,b.y+b.h/2+1,b.id==='power'?(light?'#ad1028':'#ff5368'):b.active||focus?(light?'#136293':'#51b7e7'):quiet);
   if(b.label){const x=b.x+(b.icon&&b.id!=='search'?51:b.id==='search'?42:16);fitted(b.label,x,b.y+(b.id.startsWith('video-')?b.h-20:b.h/2+8),22,ink,b.x+b.w-x-(b.id==='search'?55:12));}
  });
  if(data.searchState==='loading'&&cur.route==='search')label(t('searching'),1040,pageY(575),18,'#9eb0c4');
  if(!inSettings&&!searchMenu&&data.media&&data.media.kind==='audio'&&data.media.item){if(data.media.state==='opening'&&(cur.route==='search'||cur.route==='home'))label(transferText(data)||(pt()?'A obter áudio…':'Resolving audio…'),850,pageY(126),19,'#51b7e7');else if(data.media.state==='playing'){const m=data.media;fitted('♫  '+String(m.item.title||''),680,pageY(126),19,palette.hex(prefs.mediaTextColor),300);if(Number.isFinite(m.position)&&Number.isFinite(m.duration)&&m.duration>0)progressBar.dual(cv,1000,pageY(119),cur.route==='library'?205:540,7,m.position/m.duration,m.progress&&m.progress.cache,false,prefs.progressColor,prefs.bufferColor);}}
  const mediaErrors={
   "tubehaus-playback-denied-login":["TubeHaus: o fornecedor exige autenticação","TubeHaus: provider requires sign-in"],
   "tubehaus-playback-denied-age":["TubeHaus: restrição de idade/conteúdo","TubeHaus: age/content restriction"],
   "tubehaus-playback-denied-auth-required":["TubeHaus: autenticação necessária","TubeHaus: authentication required"],
   "tubehaus-playback-denied-age-restricted":["TubeHaus: restrição etária","TubeHaus: age restriction"],
   "tubehaus-playback-denied-region-restricted":["TubeHaus: restrição regional","TubeHaus: regional restriction"],
   "tubehaus-playback-denied-rights-restricted":["TubeHaus: direitos de autor","TubeHaus: rights restriction"],
   "tubehaus-playback-denied-client-unsupported":["TubeHaus: reprodução indisponível neste cliente","TubeHaus: playback unavailable on this client"],
   "tubehaus-playback-denied-entitlement-required":["TubeHaus: acesso ao conteúdo necessário","TubeHaus: content entitlement required"],
   "tubehaus-playback-denied-removed":["TubeHaus: vídeo removido","TubeHaus: video removed"],
   "tubehaus-server-auth-required":["Servidor TubeHaus: autenticação necessária","TubeHaus server: authentication required"],
   "tubehaus-server-playback-denied":["Servidor TubeHaus: reprodução recusada","TubeHaus server: playback denied"],
   "tubehaus-server-response-invalid":["Servidor TubeHaus: resposta inválida","TubeHaus server: invalid response"],
   "tubehaus-server-format-unavailable":["Servidor TubeHaus: sem formatos compatíveis","TubeHaus server: no compatible formats"],
   "tubehaus-server-network-error":["Servidor TubeHaus: erro de ligação","TubeHaus server: network error"],
   "tubehaus-playback-denied-unplayable":["TubeHaus: fornecedor não permite reproduzir","TubeHaus: provider reports unplayable"],
   "tubehaus-playback-denied-provider-error":["TubeHaus: erro do fornecedor","TubeHaus: provider error"],
   "tubehaus-playback-denied-unavailable":["TubeHaus: vídeo indisponível","TubeHaus: video unavailable"],
   "tubehaus-playback-denied-private":["TubeHaus: vídeo privado","TubeHaus: private video"],
   "tubehaus-playback-denied-live":["TubeHaus: direto não suportado","TubeHaus: live stream unsupported"],
   "tubehaus-playback-denied-live-offline":["TubeHaus: direto offline","TubeHaus: live stream offline"],
   "tubehaus-playback-denied-protected":["TubeHaus: conteúdo protegido","TubeHaus: protected content"],
   "tubehaus-player-status-missing":["TubeHaus: resposta sem estado de reprodução","TubeHaus: missing playback status"],
   "tubehaus-video-id-mismatch":["TubeHaus: ID de vídeo diferente","TubeHaus: mismatched video ID"],
   "tubehaus-video-id-missing":["TubeHaus: resposta sem ID do vídeo","TubeHaus: missing video ID"],
   "tubehaus-streaming-data-missing":["TubeHaus: resposta sem fontes multimédia","TubeHaus: missing streaming data"],
   "tubehaus-format-unavailable":["TubeHaus: sem formatos compatíveis","TubeHaus: no compatible formats"],
   "tubehaus-engine-parse-error":["TubeHaus: erro ao interpretar resposta","TubeHaus: response parse error"],
   "tubehaus-source-invalid":["TubeHaus: fonte inválida","TubeHaus: invalid source"],
   "tubehaus-network-error":["TubeHaus: erro de comunicação","TubeHaus: network error"],
   "tubehaus-response-format":["TubeHaus: formato de resposta inesperado","TubeHaus: unexpected response format"],
   "tubehaus-response-json-invalid":["TubeHaus: resposta JSON inválida","TubeHaus: invalid JSON response"],
   "tubehaus-engine-timeout":["TubeHaus: tempo limite excedido","TubeHaus: request timed out"],
   "tubehaus-http-403":["TubeHaus: acesso recusado HTTP 403","TubeHaus: access denied HTTP 403"],
   "tubehaus-sabr-endpoint-missing":["SABR: endereço não fornecido","SABR: endpoint missing"],
   "tubehaus-sabr-format-unavailable":["SABR: sem formatos compatíveis","SABR: no compatible formats"],
   "tubehaus-sabr-config-missing":["SABR: configuração não fornecida","SABR: missing configuration"],
   'video-native-unavailable':['Vídeo: apresentação nativa ainda indisponível neste MGU','Video: native presentation not yet available on this MGU'],
   'audio-adaptive-stream-unsupported':['Áudio: formato de transmissão do YouTube ainda não suportado','Audio: YouTube streaming format not yet supported'],
   'audio-source-unavailable':['Áudio: a fonte não forneceu uma faixa compatível','Audio: no compatible track from the source'],
   'audio-route-discovery':['Áudio: a unidade não confirmou a ligação aos altifalantes','Audio: speaker route unavailable'],
   'audio-route-unavailable':['Áudio: serviço nativo indisponível','Audio: native service unavailable'],
   'audio-test-timeout':['Teste local: o leitor BMW não terminou a faixa','Local test: BMW player did not finish the sample'],
   'audio-http-403':['Áudio: servidor recusou a transferência (HTTP 403)','Audio: server rejected the download (HTTP 403)'],
   'video-muxed-duration-limit':['Teste MP4: escolhe um vídeo até 3 minutos','MP4 test: choose a video up to 3 minutes'],
   'video-muxed-format-unavailable':['Teste MP4: fonte combinada indisponível; áudio separado não iniciado','MP4 test: combined format unavailable; separate audio not started'],
   'audio-remux-failed':['Áudio: não foi possível separar a faixa AAC do vídeo','Audio: could not extract AAC from video'],
   'audio-lifecycle':['Áudio: estado de alimentação indisponível','Audio: power state unavailable'],
   'video-focus':['Vídeo: a aplicação perdeu o foco','Video: the application lost focus'],
   'video-renderer':['Vídeo: renderer indisponível','Video: renderer unavailable'],
   'media-dependencies':['Motor multimédia indisponível','Media engine unavailable'],
   'resolver-failed':['Não foi possível obter o vídeo ou áudio da fonte','Could not resolve the media source']
  };
  if(data.error&&!(inSettings&&category==='logs'))label(mediaErrors[data.error]?mediaErrors[data.error][pt()?0:1]+' ('+data.error+')':data.error==='native-video-unavailable'?(pt()?'Reprodução de vídeo indisponível':'Video playback unavailable'):data.error==='search-unavailable'?t('failed'):data.error==='keyboard-unavailable'?(pt()?'Teclado indisponível':'Keyboard unavailable'):String(data.error).slice(0,95),246,pageY(592),17,'#f5ac98');
  return targets.slice();
 }
 function hit(x,y){return targets.find(q=>x>=q.x&&x<q.x+q.w&&y>=q.y&&y<q.y+q.h);}
 function activate(id){const b=targets.find(q=>q.id===id);if(!b)return false;focusId=b.id;b.action();return true;}
 function tap(x,y){const b=hit(x,y);return b?activate(b.id):false;}
 function gridMove(step){if(!gridRoute||expanded||searchMenu)return false;const searchItems=gridData.items||[],searchAt=searchItems.findIndex(v=>'item-'+v.id===focusId);if(searchAt>=0){const d=step==='N'?-3:step==='S'?3:step==='E'?1:step==='W'?-1:Number(step);if(Number.isFinite(d)&&d!==0){if(step==='N'&&searchAt%6<3){returnFocus=focusId;focusId='search';return true;}if(step==='W'&&searchAt%3===0){const rail=targets.find(t=>t.id.startsWith('rail-'));if(rail){focusId=rail.id;return true;}}const j=Math.max(0,Math.min(searchItems.length-1,searchAt+d));n.select(j);focusId='item-'+searchItems[j].id;gridPending=!targets.some(t=>t.id===focusId);return true;}}if(focusId==='video-window'&&step==='S'&&targets.some(t=>t.id.startsWith('track-'))){focusId=targets.find(t=>t.id.startsWith('track-')).id;return true;}if(focusId.startsWith('track-')){const group=targets.filter(t=>t.id.startsWith('track-'));if(step==='N'){focusId='video-window';return true;}const d=step==='W'?-1:step==='E'?1:Number(step);if(Number.isFinite(d)&&group.length){focusId=group[Math.max(0,Math.min(group.length-1,group.findIndex(t=>t.id===focusId)+d))].id;return true;}return false;}const cols=['rail-','item-','favorite-','save-','audio-'],header=['search','search-history','back','power'],h=header.indexOf(focusId),col=cols.findIndex(p=>focusId.startsWith(p));if(step==='N'&&h<0){returnFocus=focusId;focusId='search';return true;}if(h>=0){if(step==='S'){const previous=returnFocus&&targets.find(t=>t.id===returnFocus);focusId=(previous||targets.find(t=>t.id.startsWith('item-'))||{id:'search'}).id;return true;}if(step==='N')return true;const d=step==='W'?-1:step==='E'?1:Number(step);if(Number.isFinite(d))focusId=header[Math.max(0,Math.min(header.length-1,h+d))];return true;}if(col<0){if(focusId==='video-window'&&(step==='E'||step==='S'||typeof step==='number')){const first=targets.find(t=>t.id.startsWith('item-'));if(first)focusId=first.id;return true;}return false;}const cur=targets.find(t=>t.id===focusId),rows=(gridData.items||[]),id=col>0?focusId.slice(cols[col].length):null,index=rows.findIndex(v=>v.id===id);if(step==='E'||step==='W'){for(let k=col+(step==='E'?1:-1);k>=0&&k<cols.length;k+=step==='E'?1:-1){const group=targets.filter(t=>t.id.startsWith(cols[k]));if(!group.length)continue;const same=id&&group.find(t=>t.id===cols[k]+id);focusId=(same||group.reduce((a,b)=>Math.abs(a.y-(cur?cur.y:a.y))<=Math.abs(b.y-(cur?cur.y:b.y))?a:b)).id;return true;}return true;}const delta=step==='S'?1:Number(step);if(!Number.isFinite(delta)||!delta)return true;if(col===0){const group=targets.filter(t=>t.id.startsWith(cols[0])),i=group.findIndex(t=>t.id===focusId);if(group.length)focusId=group[Math.max(0,Math.min(group.length-1,i+delta))].id;return true;}if(index<0)return true;const eligible=v=>col===1||(!v.channel&&typeof o.audio==='function'&&(col===4||typeof o.toggleFavorite==='function'&&typeof o.togglePlaylist==='function'));const indices=rows.map((v,i)=>eligible(v)?i:-1).filter(i=>i>=0),at=indices.indexOf(index),j=indices[Math.max(0,Math.min(indices.length-1,at+delta))];if(j!==undefined){n.select(j);focusId=cols[col]+rows[j].id;gridPending=!targets.some(t=>t.id===focusId);}return true;}
 function move(step){if(!targets.length)return;if(fullscreenSeek(step)||fullscreenTilt(step)||gridMove(step))return;const d=typeof step==='number'?step:step==='S'||step==='E'?1:-1;const i=targets.findIndex(x=>x.id===focusId);focusId=targets[(i+d+targets.length)%targets.length].id;}
 function controller(step,current){if(fullscreenSeek(step)||fullscreenTilt(step))return 'video-window';if(!gridRoute||expanded||searchMenu)return null;if(!gridPending&&current&&targets.some(t=>t.id===current))focusId=current;if(!gridMove(step))return null;return focusId;}
 function confirm(){const b=targets.find(x=>x.id===focusId);if(!b)return false;b.action();return true;}
 return {draw:draw,touch:editorTouch,tap:tap,activate:activate,hit:(x,y)=>{const b=hit(x,y);return b?b.id:null;},move:move,controller:controller,confirm:confirm,focus:()=>focusId,fullScreen:fullScreen,isHudAlignmentPage:isHudAlignmentPage,isKombiPreviewPage:isKombiPreviewPage,isShadeEditor:isShadeEditor,close:()=>texture.close()};
}
module.exports={createScreen:createScreen,width:W,height:H};
