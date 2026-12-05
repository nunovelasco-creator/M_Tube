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
 function update(prefs,session,art,alignment){
  if(closed)return;
  aligning=alignment===true;
  const hudVisible=hudWindow.visible(prefs,session);
  for(const target of targets){
   try{
    const calibrating=alignment===true&&target==='hud';
    const track=calibrating?{id:null,progress:false}:target==='hud'&&!hudVisible?null:model.content(prefs,target,session);
    const scene=track&&o.output.scene(target);
    const rect=scene&&model.box(target,scene,prefs);
    if(!rect||o.output.canShow(target,rect)!==true){drop(target);continue;}
    const picture=!calibrating&&art&&art.id===track.id&&card.hasArtwork(art.image)?art.image:null;
    if(!calibrating&&!track.progress&&!picture){drop(target);continue;}
    const geometry=[rect.x,rect.y,rect.w,rect.h].join(',');
    const mediaLabel=track.progress?[track.title,track.artist,track.duration,Math.floor(track.position)]:null;
    const frame=JSON.stringify([calibrating,track.id,mediaLabel,track.cover,track.shadow,track.progress,picture&&art.version]);
    let l=layers[target];
    if(l&&(l.geometry!==geometry||(o.output.exists&&!o.output.exists(l.id)))){drop(target);l=null;}
    if(!l){
     const id=o.output.create(target,rect);
     if(!id)continue;
     l=layers[target]={id:id,geometry:geometry,frame:null};
    }
    if(l.frame!==frame){
     const canvas=calibrating?card.alignment(o.Canvas,rect.w,rect.h):card.render(o.Canvas,rect.w,rect.h,track,picture);
     if(o.output.canShow(target,rect)!==true||o.output.draw(l.id,canvas.d)!==true){drop(target);continue;}
     l.frame=frame;
    }
   }catch(e){drop(target);}
  }
 }
 function wantsArtwork(prefs,session,alignment){
  if(closed)return false;
  const hudVisible=hudWindow.visible(prefs,session);
  return targets.some(target=>{
   try{
    if(target==='hud'&&(alignment===true||!hudVisible))return false;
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
