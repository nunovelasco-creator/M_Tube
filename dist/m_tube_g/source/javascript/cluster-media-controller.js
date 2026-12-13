'use strict';
// Owns the media card layers and independent panel shade created by this app. A transport adapter
// must positively confirm that a conservative destination rectangle is free.
const model=require('./cluster-media'),card=require('./cluster-media-card'),shade=require('./kombi-shade');
function create(o){
 const targets=['panel','hud'], layers={};
 let closed=false,aligning=false,shadeStatus='SHADE_OFF';
 const hudWindow=require('./hud-visibility').create(()=>{if(!closed&&!aligning)drop('hud');},o.clock);
 function drop(target){
  if(!layers[target])return;
  const id=layers[target].id;
  delete layers[target];
  try{o.output.drop(id);}catch(e){}
 }
 function updateShade(track,prefs,scene,picture,sample,art,cardRect){
  const key='panel-shade';
  if(!track||!track.shadow||!picture||!scene||scene.w!==1920||scene.h!==720){drop(key);return;}
  const g=shade.fullGeometry(prefs),r={x:g.x,y:g.y,w:g.w,h:g.h};
  if(g.opacity<=0||shade.within(r,cardRect)||o.output.canShow('panel',r)!==true){drop(key);return false;}
  const geometry=[r.x,r.y,r.w,r.h].join(','),frame=JSON.stringify([track.id,sample,g.opacity,sample?0:art.version]);
  let l=layers[key];
  if(l&&(l.geometry!==geometry||(o.output.exists&&!o.output.exists(l.id)))){drop(key);l=null;}
  if(!l){const id=o.output.create('panel',r,'shade');if(!id)return;l=layers[key]={id,geometry,frame:null};}
  if(l.frame!==frame){
   const cv=card.render(o.Canvas,r.w,r.h,{shadow:true,shadeSettings:{width:100,height:100,transparency:100*(1-g.opacity)},cover:false,progress:false},picture);
   if(o.output.canShow('panel',r)!==true||o.output.draw(l.id,cv.d)!==true){drop(key);return;}l.frame=frame;
  }
  return true;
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
    const picture=sample?{w:3,h:3,data:new Uint8Array([37,106,180,255,36,72,151,255,216,39,58,255,37,106,180,255,36,72,151,255,216,39,58,255,37,106,180,255,36,72,151,255,216,39,58,255])}:!calibrating&&track&&art&&art.id===track.id&&card.hasArtwork(art.image)?art.image:null;
    if(target==='panel'){
     let separate=false;
     try{separate=updateShade(track,prefs,scene,picture,sample,art,rect)===true;}catch(e){drop('panel-shade');}
     if(track){
      const g=shade.fullGeometry(prefs);
      // Preserve the saved geometry; show only the intersection inside the existing card grant.
      track.shadow=!!(track.shadow&&!separate&&rect&&shade.overlap(g,rect));
      if(track.shadow)track.shadeGeometry={x:g.x-rect.x,y:g.y-rect.y,w:g.w,h:g.h,opacity:g.opacity};
      shadeStatus=prefs.kombiShade!=='on'||g.opacity<=0?'SHADE_OFF':!scene||!rect?'SHADE_LAYER_UNAVAILABLE':separate?'SHADE_LAYER_SUBMITTED':!o.output.canShow('panel',g)&&!shade.overlap(g,rect)?'SHADE_OUTSIDE_GRANTED_AREA':!picture?'SHADE_ARTWORK_WAIT':!o.output.canShow('panel',rect)?'SHADE_LAYER_UNAVAILABLE':!shade.overlap(g,rect)?'SHADE_LAYER_UNAVAILABLE':shade.within(g,rect)?'SHADE_LAYER_SUBMITTED':'SHADE_PARTIAL';
     }
    }
    if(target==='panel'&&!track)shadeStatus='SHADE_OFF';
    if(!rect||!track||o.output.canShow(target,rect)!==true){drop(target);continue;}
    if(!calibrating&&!track.progress&&!track.showTitle&&!track.showArtist&&(!picture||!track.cover&&!track.shadow)){drop(target);continue;}
    const geometry=[rect.x,rect.y,rect.w,rect.h].join(',');
    const mediaLabel=[track.showTitle===false?null:(track.progress||track.showTitle?track.title:null),track.showArtist===false?null:(track.progress||track.showArtist?track.artist:null),track.progress?track.duration:null,track.progress?Math.floor(track.position):null,track.progress?track.cache:null,track.progressColor,track.bufferColor,track.textColor];
    const frame=JSON.stringify([calibrating,sample,track.id,mediaLabel,track.cover,track.shadow,track.shadow?(track.hud?track.hudShadeTransparency:(track.shadeGeometry||track.shadeSettings)):null,track.progress,track.showTitle,track.showArtist,track.textSize,picture&&(sample?0:art.version)]);
    let l=layers[target];
    if(l&&(l.geometry!==geometry||(o.output.exists&&!o.output.exists(l.id)))){drop(target);l=null;}
    if(!l){
     const id=o.output.create(target,rect);
     if(!id){if(target==='panel'&&track.shadow)shadeStatus='SHADE_LAYER_UNAVAILABLE';continue;}
     l=layers[target]={id:id,geometry:geometry,frame:null};
    }
    if(l.frame!==frame){
     const canvas=card.render(o.Canvas,rect.w,rect.h,track,picture);
     if(calibrating){const guide=card.alignment(o.Canvas,rect.w,rect.h);for(let i=0;i<guide.d.length;i+=4)if(guide.d[i+3]){canvas.d[i]=guide.d[i];canvas.d[i+1]=guide.d[i+1];canvas.d[i+2]=guide.d[i+2];canvas.d[i+3]=guide.d[i+3];}}
     if(o.output.canShow(target,rect)!==true||o.output.draw(l.id,canvas.d)!==true){if(target==='panel'&&track.shadow)shadeStatus='SHADE_LAYER_UNAVAILABLE';drop(target);continue;}
     l.frame=frame;
    }
   }catch(e){drop(target);if(target==='panel')drop('panel-shade');}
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
    const scene=o.output.scene(target),rect=model.box(target,scene,prefs);
    if(target==='panel'&&track.shadow&&scene&&scene.w===1920&&scene.h===720){const g=shade.fullGeometry(prefs);if(g.opacity>0&&(o.output.canShow(target,g)===true||rect&&shade.overlap(g,rect)&&o.output.canShow(target,rect)===true))return true;}
    return !!rect&&(target!=='panel'||track.cover)&&o.output.canShow(target,rect)===true;
   }catch(e){return false;}
  });
 }
 function clear(){aligning=false;hudWindow.clear();targets.forEach(drop);drop('panel-shade');}
 function close(){closed=true;clear();}
 return {update:update,wantsArtwork:wantsArtwork,clear:clear,close:close,hideHud:()=>drop('hud'),shadeStatus:()=>shadeStatus};
}
module.exports={create:create};
