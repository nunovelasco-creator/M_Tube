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
function draw(cv,prefs,pt,label,pageY,ink,muted,only){
 state(prefs,pt).filter(t=>!only||t.id===only).forEach((t,i)=>{
  const area={x:246+672*i,y:pageY(204),w:only?1320:648,h:pageY(470)-pageY(204)},outer=fit(t.scene,area);
  label(t.name,area.x,pageY(192),21,ink);
  cv.fillRect(outer.x,outer.y,outer.w,outer.h,'#101722');
  const r=t.rect,m=t.card;
  if(!r||!m){
   label(pt?'Sem informação':'No information',outer.x+12,outer.y+28,17,muted);return;
  }
  const x=outer.x+Math.round(r.x*outer.k),y=outer.y+Math.round(r.y*outer.k),w=Math.round(r.w*outer.k),h=Math.round(r.h*outer.k);
  if(m.shadow){
   const shade=require('./kombi-shade'),full=!m.hud&&shade.fullGeometry(prefs),g=full?{x:Math.round(full.x*outer.k),y:Math.round(full.y*outer.k),w:Math.max(1,Math.round(full.w*outer.k)),h:Math.max(1,Math.round(full.h*outer.k)),opacity:full.opacity}:shade.geometry(Math.max(1,w),Math.max(1,h),{transparency:m.hudShadeTransparency});
   const sx=full?outer.x:x,sy=full?outer.y:y;
   if(g.opacity>0){for(let yy=0;yy<g.h;yy+=3)for(let xx=0;xx<g.w;xx+=3){
    const a=g.opacity*Math.sin(Math.PI*xx/g.w)*Math.sin(Math.PI*yy/g.h);
    const mix=(base,art)=>Math.round(base*(1-a)+art*a).toString(16).padStart(2,'0');
    const rgb='#'+mix(16,54)+mix(23,84)+mix(34,123);
    cv.fillRect(sx+g.x+xx,sy+g.y+yy,Math.min(3,g.w-xx),Math.min(3,g.h-yy),rgb);
   }}
  }
  if(!m.hud){
   const size=m.cover?Math.max(1,Math.min(Math.floor(h*.34),Math.floor(w*.38))):0;
   if(size){const cx=x+Math.round((w-size)/2),cy=y+Math.round(h*.09);cv.fillRect(cx,cy,size,size,'#223753');cv.fillRect(cx,cy+Math.floor(size*.56),size,Math.max(1,Math.floor(size*.22)),'#66b8e4');}
   const centered=(s,f,yy)=>{const max=Math.max(1,Math.floor(w/(f*.61)));s=s.slice(0,max);label(s,x+Math.max(0,Math.round((w-s.length*f*.61)/2)),y+Math.round(h*yy),f,'#f3f6fb');};
   if(m.progress){centered(m.title,Math.max(8,Math.floor(h*.12)),size ? .57 : .29);centered(m.artist,Math.max(8,Math.floor(h*.09)),size ? .70 : .47);centered('1:15 / 3:00',Math.max(8,Math.floor(h*.075)),.82);const bw=Math.max(1,Math.floor(w*.76));require('./m-progress').dual(cv,x+Math.round((w-bw)/2),y+Math.floor(h*.89),bw,Math.max(2,Math.round(h*.035)),m.ratio,{loaded:8,capacity:12},false,m.progressColor,m.bufferColor);}
   return;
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
