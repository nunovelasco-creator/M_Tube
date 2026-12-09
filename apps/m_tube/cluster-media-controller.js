'use strict';
// Owns only the two overlay layers created by this app. A transport adapter
// must positively confirm that a conservative destination rectangle is free.
const model=require('./cluster-media'),card=require('./cluster-media-card');
function create(o){
 const targets=['panel','hud'], layers={};
 let closed=false,aligning=false;
 const hudWindow=require('./hud-visibility').create(()=>{if(!closed&&!aligning)drop('hud');},o.clock);
 function drop(target){
  if(!layers[target])return;
  const id=layers[target].id;
  delete layers[target];
  try{o.output.drop(id);}catch(e){}
 }
 function update(prefs,session,art,alignment,preview){
  if(closed)return;
  aligning=alignment===true;
  const hudVisible=hudWindow.visible(prefs,session);
  for(const target of targets){
   try{
    const calibrating=alignment===true&&target==='hud';
    const sample=preview===true&&target==='panel';
    const example={state:'playing',item:{id:'PreviewCard',title:prefs.language==='en'?'Example track':'Faixa de exemplo',author:'M_Tube',seconds:180},position:75};
    const track=calibrating?{id:null,progress:true,hud:true,textSize:prefs.hudMediaText||'large',title:prefs.language==='en'?'Alignment test':'Teste HUD',artist:'',position:75,duration:180,ratio:75/180}:sample?model.content(Object.assign({},prefs,{clusterMediaDestination:'kombi'}),target,example):target==='hud'&&!hudVisible?null:model.content(prefs,target,session);
    const scene=track&&o.output.scene(target);
    const rect=scene&&model.box(target,scene,prefs);
    if(!rect||o.output.canShow(target,rect)!==true){drop(target);continue;}
    const picture=sample?{w:3,h:3,data:new Uint8Array([37,106,180,255,36,72,151,255,216,39,58,255,37,106,180,255,36,72,151,255,216,39,58,255,37,106,180,255,36,72,151,255,216,39,58,255])}:!calibrating&&art&&art.id===track.id&&card.hasArtwork(art.image)?art.image:null;
    if(!calibrating&&!track.progress&&!track.showTitle&&!track.showArtist&&(!picture||!track.cover&&!track.shadow)){drop(target);continue;}
    const geometry=[rect.x,rect.y,rect.w,rect.h].join(',');
    const mediaLabel=[track.showTitle===false?null:(track.progress||track.showTitle?track.title:null),track.showArtist===false?null:(track.progress||track.showArtist?track.artist:null),track.progress?track.duration:null,track.progress?Math.floor(track.position):null,track.progress?track.cache:null,track.progressColor,track.bufferColor,track.textColor];
    const frame=JSON.stringify([calibrating,sample,track.id,mediaLabel,track.cover,track.shadow,track.shadow?(track.hud?track.hudShadeTransparency:track.shadeSettings):null,track.progress,track.showTitle,track.showArtist,track.textSize,picture&&(sample?0:art.version)]);
    let l=layers[target];
    if(l&&(l.geometry!==geometry||(o.output.exists&&!o.output.exists(l.id)))){drop(target);l=null;}
    if(!l){
     const id=o.output.create(target,rect);
     if(!id)continue;
     l=layers[target]={id:id,geometry:geometry,frame:null};
    }
    if(l.frame!==frame){
     const canvas=card.render(o.Canvas,rect.w,rect.h,track,picture);
     if(calibrating){const guide=card.alignment(o.Canvas,rect.w,rect.h);for(let i=0;i<guide.d.length;i+=4)if(guide.d[i+3]){canvas.d[i]=guide.d[i];canvas.d[i+1]=guide.d[i+1];canvas.d[i+2]=guide.d[i+2];canvas.d[i+3]=guide.d[i+3];}}
     if(o.output.canShow(target,rect)!==true||o.output.draw(l.id,canvas.d)!==true){drop(target);continue;}
     l.frame=frame;
    }
   }catch(e){drop(target);}
  }
 }
 function wantsArtwork(prefs,session,alignment,preview){
  if(closed)return false;
  const hudVisible=hudWindow.visible(prefs,session);
  return targets.some(target=>{
   try{
    if(target==='panel'&&preview===true||target==='hud'&&(alignment===true||!hudVisible))return false;
    const track=model.content(prefs,target,session);
    if(!track||!track.cover&&!track.shadow)return false;
    const rect=model.box(target,o.output.scene(target),prefs);
    return !!rect&&o.output.canShow(target,rect)===true;
   }catch(e){return false;}
  });
 }
 function clear(){aligning=false;hudWindow.clear();targets.forEach(drop);}
 function close(){closed=true;clear();}
 return {update:update,wantsArtwork:wantsArtwork,clear:clear,close:close,hideHud:()=>drop('hud')};
}
module.exports={create:create};
