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
// Only use thumbnails on Google's own approved image hosts, for this result ID.
function safeURL(raw,id){
 if(!validId(id)||typeof raw!=='string'||raw.length>1024)return null;
 try{
  const u=new (require('url').URL)(raw);
  if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||!(/^(?:i[1-4]?\.ytimg\.com|img\.youtube\.com)$/i.test(u.hostname)))return null;
  const parts=u.pathname.split('/');
  if(parts.length!==4||parts[1]!=='vi'||parts[2]!==id||!/^[-a-zA-Z0-9_]+\.jpg$/.test(parts[3]))return null;
  return u.href;
 }catch(e){return null;}
}
async function thumbnail(id,allowed,transport,supplied,onJpeg){
 if(!validId(id))throw Error('Invalid video id');
 const path='/vi/'+id+'/mqdefault.jpg';
 const urls=Array.from(new Set([safeURL(supplied,id),'https://i.ytimg.com'+path,'https://img.youtube.com'+path].filter(Boolean)));
 let last;
 for(const url of urls){
  if(!allowed())throw Error('Thumbnail cancelled');
  try{const jpeg=await net.fetchBytes({url:url,mime:['image/jpeg'],limit:256*1024,allowed:allowed,transport:transport,timeout:6500}).promise;const image=pixels(jpeg);if(!allowed())throw Error('Thumbnail cancelled');if(typeof onJpeg==='function')try{onJpeg(jpeg);}catch(e){}return image;}
  catch(e){last=e;}
 }
 throw last||Error('Thumbnail unavailable');
}
module.exports={validId:validId,safeURL:safeURL,thumbnail:thumbnail,pixels:pixels};
