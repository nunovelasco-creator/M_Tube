'use strict';
// A separate same-origin adapter for operator-approved media, not an upstream TubeHaus API.
const net=require('./online-audio');
const URL=require('url').URL;
function baseUrl(value){
 const u=new URL(String(value));if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error('HTTPS server required');
 if(!u.pathname.endsWith('/'))u.pathname+='/';return u;
}
function endpoint(base,id){
 if(typeof id!=='string'||!/^[A-Za-z0-9_-]{11}$/.test(id))throw Error('Invalid video id');
 return new URL('mgu/video/'+id,baseUrl(base));
}
function normalize(base,item,raw){
 const u=baseUrl(base),prefix=new URL('mgu/media/'+item.id+'/',u);
 if(!raw||raw.schema!==1||raw.id!==item.id||raw.authorized!==true||!Number.isFinite(raw.seconds)||raw.seconds<=0||raw.seconds>10)throw Error('Unsupported or unauthorized clip');
 function link(value,file){if(typeof value!=='string'||value.length>2048)throw Error('Invalid media reference');const p=new URL(value,u);if(p.href!==new URL(file,prefix).href)throw Error('Unexpected media origin or path');return p.href;}
 const audio=link(raw.audioUrl,'audio.wav'),video=link(raw.videoTs,'clip.ts');
 return {id:item.id,title:item.title,author:item.author||'',seconds:raw.seconds,video:video,videoFormat:'ts',audio:audio,audioUrl:audio};
}
function resolve(base,item,allowed){
 const req=net.fetchBytes({url:endpoint(base,item.id).href,mime:['application/json'],limit:32768,allowed:allowed});
 return {cancel:req.cancel,promise:req.promise.then(b=>normalize(base,item,JSON.parse(b.toString('utf8'))))};
}
module.exports={baseUrl:baseUrl,endpoint:endpoint,normalize:normalize,resolve:resolve};
