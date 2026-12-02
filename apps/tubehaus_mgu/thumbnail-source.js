'use strict';
// A direct, bounded YouTube thumbnail request. No Bube socket or external image service.
const net=require('./online-audio'),decode=require('./vendor-jpeg');
const ID=/^[A-Za-z0-9_-]{11}$/;
function validId(id){return typeof id==='string'&&ID.test(id);}
function pixels(buf){
 if(!Buffer.isBuffer(buf)||buf.length<4||buf.length>256*1024||buf[0]!==255||buf[1]!==216)throw Error('Invalid JPEG');
 const v=decode(buf,{useTArray:true,formatAsRGBA:true,tolerantDecoding:false,maxResolutionInMP:0.25,maxMemoryUsageInMB:12});
 if(!Number.isInteger(v.width)||!Number.isInteger(v.height)||v.width<1||v.height<1||v.width>640||v.height>480||v.data.length!==v.width*v.height*4)throw Error('Invalid image dimensions');
 const scale=Math.min(1,320/v.width,180/v.height),w=Math.max(1,Math.floor(v.width*scale)),h=Math.max(1,Math.floor(v.height*scale)),out=Buffer.alloc(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const p=(Math.floor(y*v.height/h)*v.width+Math.floor(x*v.width/w))*4;
  const j=(y*w+x)*4;out[j]=v.data[p];out[j+1]=v.data[p+1];out[j+2]=v.data[p+2];out[j+3]=255;
 }
 return {w:w,h:h,data:out};
}
function thumbnail(id,allowed,transport){
 if(!validId(id))return Promise.reject(Error('Invalid video id'));
 try{return net.fetchBytes({url:'https://i.ytimg.com/vi/'+id+'/mqdefault.jpg',mime:['image/jpeg'],limit:256*1024,allowed:allowed,transport:transport}).promise.then(pixels);}
 catch(e){return Promise.reject(e);}
}
module.exports={validId:validId,thumbnail:thumbnail,pixels:pixels};
