'use strict';
// Horizontal M tricolour interpolation shared by native cards and app UI.
const colors=[[81,183,231],[38,84,169],[229,43,67]];
function draw(cv,x,y,w,h,ratio,rgba){
 w=Math.max(0,Math.floor(w));h=Math.max(1,Math.floor(h));if(!w||!Number.isFinite(ratio))return;
 const full=Math.max(0,Math.min(w,Math.round(w*ratio)));
 cv.fillRect(x,y,w,h,rgba?[210,222,239,130]:'#35475a');
 const bands=Math.min(48,full);
 for(let i=0;i<bands;i++){
  const a=Math.floor(full*i/bands),b=Math.floor(full*(i+1)/bands),t=bands===1?0:i/(bands-1)*2,k=Math.min(1,Math.floor(t)),f=t-k;
  const c=colors[k].map((v,j)=>Math.round(v+(colors[k+1][j]-v)*f));
  cv.fillRect(x+a,y,b-a,h,rgba?c.concat(255):'#'+c.map(n=>('0'+n.toString(16)).slice(-2)).join(''));
 }
}
module.exports={draw};
