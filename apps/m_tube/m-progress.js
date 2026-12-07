'use strict';
// Horizontal M tricolour interpolation shared by native cards and app UI.
const palette=require('./media-palette');
function draw(cv,x,y,w,h,ratio,rgba,scheme){
 const colors=palette.gradient(scheme||'M');
 w=Math.max(0,Math.floor(w));h=Math.max(1,Math.floor(h));if(!w||!Number.isFinite(ratio))return;
 const full=Math.max(0,Math.min(w,Math.round(w*ratio)));
 cv.fillRect(x,y,w,h,rgba?[210,222,239,100]:'#35475a');
 const bands=Math.min(48,full);
 for(let i=0;i<bands;i++){
  const a=Math.floor(full*i/bands),b=Math.floor(full*(i+1)/bands),t=bands===1?0:i/(bands-1)*2,k=Math.min(1,Math.floor(t)),f=t-k;
  const c=colors[k].slice(0,3).map((v,j)=>Math.round(v+(colors[k+1][j]-v)*f));
  cv.fillRect(x+a,y,b-a,h,rgba?c.concat(255):'#'+c.map(n=>('0'+n.toString(16)).slice(-2)).join(''));
 }
}
function dual(cv,x,y,w,h,ratio,cache,rgba,progressColor,bufferColor){
 draw(cv,x,y,w,h,ratio,rgba,progressColor);
 const bh=Math.max(1,Math.floor(h*.55)),by=y+h+Math.max(1,Math.round(h*.25));
 if(cache&&Number.isFinite(cache.loaded)&&Number.isFinite(cache.capacity)&&cache.capacity>0)draw(cv,x,by,w,bh,cache.loaded/cache.capacity,rgba,bufferColor);
 else cv.fillRect(x,by,w,bh,rgba?[210,222,239,65]:'#25313e');
}
module.exports={draw,dual};
