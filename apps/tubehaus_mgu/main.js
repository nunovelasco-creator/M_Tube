'use strict';
// Native App Kit source. No video output until trusted vehicle/lifecycle adapter is validated.
const mgu=require('./kit/mgu');
const fs=require('fs');
const path=require('path');
const catalog=require('./catalog');
const W=1600,H=520;
const demo=[{id:'sample00001',title:'Panoramic player — Fit / Fill / Stretch',author:'Local UI demo',seconds:0},{id:'sample00002',title:'Media library',author:'Local UI demo',seconds:0}];
mgu.run({async start(ctx){
 const ui=ctx.ui,log=ctx.log;let rows=demo.slice(),selected=0,page='library',mode=0,status='Offline demo · playback unavailable',request=null,generation=0,rev=1,drawn=-1;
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
 ui.onClick('BTN_PAGE',()=>{page=page==='library'?'details':page==='details'?'fullscreen':'library';dirty();});
 ui.onClick('BTN_MODE',()=>{mode=(mode+1)%3;dirty();});
 ui.onClick('BTN_REFRESH',refresh);
 if(typeof ui.onVisible==='function')ui.onVisible((name,on)=>{if(name==='MAIN'){if(!on){cancel();page='library';status='Paused · app hidden';}drawn=-1;dirty();}});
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
  const modes=['FIT','FILL','STRETCH'];
  function player(x,y,w,h){
   rect(x,y,w,h,'#030507');
   stripe(x,y,w,3);
   label('PLAYER PREVIEW',x+24,y+42,21,C.dim);
   label('Video output not enabled',x+Math.round(w*.16),y+Math.round(h*.47),32);
   label('Parked-only playback · native adapter pending',x+Math.round(w*.16),y+Math.round(h*.47)+39,21,C.dim);
   rect(x,y+h-52,w,52,C.panel);
   stripe(x+16,y+h-46,Math.min(w-32,180),3);
   label('PREVIEW  /  '+modes[mode],x+20,y+h-16,20,C.cyan);
   label('NO MEDIA',x+w-140,y+h-16,18,C.dim);
  }
  if(page==='fullscreen'){
   player(0,0,W,H);
  }else{
   rect(0,0,W,74,'#111a25');stripe(0,71,W,3);
   rect(26,18,53,35,C.blue);rect(30,22,45,27,C.bg);
   label('▶',43,42,21);stripe(26,54,53,3);
   label('TubeHaus MGU',99,47,37);
   label('NATIVE MEDIA BROWSER',530,46,19,C.dim);
   stripe(1300,18,240,37);
   rect(0,75,220,H-75,C.panel);
   ['Library','Details','Fullscreen'].forEach((name,i)=>{
    const y=108+i*67,active=page===name.toLowerCase();
    if(active){rect(12,y,196,58,'#12304a');stripe(12,y,6,58);}
    label(name,31,y+38,25,active?C.text:C.dim);
   });
   label('ID7',31,483,20,C.dim);
   if(page==='library'){
    label('LIBRARY  /  '+rows.length+' VIDEOS',246,113,22,C.cyan);
    const start=Math.floor(selected/5)*5;
    rows.slice(start,start+5).forEach((v,i)=>{
     const y=131+i*66,active=start+i===selected;
     rect(246,y,640,58,active?'#1a3954':C.panel);
     if(active){rect(246,y,4,58,C.cyan);rect(882,y,4,58,C.red);}
     rect(258,y+8,78,42,'#263649');label('▶',282,y+35,20,C.dim);
     label(trim(v.title,34),350,y+24,22);
     label(trim(v.author,31)+'  ·  '+time(v.seconds),350,y+47,17,C.dim);
    });
    player(912,101,662,300);
    label(trim(item?item.title:'No video',46),918,437,24);
   }else{
    player(246,102,930,350);
    label(trim(item?item.title:'No video',22),1200,152,24);
    label(trim(item?item.author:'',24),1200,187,19,C.dim);
    label('Mode: '+modes[mode],1200,253,23,C.cyan);
    label('Preview only',1200,289,19,C.dim);
   }
   label(trim(status,100),246,503,19,C.dim);
  }
  return ui.image('MAIN_GFX',cv);
 }
 ctx.loop('MAIN',4,render);
 if(log&&log.info)log.info('TubeHaus native browser ready; video disabled');
}});
