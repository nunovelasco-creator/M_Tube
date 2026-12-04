'use strict';
const mgu=require('./kit/mgu'),uplink=require('./uplink'),probe=require('./probe');
function start(ctx){
 const ui=ctx.ui;let gone=false,job=null,dirty=true,last=0,started=0,phase='';
 let lines=['O teste verifica a chegada da imagem e do som do YouTube.','Não reproduz vídeo e não altera a TubeHaus 3.4.5.'];
 const showing=()=>!gone&&ui.isVisible('MAIN')===true;
 function stop(){if(job){const j=job;job=null;j.cancel();lines=['Teste interrompido.','Podes tentar novamente.'];dirty=true;}}
 uplink.configure(ctx.dataDir);
 function test(){
  if(!showing())return;
  if(job){stop();return;}
  lines=['A ligar ao YouTube…','Aguarda nesta página.'];dirty=true;
  started=Date.now();phase=lines[0];
  const j=probe.run({allowed:showing,root:ctx.dataDir,progress:s=>{phase=s;dirty=true;}});job=j;
  j.promise.then(result=>{
   if(job!==j)return;job=null;
   if(result){lines=result.message?[result.message,result.detail||'']:['Imagem: '+result.video,'Som: '+result.audio];}
   else lines=['Teste interrompido.','Podes tentar novamente.'];
   dirty=true;
  },()=>{if(job===j){job=null;lines=['Falha no diagnóstico.','Podes tentar novamente.'];dirty=true;}});
 }
 if(ctx.onPanic)ctx.onPanic(on=>{if(on!==false){gone=true;stop();}});
 if(ui.onVisible)ui.onVisible((name,on)=>{if(name==='MAIN'){if(!on)stop();dirty=true;}});
 if(ctx.app&&ctx.app.on)ctx.app.on('shutdown',()=>{gone=true;stop();});
 const rect={x:200,y:315,w:560,h:92};
 if(typeof ctx.onTap==='function')ctx.onTap((x,y)=>{
  if(ui.hasFocus('MAIN')===true&&x>=rect.x&&x<=rect.x+rect.w&&y>=rect.y&&y<=rect.y+rect.h)test();
 });
 ctx.loop('MAIN',4,()=>{
  if(!showing()||!dirty&&Date.now()-last<850)return;
  dirty=false;last=Date.now();
  if(job){
   const elapsed=Math.floor((last-started)/1000);
   if(elapsed>=62){stop();lines=['Tempo esgotado.',phase];}
   else lines=[phase,'Tempo decorrido: '+elapsed+' s'];
  }
  const cv=ctx.canvas(1600,520).clear('#101216');
  cv.text('TubeHaus 3.4.7 · Diagnóstico',200,95,42,'#f1f5ff',{literal:true,font:'tubehaus-latin'});
  cv.text(lines[0],200,187,32,'#dfe8ff',{literal:true,font:'tubehaus-latin'});
  cv.text(lines[1],200,247,32,'#dfe8ff',{literal:true,font:'tubehaus-latin'});
  cv.roundRect(rect.x,rect.y,rect.w,rect.h,14,'#234877');
  cv.text(job?'Cancelar teste':'Testar ligação',rect.x+32,rect.y+54,34,'#ffffff',{literal:true,font:'tubehaus-latin'});
  if(typeof cv.target==='function')cv.target(rect.x,rect.y,rect.w,rect.h,test,'youtube-link-check',14);
  return ui.image('MAIN_GFX',cv);
 });
}
mgu.run({async start(ctx){start(ctx);}});
