'use strict';
// Native App Kit source. No video output until trusted vehicle/lifecycle adapter is validated.
const mgu=require('./kit/mgu');
const fs=require('fs');
const path=require('path');
const catalog=require('./catalog');
const W=1600,H=520;
const demo=[{id:'sample00001',title:'Panoramic player — Fit / Fill / Stretch',author:'Local UI demo',seconds:0},{id:'sample00002',title:'Media library',author:'Local UI demo',seconds:0}];
mgu.run({async start(ctx){
 const ui=ctx.ui,log=ctx.log;let rows=demo.slice(),selected=0,page='library',status='Offline demo · playback unavailable',request=null,generation=0,rev=1,drawn=-1;
 function dirty(){rev++;}
 function cancel(){generation++;if(request){request.cancel();request=null;}}
 function visible(){return typeof ui.isVisible==='function'&&ui.isVisible('MAIN')===true;}
 function refresh(){
  cancel();
  if(!visible()){status='Open the app to refresh';dirty();return;}
  let cfg;
  try{const p=path.join(ctx.dataDir,'tubehaus.json');if(fs.statSync(p).size>4096)throw Error('Config exceeds limit');cfg=JSON.parse(fs.readFileSync(p,'utf8'));if(typeof cfg.server!=='string'||typeof cfg.query!=='string'||!cfg.query.trim())throw Error('Set server and query');}
  catch(e){status='Configure tubehaus.json with server and query';dirty();return;}
  const token=generation;status='Searching…';dirty();
  try{request=catalog.search(cfg.server,cfg.query);}catch(e){status='Invalid server configuration';dirty();return;}
  request.promise.then(items=>{if(token!==generation||!visible())return;rows=items;selected=0;status=items.length+' videos · metadata only';page='library';dirty();},()=>{if(token===generation){status='Unable to load catalog';dirty();}}).then(()=>{if(token===generation)request=null;});
 }
 function move(step){if(rows.length){selected=(selected+step+rows.length)%rows.length;dirty();}}
 ui.onClick('BTN_PREV',()=>move(-1));ui.onClick('BTN_NEXT',()=>move(1));
 ui.onClick('BTN_OPEN',()=>{if(rows[selected]){page='details';dirty();}});
 ui.onClick('BTN_PAGE',()=>{page=page==='library'?'details':'library';dirty();});
 ui.onClick('BTN_REFRESH',refresh);
 if(typeof ui.onVisible==='function')ui.onVisible((name,on)=>{if(name==='MAIN'&&!on){cancel();status='Paused · app hidden';dirty();}});
 function render(){
  if(!visible()){cancel();return;}
  if(drawn===rev)return;
  drawn=rev;
  const cv=ctx.canvas(W,H).clear('#10151d');
  const label=(s,x,y,size,color)=>cv.text(s,x,y,size,color||'#edf3fa',{literal:true});
  cv.fillRect(0,0,W,68,'#1b2431');label('TubeHaus MGU',32,44,32);label('NATIVE MEDIA BROWSER',1150,40,20,'#a1bbd3');
  if(page==='library'){
   label('LIBRARY',36,111,24,'#65c7ff');
   const start=Math.floor(selected/5)*5;
   rows.slice(start,start+5).forEach((item,i)=>{const y=130+i*65;cv.fillRect(30,y,W-60,58,start+i===selected?'#254760':'#1b2431');label(item.title,50,y+25,24);label(item.author,50,y+48,17,'#a1bbd3');});
  }else{
   const item=rows[selected];
   cv.fillRect(36,100,940,340,'#000000');label('Video output not enabled',70,270,30);label('FIT  /  FILL  /  STRETCH',70,310,22,'#65c7ff');
   label(item?item.title.slice(0,38):'No video',1000,140,26);label(item?item.author.slice(0,42):'',1000,180,20,'#a1bbd3');
   label('Native renderer validation pending',1000,235,19);label('Parked-only playback',1000,270,20,'#65c7ff');
  }
  label(status.slice(0,110),35,495,20,'#a1bbd3');
  return ui.image('MAIN_GFX',cv);
 }
 ctx.loop('MAIN',4,render);
 if(log&&log.info)log.info('TubeHaus native browser ready; video disabled');
}});
