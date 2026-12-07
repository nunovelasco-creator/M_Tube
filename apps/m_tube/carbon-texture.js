'use strict';
// Procedural materials inspired by the five owner-approved references.
// Full backgrounds cached one at a time; preview textures are small and reusable.
const styles=[['m-dashboard','BMW M Ambient Blue'],['m-carbon','BMW M Carbon'],['flow','Carbono Flow'],['blue-flakes','Carbono Blue Flakes'],['weave-duo','Carbono Weave Duo'],['hexa','Hexa Dark'],['midnight','Midnight Blue'],['m-redline','M Redline'],['aurora','Aurora'],['titanium','Titanium'],['m-stripes','M Motorsport'],['obsidian','Obsidian']];
function style(key){return styles.some(s=>s[0]===key)?key:'m-dashboard';}
let photograph=null;try{photograph=require('./bmw-dashboard-photo');}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;}
function hasPhoto(){return !!(photograph&&typeof photograph.full==='string'&&typeof photograph.preview==='string');}
function photoPixels(w,h){if(!hasPhoto())return null;const isPreview=w===320&&h===120;if(!isPreview&&(w!==1600||h!==600))return null;const bytes=Buffer.from(isPreview?photograph.preview:photograph.full,'base64');if(bytes.length>512*1024)throw Error('Oversized photograph');const v=require('./vendor-jpeg')(bytes,{useTArray:true,formatAsRGBA:true,tolerantDecoding:false,maxResolutionInMP:1,maxMemoryUsageInMB:32});if(v.width!==w||v.height!==h||v.data.length!==w*h*4)throw Error('Invalid photograph geometry');return Buffer.from(v.data);}
function hash(x,y){let v=Math.imul(x,374761393)+Math.imul(y,668265263);v=Math.imul(v^(v>>>13),1274126177);return ((v^(v>>>16))>>>0)/4294967295;}
function weave(x,y,pitch){const u=x/pitch,v=y/pitch,ix=Math.floor(u),iy=Math.floor(v),fx=u-ix,fy=v-iy,warp=((ix+iy)%4+4)%4<2,cross=warp?fx:fy,along=warp?fy:fx;
 const crown=Math.pow(Math.max(0,Math.sin(Math.PI*cross)),0.65),filament=.5+.5*Math.cos(cross*2*Math.PI*7),edge=Math.min(1,cross*13,(1-cross)*13),bend=.78+.22*Math.sin(Math.PI*along),highlight=Math.exp(-Math.pow((cross-.31)/.19,2));return 9+edge*(5+14*crown*bend+6*highlight+filament*3);
}
function generate(w,h,key){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>1600*600)throw Error('Invalid carbon texture size');
 key=style(key);if(key==='m-dashboard'){const p=photoPixels(w,h);if(p)return p;key='m-carbon';}const rgba=Buffer.alloc(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const X=x*1600/w,Y=y*600/h,u=X/1600,v=Y/600;
  const light=.72+.28*Math.exp(-Math.pow((u-.32-v*.36)/.36,2));
  let base=weave((X+Y)*.7071,(Y-X)*.7071,10)*light,red=0,blue=3;
  if(key==='flow'){const wave=v-.33-.18*Math.sin(u*5.2);base=weave((X+Y)*.7071,(Y-X)*.7071+40*Math.sin(u*6),12)*.75+22*Math.exp(-Math.pow(wave/.038,2));base*=1-.55*Math.exp(-Math.pow((wave-.085)/.045,2));}
  else if(key==='blue-flakes'){const size=19,ix=Math.floor(X/size),iy=Math.floor(Y/size);let nearest=Infinity,second=Infinity,seed=0;
   for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const a=ix+i,b=iy+j,d=Math.pow(X/size-a-hash(a,b),2)+Math.pow(Y/size-b-hash(b+19,a),2);if(d<nearest){second=nearest;nearest=d;seed=hash(a+7,b+21);}else if(d<second)second=d;}
   base=9+seed*17+Math.min(1,(second-nearest)*5)*7+hash(Math.floor(X),Math.floor(Y))*5;blue=seed>.83?43+seed*22:3;red=seed>.83?-5:0;
  }else if(key==='weave-duo'){const split=u-.55+(v-.5)*.24;base=split<0?weave(X,Y,19):weave((X+Y)*.7071,(Y-X)*.7071,9);blue=split<0?2:17;base*=.7+.3*Math.min(1,Math.abs(split)*40);}
  else if(key==='hexa'){const R=22,a=X/(1.5*R),b=(Y/R/Math.sqrt(3))-a/2;let q=Math.round(a),r=Math.round(b),z=Math.round(-a-b);const da=Math.abs(q-a),db=Math.abs(r-b),dz=Math.abs(z+a+b);if(da>db&&da>dz)q=-r-z;else if(db>dz)r=-q-z;
   const dx=Math.abs(X-1.5*R*q),dy=Math.abs(Y-Math.sqrt(3)*R*(r+q/2)),edge=Math.max(dy/(Math.sqrt(3)*R/2),(dx+dy/Math.sqrt(3))/R);base=edge>.94?7:edge>.84?33:15+14*(1-dy/R);base*=light;blue=5;
  }
  if(key==='midnight'){base=8+22*Math.exp(-Math.pow((u-.72)/.39,2)-Math.pow((v-.12)/.65,2));blue=15+base*.9;}
  else if(key==='m-redline'){const d=Math.abs(v-.74+.48*u);base=8+weave(X,Y,13)*.25+15*Math.exp(-Math.pow(d/.09,2));red=80*Math.exp(-Math.pow(d/.012,2));blue=3;}
  else if(key==='aurora'){const d=v-.4-.26*Math.sin(u*4.8);base=9+23*Math.exp(-Math.pow(d/.2,2));red=12*Math.exp(-Math.pow((d-.1)/.17,2));blue=26+base*.5;}
  else if(key==='titanium'){base=19+13*Math.cos(u*2.7)+4*hash(0,y)+5*Math.sin(Y*.44);blue=6;}
  else if(key==='m-stripes'){const d=u-.72+v*.45;base=9+weave(X,Y,14)*.3;red=70*Math.exp(-Math.pow((d-.1)/.028,2));blue=75*Math.exp(-Math.pow((d+.05)/.028,2))+48*Math.exp(-Math.pow(d/.028,2));}
  else if(key==='obsidian'){base=5+16*Math.exp(-Math.pow((v-.32+.2*u)/.12,2));blue=4;}
  const grain=(hash(x,y)-.5)*2,p=(y*w+x)*4;rgba[p]=Math.max(0,Math.min(255,Math.round(base+red+grain)));rgba[p+1]=Math.max(0,Math.min(255,Math.round(base+1.5+blue*.25+grain)));rgba[p+2]=Math.max(0,Math.min(255,Math.round(base+blue+grain)));rgba[p+3]=255;
 }
 return rgba;
}
function create(record,drop){
 const cache=new Map();
 function remove(key){const id=cache.get(key);if(id===undefined)return;cache.delete(key);record.imageById.delete(id);if(drop)try{drop(id);}catch(e){}}
 function render(cv,key,x,y,w,h,preview){if(!record||!record.imageById||typeof record.setImage!=='function'||typeof cv.image!=='function'&&typeof cv.nativeImage!=='function')return false;
  key=style(key);const cacheKey=(preview?'preview:':'full:')+key;let id=cache.get(cacheKey);
  if(id===undefined){
   if(!preview)Array.from(cache.keys()).filter(k=>k.indexOf('full:')===0).forEach(remove);
   id=0x43415242;while(record.imageById.has(id))id=(id+1)>>>0;
   const photo=key==='m-dashboard'&&hasPhoto();
   const W=preview?320:photo?1600:800,H=preview?120:photo?600:300;
   try{record.setImage(id,W,H,generate(W,H,key));cache.set(cacheKey,id);}catch(e){return false;}
  }
  (cv.image||cv.nativeImage).call(cv,id,x,y,w,h);return true;
 }
 return {draw:(cv,w,h,key)=>render(cv,key,0,0,w,h,false),preview:(cv,key,x,y,w,h)=>render(cv,key,x,y,w,h,true),close:()=>Array.from(cache.keys()).forEach(remove)};
}
module.exports={styles:styles,generate:generate,create:create,hasPhoto:hasPhoto};
