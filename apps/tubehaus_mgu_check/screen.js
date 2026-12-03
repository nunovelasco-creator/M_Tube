'use strict';
// A single geometry table drives drawing, touch and rotary selection.
const nav=require('./navigation'),theme=require('./m-theme'),i18n=require('./i18n');
const model=require('./settings-model'),carbon=require('./carbon-texture');
const version=require('./version');
const W=1600,H=520;
// App Kit ID7 logical content: y=38..520. Keep drawing and hit targets in the same space.
function nativeArea(cv){
 const p=cv.place,a=cv.appArea;
 if(!cv.own||!p||!p.full||!a||typeof cv.xf!=='function')return null;
 if(![a.x,a.y,a.w,a.h,p.x,p.y,p.w,p.h,p.ox,p.oy,p.scale].every(Number.isFinite)||p.scale<=0||a.w<600||a.h<300)return null;
 const x=a.x-p.x,y=a.y-p.y;
 if(x<0||y<0||x+a.w>p.w||y+a.h>p.h)return null;
 // The reported rectangle may be biased towards the lower-right. Center the
 // controls on the real surface while keeping the full hitbox inside the safe rectangle.
 const midX=p.w/2,midY=p.h/2;
 const halfW=Math.min(midX-x,x+a.w-midX),halfH=Math.min(midY-y,y+a.h-midY);
 const balanced=halfW>=300&&halfH>=150;
 const contentW=balanced?halfW*2:a.w,contentH=balanced?halfH*2:a.h;
 const scale=Math.min(contentW/W,contentH/H);
 return {x:x,y:y,w:a.w,h:a.h,scale:scale,ox:(balanced?midX:x+a.w/2)-W*scale/2,oy:balanced?midY-halfH:y,height:contentH/scale,p:p};
}
function mapTarget(b,a){
 const p=a.p;
 b.x=(a.ox+b.x*a.scale-p.ox)/p.scale;b.y=(a.oy+b.y*a.scale-p.oy)/p.scale;
 b.w=b.w*a.scale/p.scale;b.h=b.h*a.scale/p.scale;
}
function createScreen(o){
 const n=o.navigation,language=o.language||(()=> 'pt-PT'),texture=carbon.create(o.record,o.dropImage);
 let top=38,bottom=H;
 const pageY=y=>top+Math.round(y*(bottom-top)/600);
 let targets=[],focusId='search',expanded=false,mediaId=null,category=null,settingsPage=0,backgroundMenu=false;
 function leaveSettings(){if(backgroundMenu){backgroundMenu=false;focusId='option-backgroundStyle';return;}if(category){category=null;settingsPage=0;focusId='search';return;}n.back();}
 function playing(data){const m=data&&data.media;return m&&m.kind==='video'&&m.state==='playing'&&m.item&&typeof m.item.id==='string'&&typeof o.drawVideo==='function';}
 function toggleVideo(){if(!mediaId)return false;expanded=!expanded;if(!expanded){n.reset();focusId='video-window';}else focusId='video-fullscreen';return true;}
 function fullScreen(){return expanded;}
 const pt=()=>language()==='pt-PT',t=k=>i18n.t(language(),k);
 function title(k){return k==='music'?(pt()?'Música':'Music'):k==='resume'?(pt()?'Retomar':'Resume'):t(k);}
 function usable(r,data){return r[0]==='version'||r[0]==='audioProbe'&&data.capabilities&&data.capabilities.audioProbe===true||(Array.isArray(r[3])&&model.available(r[0],data.capabilities));}
 function layout(data){
  const cur=n.current(),out=[];
  function add(id,x,y,w,h,label,icon,action,active){out.push({id:id,x:x,y:pageY(y),w:w,h:pageY(y+h)-pageY(y),label:label,icon:icon,action:action,active:!!active});}
  if(expanded&&playing(data)){add('video-fullscreen',12,0,W-24,600,'','',toggleVideo,true);return out;}
  add('search',440,12,880,50,data.query||t('query'),'search',()=>o.search());
  add('back',1360,12,105,50,'','back',()=>leaveSettings());
  add('power',1480,12,105,50,'','power',()=>o.shutdown());
  nav.rail.filter(k=>!(k==='shorts'&&(data.prefs||{}).hideShorts==='on')&&!(k==='music'&&(data.prefs||{}).musicTab==='off')).forEach((k,i)=>add('rail-'+k,16,80+i*70,200,64,title(k),k==='resume'?'history':k,()=>{backgroundMenu=false;category=null;settingsPage=0;n.open(k);},cur.route===k));
  if(cur.route==='library'){
   nav.library.forEach((k,i)=>add('library-'+k,246,135+i*80,1320,68,title(k),k,()=>n.open(k)));
  }else if(cur.route==='settings'){
   if(!category)(data.categories||model.categories).filter(r=>model.rows[r[0]].some(row=>usable(row,data))).slice(0,12).forEach((r,i)=>add('settings-'+r[0],246+i%3*444,135+Math.floor(i/3)*94,430,80,pt()?r[1]:r[2],'settings',()=>{category=r[0];settingsPage=0;if(o.setting)o.setting(r[0]);}));
   else if(backgroundMenu){
    const prefs=model.values(data.prefs);
    carbon.styles.forEach((v,i)=>add('background-'+v[0],246+i%3*444,135+Math.floor(i/3)*221,430,200,v[1],'',()=>{if(o.setPreference)o.setPreference('backgroundStyle',v[0]);},prefs.backgroundStyle===v[0]));
   }else{
    const rows=(model.rows[category]||[]).filter(r=>usable(r,data)),prefs=model.values(data.prefs),pages=Math.max(1,Math.ceil(rows.length/5));settingsPage=Math.min(settingsPage,pages-1);
    rows.slice(settingsPage*5,settingsPage*5+5).forEach((r,i)=>{
     const value=r[0]==='version'?version:r[0]==='backgroundStyle'?carbon.styles.find(v=>v[0]===prefs.backgroundStyle)[1]:prefs[r[0]],translated=value==='on'?(pt()?'Ativo':'On'):value==='off'?(pt()?'Inativo':'Off'):value;
     add('option-'+r[0],246,135+i*77,1320,68,(pt()?r[1]:r[2])+(translated?'   ·   '+translated:''),'',()=>{if(r[0]==='backgroundStyle'){backgroundMenu=true;focusId='background-'+prefs.backgroundStyle;}else if(o.option)o.option(r[0]);},false);
    });
    if(settingsPage>0)add('settings-prev',246,530,320,48,t('previous'),'back',()=>settingsPage--);
    if(settingsPage+1<pages)add('settings-next',1230,530,336,48,t('next'),'next',()=>settingsPage++);
   }
  }else if(cur.route==='search'&&playing(data)){
   add('video-window',246,135,768,432,'','',toggleVideo,true);
   const items=Array.isArray(data.items)?data.items:[],start=Math.floor(cur.selection/5)*5;
   items.slice(start,start+5).forEach((v,i)=>add('item-'+v.id,1040,135+i*82,526,74,String(v.title||''),'',()=>{n.select(start+i);o.video(v);}));
  }else if(cur.route==='home'){
   const shelves=nav.homeRows(data,data.prefs);
   if(playing(data)){
    add('video-window',246,135,768,432,'','',toggleVideo,true);
    const list=[].concat.apply([],shelves.map(s=>s.items)).filter(v=>v.id!==data.media.item.id);
    list.slice(0,5).forEach((v,i)=>add('video-'+v.id,1040,135+i*82,526,74,String(v.title||''),'',()=>o.video(v)));
   }else shelves.slice(0,2).forEach((s,j)=>s.items.slice(0,4).forEach((v,i)=>add('video-'+v.id,246+i*330,145+j*200,316,166,String(v.title||''),'',()=>o.video(v))));
  }else{
   const items=Array.isArray(data.items)?data.items:[],start=Math.floor(cur.selection/5)*5;
   items.slice(start,start+5).forEach((v,i)=>{const audio=typeof o.audio==='function'&&!v.channel&&cur.route!=='playlists';add('item-'+v.id,246,135+i*80,audio?1110:1320,68,String(v.title||v.name||''),'',()=>{n.select(start+i);o.video(v);});if(audio)add('audio-'+v.id,1370,135+i*80,196,68,t('audioOnly'),'music',()=>o.audio(v));});
  }
  return out;
 }
 function draw(cv,data){
  data=data||{};const id=playing(data)?data.media.item.id:null;
  if(id!==mediaId){expanded=false;mediaId=id;if(id){n.reset();focusId='video-window';}}
  const area=expanded?null:nativeArea(cv);
  top=area?8:38;bottom=area?area.height:H;
  targets=layout(data);if(!targets.some(x=>x.id===focusId))focusId='search';
  if(expanded){
   const p=cv.place;
   if(cv.own&&p&&p.full&&typeof cv.xf==='function'&&[p.w,p.h,p.scale,p.ox,p.oy].every(Number.isFinite)&&p.w>0&&p.h>0&&p.scale>0){
    // Use the area granted by the native compositor; do not change any vehicle or renderer gate.
    cv.chrome=null;
    cv.xf(1,0,0);cv.fillRect(0,0,p.w,p.h,'#000000');
    o.drawVideo(cv,{x:0,y:0,w:p.w,h:p.h});
    cv.xf();
    Object.assign(targets[0],{x:-p.ox/p.scale,y:-p.oy/p.scale,w:p.w/p.scale,h:p.h/p.scale});
   }else{
    cv.fillRect(0,0,W,H,'#000000');o.drawVideo(cv,{x:12,y:38,w:W-24,h:H-38});
   }
   return targets.slice();
  }
  if(area){
   // App-drawn shell throughout browsing. Keep the system bar outside the granted app area.
   cv.chrome=null;
   cv.xf(1,0,0);cv.fillRect(area.x,area.y,area.w,area.h,'#101216');
   cv.xf(area.scale,area.ox,area.oy);
  }
  const prefs=model.values(data.prefs);if(prefs.hideThumbs!=='on'&&o.loadThumbnails)o.loadThumbnails(targets.filter(b=>/^(?:item|video)-[A-Za-z0-9_-]{11}$/.test(b.id)&&b.id!=='video-fullscreen'&&b.id!=='video-window').map(b=>b.id.replace(/^(item|video)-/,'')));
  if(prefs.theme==='carbon'){if(!texture.draw(cv,W,bottom,prefs.backgroundStyle))cv.fillRect(0,0,W,bottom,'#15181d');}else cv.fillRect(0,0,W,bottom,prefs.theme==='light'?'#dce1e7':'#101216');cv.fillRect(12,top,W-24,pageY(74)-top,'#13161b');cv.fillRect(12,pageY(75),208,bottom-pageY(75),'#14171c');
  ['#51b7e7','#2654a9','#e52b43'].forEach((c,i)=>cv.fillRect(i*W/3,pageY(71),W/3,3,c));
  function label(s,x,y,size,color){cv.text(String(s).normalize('NFC').replace(/[\u0000-\u001f\u007f]/g,' '),x,y,prefs.font==='large'?size+2:size,color,{literal:true,font:'tubehaus-latin'});}
  if(prefs.logo==='on'){
   theme.mBadge(cv,26,pageY(44)-22);
   label('TubeHaus',96,pageY(45),30,'#f2f5fa');
  }
  label('MGU '+version,262,pageY(45),19,'#9eb0c4');
  const cur=n.current(),cat=cur.route==='settings'&&model.categories.find(r=>r[0]===category);label(backgroundMenu&&cur.route==='settings'?(pt()?'Fundo':'Background'):cat?(pt()?cat[1]:cat[2]):title(cur.route),246,pageY(113),28,prefs.theme==='light'?'#1a2633':'#f2f5fa');
  if(playing(data)&&(cur.route==='home'||cur.route==='search'))label(cur.route==='search'?(pt()?'Resultados da pesquisa':'Search results'):(pt()?'A seguir':'Up next'),1040,pageY(113),24,'#f2f5fa');
  targets.forEach(b=>{
   const focus=b.id===focusId;
   if(b.id==='video-window'){theme.panel(cv,b.x-3,b.y-3,b.w+6,b.h+6,10,focus);cv.fillRect(b.x,b.y,b.w,b.h,'#000000');o.drawVideo(cv,{x:b.x,y:b.y,w:b.w,h:b.h});return;}
   theme.panel(cv,b.x,b.y,b.w,b.h,b.id==='search'?24:16,b.active||focus);
   if(b.id.startsWith('background-')){const key=b.id.slice(11);texture.preview(cv,key,b.x+9,b.y+9,b.w-18,145);label(b.label,b.x+14,b.y+180,22,'#f2f5fa');if(key==='m-dashboard'&&!carbon.hasPhoto())label(pt()?'Foto por integrar':'Photo pending',b.x+14,b.y+29,15,'#f5ac98');if(b.active)label('✓',b.x+b.w-35,b.y+180,24,'#51b7e7');return;}
   const thumbId=/^(?:item|video)-([A-Za-z0-9_-]{11})$/.exec(b.id),thumb=thumbId&&prefs.hideThumbs!=='on'&&o.drawThumbnail;
   if(thumb){
    const tall=b.h>=120,tw=tall?b.w-18:Math.min(112,Math.floor(b.w*.24)),th=tall?b.h-45:b.h-12;
    const tx=b.x+9,ty=b.y+6;
    if(!o.drawThumbnail(cv,thumbId[1],tx,ty,tw,th))theme.round(cv,tx,ty,tw,th,7,'#303842');
    const x=tall?b.x+12:tx+tw+12,y=tall?b.y+b.h-12:b.y+b.h/2+8,max=Math.max(8,Math.floor((b.x+b.w-x-9)/12));
    label(b.label.length>max?b.label.slice(0,max-1)+'…':b.label,x,y,22,'#f2f5fa');return;
   }
   if(b.icon)theme.icon(cv,b.icon,b.id==='power'||b.id==='back'?b.x+b.w/2:b.id==='search'?b.x+b.w-35:b.x+26,b.y+b.h/2,b.id==='power'?'#f0223c':b.active||focus?'#51b7e7':'#9eb0c4');
   if(b.label){const max=Math.floor((b.w-(b.icon?60:24))/13),str=b.label.length>max?b.label.slice(0,max-1)+'…':b.label;label(str,b.x+(b.icon&&b.id!=='search'?51:16),b.y+(b.id.startsWith('video-')?b.h-20:b.h/2+8),22,'#f2f5fa');}
  });
  if(data.searchState==='loading'&&cur.route==='search')label(t('searching'),1040,pageY(575),18,'#9eb0c4');
  if(data.media&&data.media.kind==='audio'&&data.media.item)label('♫  '+String(data.media.item.title||'').slice(0,65),246,pageY(570),19,'#51b7e7');
  const mediaErrors={
   'video-native-unavailable':['Vídeo: apresentação nativa ainda indisponível neste MGU','Video: native presentation not yet available on this MGU'],
   'video-lifecycle':['Vídeo: estado de alimentação indisponível','Video: power state unavailable'],
   'audio-source-unavailable':['Áudio: a fonte não forneceu uma faixa compatível','Audio: no compatible track from the source'],
   'audio-route-discovery':['Áudio: a unidade não confirmou a ligação aos altifalantes','Audio: speaker route unavailable'],
   'audio-route-unavailable':['Áudio: serviço nativo indisponível','Audio: native service unavailable'],
   'audio-test-timeout':['Teste local: o leitor BMW não terminou a faixa','Local test: BMW player did not finish the sample'],
   'audio-http-403':['Áudio: servidor recusou a transferência (HTTP 403)','Audio: server rejected the download (HTTP 403)'],
   'audio-remux-failed':['Áudio: não foi possível separar a faixa AAC do vídeo','Audio: could not extract AAC from video'],
   'audio-lifecycle':['Áudio: estado de alimentação indisponível','Audio: power state unavailable'],
   'video-focus':['Vídeo: a aplicação perdeu o foco','Video: the application lost focus'],
   'video-speed-unavailable':['Vídeo: leitura de velocidade indisponível','Video: speed signal unavailable'],
   'video-moving':['Vídeo: aguarda que o carro pare','Video: wait until the car stops'],
   'video-park-signal':['Vídeo: não foi possível confirmar estacionamento','Video: park state not confirmed'],
   'video-renderer':['Vídeo: renderer indisponível','Video: renderer unavailable'],
   'media-dependencies':['Motor multimédia indisponível','Media engine unavailable'],
   'resolver-failed':['Não foi possível obter o vídeo ou áudio da fonte','Could not resolve the media source']
  };
  if(data.error)label(mediaErrors[data.error]?mediaErrors[data.error][pt()?0:1]+' ('+data.error+')':data.error==='native-video-unavailable'?(pt()?'Reprodução de vídeo indisponível':'Video playback unavailable'):data.error==='search-unavailable'?t('failed'):data.error==='keyboard-unavailable'?(pt()?'Teclado indisponível':'Keyboard unavailable'):String(data.error).slice(0,95),246,pageY(592),17,'#f5ac98');
  if(area){cv.xf();targets.forEach(b=>mapTarget(b,area));}
  return targets.slice();
 }
 function hit(x,y){return targets.find(q=>x>=q.x&&x<q.x+q.w&&y>=q.y&&y<q.y+q.h);}
 function activate(id){const b=targets.find(q=>q.id===id);if(!b)return false;focusId=b.id;b.action();return true;}
 function tap(x,y){const b=hit(x,y);return b?activate(b.id):false;}
 function move(step){if(expanded||!targets.length)return;const i=targets.findIndex(x=>x.id===focusId);focusId=targets[(i+step+targets.length)%targets.length].id;}
 function confirm(){const b=targets.find(x=>x.id===focusId);if(!b)return false;b.action();return true;}
 return {draw:draw,tap:tap,activate:activate,hit:(x,y)=>{const b=hit(x,y);return b?b.id:null;},move:move,confirm:confirm,focus:()=>focusId,fullScreen:fullScreen,close:()=>texture.close()};
}
module.exports={createScreen:createScreen,width:W,height:H};
