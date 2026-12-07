'use strict';
// Diagram drawn on the M_Tube settings page only. No renderer client,
// vehicle-service access, real now-playing metadata or output activation.
const model=require('./cluster-media');
const targets=[
 {id:'panel',name:'DKOMBI',scene:{w:1920,h:720}},
 {id:'hud',name:'HUD',scene:{w:800,h:480}}
];
function fit(scene,area){
 const k=Math.min(area.w/scene.w,area.h/scene.h);
 return {x:Math.round(area.x+(area.w-scene.w*k)/2),y:Math.round(area.y+(area.h-scene.h*k)/2),k,
  w:Math.round(scene.w*k),h:Math.round(scene.h*k)};
}
function state(prefs,pt){
 const session={state:'playing',item:{id:'PreviewCard',title:pt?'Faixa de exemplo':'Example track',author:'M_Tube',seconds:180},position:75};
 return targets.map(t=>({...t,rect:model.box(t.id,t.scene,prefs),card:model.content(prefs,t.id,session)}));
}
function draw(cv,prefs,pt,label,pageY,ink,muted){
 state(prefs,pt).forEach((t,i)=>{
  const area={x:246+672*i,y:pageY(204),w:648,h:pageY(470)-pageY(204)},outer=fit(t.scene,area);
  label(t.name,area.x,pageY(192),21,ink);
  cv.fillRect(outer.x,outer.y,outer.w,outer.h,'#101722');
  const r=t.rect,m=t.card;
  if(!r||!m){
   label(pt?'Sem informação':'No information',outer.x+12,outer.y+28,17,muted);return;
  }
  const x=outer.x+Math.round(r.x*outer.k),y=outer.y+Math.round(r.y*outer.k),w=Math.round(r.w*outer.k),h=Math.round(r.h*outer.k);
  if(m.shadow){
   cv.fillRect(x,y,w,h,'#233348');
   cv.fillRect(x+Math.round(w*.45),y+Math.floor(h*.12),Math.floor(w*.5),Math.floor(h*.78),'#374962');
  }
  const cover=m.cover?Math.min(Math.floor(h*.72),Math.floor(w*(m.hud ? .24 : .3))):0;
  if(cover>1){
   const cy=y+Math.round((h-cover)/2);
   cv.fillRect(x+4,cy,cover,cover,'#223753');
   cv.fillRect(x+5,cy+Math.floor(cover*.56),cover-2,Math.max(1,Math.floor(cover*.22)),'#66b8e4');
   cv.fillRect(x+5,cy+Math.floor(cover*.79),cover-2,Math.max(1,Math.floor(cover*.13)),'#db435b');
  }
  if(m.progress||m.showTitle||m.showArtist){
   const tx=x+cover+8,available=Math.max(1,w-cover-14);
   const size=Math.max(8,Math.min(m.hud?40:15,Math.floor(h*(m.hud?(m.textSize==='extra' ? .36 : m.textSize==='large' ? .30 : .23):.24))));
   const maxChars=Math.max(1,Math.floor(available/(size*.61)));
   if(m.showTitle!==false&&(m.progress||m.showTitle))label(m.title.slice(0,maxChars),tx,y+Math.round(h*.30),size,'#f3f6fb');
   if(m.showArtist&&m.artist)label(m.artist.slice(0,maxChars),tx,y+Math.round(h*.52),Math.max(8,Math.floor(size*.65)),'#bacce0');
   if(m.progress&&h>=27)label('1:15 / 3:00'.slice(0,maxChars),tx,y+Math.round(h*.70),m.hud?Math.max(8,Math.floor(size*.72)):9,m.hud?'#f3f6fb':'#bacce0');
   if(m.progress){const yBar=y+Math.floor(h*.8);
   require('./m-progress').dual(cv,tx,yBar,available,Math.max(2,Math.round(h*.042)),m.ratio,{loaded:8,capacity:12},false,m.progressColor,m.bufferColor);}
  }
 });
}
module.exports={state,draw};
