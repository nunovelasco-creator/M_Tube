'use strict';
// Native App Kit source. No video output until trusted vehicle/lifecycle adapter is validated.
const mgu=require('./kit/mgu');
const fs=require('fs');
const path=require('path');
const catalog=require('./catalog');
const i18n=require('./i18n');
const mediaSession=require('./media-session');
const playerView=require('./player-view');
const W=1600,H=520;
const demo=[{id:'sample00001',title:'Panoramic player — Fit / Fill / Stretch',author:'Local UI demo',seconds:0},{id:'sample00002',title:'Media library',author:'Local UI demo',seconds:0}];
mgu.run({async start(ctx){
 const ui=ctx.ui,log=ctx.log;
 const settings=ctx.settings;
 const t=k=>i18n.t(settings.get('language'),k);
 const buttonKeys={BTN_PREV:'previous',BTN_NEXT:'next',BTN_OPEN:'details',BTN_PAGE:'view',BTN_MODE:'mode',BTN_REFRESH:'refresh',BTN_SETTINGS:'settings',BTN_AUDIO:'audioOnly',BTN_SHUTDOWN:'shutdown'};
 function translateButtons(){Object.keys(buttonKeys).forEach(id=>{try{Promise.resolve(ui.text(id,t(buttonKeys[id]))).catch(()=>{});}catch(e){}});}
let rows=demo.slice(),selected=0,page='library',mode=0,status='offline',request=null,generation=0,rev=1,drawn=-1;
 function dirty(){rev++;}
 const media=mediaSession.createMediaSession(dirty),view=playerView.createPlayerView();
 function go(p){page=view.set(p);dirty();}
 function shutdown(){cancel();media.close();go('library');status='stopped';try{if(ctx.controller)ctx.controller.grab(false);}catch(e){}try{if(ui.close)Promise.resolve(ui.close('MAIN')).catch(()=>{});}catch(e){}}
 ui.onClick('BTN_SHUTDOWN',shutdown);
 ui.onClick('BTN_AUDIO',()=>go(view.closeVideo()));
 if(typeof ctx.onTap==='function')ctx.onTap((x,y)=>{if(page!=='fullscreen'&&x>=20&&x<=90&&y>=10&&y<=65){shutdown();return;}if(page==='mini'&&y>=115&&y<=167){if(x>=1400&&x<1480)go(view.restore());else if(x>=1480&&x<=1560)go(view.closeVideo());}else if(page==='fullscreen'&&y>=H-52&&x>=W-230)go(view.minimize());});
 if(ctx.app&&typeof ctx.app.on==='function')ctx.app.on('shutdown',()=>{cancel();media.close();});
 if(typeof ctx.onPanic==='function')ctx.onPanic(on=>{media.globalStop(on);if(on){cancel();status='stopped';dirty();}});
 function cancel(){generation++;if(request){request.cancel();request=null;}}
 function visible(){return typeof ui.isVisible==='function'&&ui.isVisible('MAIN')===true;}
 function refresh(){
  cancel();
  if(!visible()){status='open';dirty();return;}
  let cfg;
  try{const p=path.join(ctx.dataDir,'tubehaus.json');if(fs.statSync(p).size>4096)throw Error('Config exceeds limit');cfg=JSON.parse(fs.readFileSync(p,'utf8'));if(typeof cfg.server!=='string'||typeof cfg.query!=='string'||!cfg.query.trim())throw Error('Set server and query');}
  catch(e){status='configure';dirty();return;}
  const token=generation;status='searching';dirty();
  try{request=catalog.search(cfg.server,cfg.query);}catch(e){status='invalid';dirty();return;}
  request.promise.then(items=>{if(token!==generation||!visible())return;rows=items;selected=0;status='metadata';go('library');},()=>{if(token===generation){status='failed';dirty();}}).then(()=>{if(token===generation)request=null;});
 }
 function move(step){if(rows.length){selected=(selected+step+rows.length)%rows.length;dirty();}}
 ui.onClick('BTN_PREV',()=>move(-1));ui.onClick('BTN_NEXT',()=>move(1));
 ui.onClick('BTN_OPEN',()=>{if(rows[selected]){go(page==='mini'||page==='audio'?'fullscreen':'details');}});
 ui.onClick('BTN_PAGE',()=>{go(view.cycle());});
 ui.onClick('BTN_MODE',()=>{mode=(mode+1)%3;dirty();});
 ui.onClick('BTN_REFRESH',refresh);
 if(typeof ui.onVisible==='function')ui.onVisible((name,on)=>{if(name==='MAIN'){media.visibility(on);if(!on){cancel();go(view.hide());if(!media.state().shutdown)status='hidden';}else if(media.state().shutdown){media.reopen();}drawn=-1;dirty();}});
 settings.onChange(()=>{translateButtons();dirty();});
 translateButtons();
 function render(){
  if(!visible()){cancel();return;}
  if(drawn===rev)return;
  drawn=rev;
  const cv=ctx.canvas(W,H).clear('#090e15');
  const C={bg:'#090e15',panel:'#141e29',edge:'#263849',text:'#f2f5fa',dim:'#9eb0c4',cyan:'#00baff',blue:'#174ec7',red:'#f0223c'};
  const label=(s,x,y,size,color)=>cv.text(s,x,y,size,color||C.text,{literal:true});
  const rect=(x,y,w,h,c)=>cv.fillRect(x,y,w,h,c);
  function stripe(x,y,w,h){const n=Math.floor(w/3);rect(x,y,n,h,C.cyan);rect(x+n,y,n,h,C.blue);rect(x+2*n,y,w-2*n,h,C.red);}
  function trim(s,n){s=String(s||'');return s.length>n?s.slice(0,n-1)+'…':s;}
  function time(t){return Math.floor(t/60)+':'+('0'+Math.floor(t%60)).slice(-2);}
  const item=rows[selected];
  const modes=['fit','fill','stretch'].map(t);
  function title(v){return v===demo[0]?t('demoTitle'):v===demo[1]?t('demoLibrary'):v.title;}
  function author(v){return demo.indexOf(v)>=0?t('demoAuthor'):v.author;}
  function player(x,y,w,h){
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
  if(page==='fullscreen'){
   player(0,0,W,H);
   rect(W-230,H-52,230,52,C.blue);label(t('mini'),W-215,H-16,20);
  }else{
   rect(0,0,W,74,'#111a25');stripe(0,71,W,3);
   rect(26,18,53,35,C.blue);rect(30,22,45,27,C.bg);
   label('⏻',41,43,23);stripe(26,54,53,3);
   label('TubeHaus MGU',99,47,37);
   label(t('browser'),530,46,19,C.dim);
   stripe(1300,18,240,37);
   rect(0,75,220,H-75,C.panel);
   ['library','details','fullscreen'].forEach((name,i)=>{
    const y=108+i*67,active=page===name.toLowerCase();
    if(active){rect(12,y,196,58,'#12304a');stripe(12,y,6,58);}
    label(trim(t(name),18),31,y+38,20,active?C.text:C.dim);
   });
   label('ID7',31,483,20,C.dim);
   if(page==='mini'){
    label(t('library').toUpperCase(),246,113,22,C.cyan);
    rows.slice(0,5).forEach((v,i)=>{const y=131+i*66;rect(246,y,640,58,C.panel);label(trim(title(v),34),266,y+32,22);});
    rect(1010,115,550,340,C.edge);rect(1014,119,542,44,C.panel);
    label(t('mini'),1030,148,22);
    rect(1400,119,80,44,C.blue);label('↗',1428,150,28);
    rect(1480,119,76,44,C.red);label('×',1508,150,28);
    player(1014,164,542,287);
   }else if(page==='audio'){
    rect(246,102,1328,350,C.panel);stripe(246,102,1328,3);
    label(t('audioPreview'),284,160,29,C.cyan);label(trim(item?title(item):t('noVideo'),65),284,218,30);
    label(t('audioUnavailable'),284,266,23,C.dim);
   }else if(page==='library'){
    label(t('library').toUpperCase()+'  /  '+rows.length+' '+t('videos'),246,113,22,C.cyan);
    const start=Math.floor(selected/5)*5;
    rows.slice(start,start+5).forEach((v,i)=>{
     const y=131+i*66,active=start+i===selected;
     rect(246,y,640,58,active?'#1a3954':C.panel);
     if(active){rect(246,y,4,58,C.cyan);rect(882,y,4,58,C.red);}
     rect(258,y+8,78,42,'#263649');label('▶',282,y+35,20,C.dim);
     label(trim(title(v),34),350,y+24,22);
     label(trim(author(v),31)+'  ·  '+time(v.seconds),350,y+47,17,C.dim);
    });
    player(912,101,662,300);
    label(trim(item?title(item):t('noVideo'),46),918,437,24);
   }else{
    player(246,102,930,350);
    label(trim(item?title(item):t('noVideo'),22),1200,152,24);
    label(trim(item?author(item):'',24),1200,187,19,C.dim);
    label(t('modeLabel')+': '+modes[mode],1200,253,23,C.cyan);
    label(t('previewOnly'),1200,289,19,C.dim);
   }
   label(trim((status==='metadata'?rows.length+' ':'')+t(status),100),246,503,19,C.dim);
  }
  return ui.image('MAIN_GFX',cv);
 }
 ctx.loop('MAIN',4,render);
 if(log&&log.info)log.info('TubeHaus native browser ready; video disabled');
}});
