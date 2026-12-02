'use strict';
// Metadata only; no extraction, downloads or media-stream URLs.
const https=require('https');
const uplink=require('./uplink');
const URL=require('url').URL;
const LIMIT=512*1024;
function clean(s,n){return typeof s==='string'?s.replace(/[\x00-\x1f\x7f]/g,' ').slice(0,n):'';}
function normalize(rows){
 if(!Array.isArray(rows))throw Error('Unexpected catalog response');
 return rows.filter(x=>x&&x.type==='video'&&typeof x.videoId==='string'&&/^[A-Za-z0-9_-]{11}$/.test(x.videoId)).slice(0,40).map(x=>({id:x.videoId,title:clean(x.title,110)||'Untitled',author:clean(x.author,70),authorId:typeof x.authorId==='string'&&/^UC[A-Za-z0-9_-]{22}$/.test(x.authorId)?x.authorId:'',seconds:Number.isFinite(x.lengthSeconds)&&x.lengthSeconds>=0?Math.min(x.lengthSeconds,864000):0}));
}
function endpoint(base,query){
 const u=new URL(base);
 if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error('Use an HTTPS server URL without credentials');
 if(u.pathname.slice(-1)!=='/')u.pathname+='/';
 const dest=new URL('api/v1/search',u);
 dest.searchParams.set('q',String(query).slice(0,120));
 dest.searchParams.set('type','video');
 return dest;
}
function search(base,q){
 const dest=endpoint(base,q);
 let req=null,closed=false,deadline=null,finish;
 const promise=new Promise((resolve,reject)=>{
  finish=(err,value)=>{if(closed)return;closed=true;clearTimeout(deadline);if(err)reject(err);else resolve(value);};
  // Reuse existing system network / mgu-uplink; no Wi-Fi management.
  // Options-object form for compatibility with the native Node 8 runtime.
  req=https.get({hostname:dest.hostname,port:dest.port||443,path:dest.pathname+dest.search,headers:{Accept:'application/json'},rejectUnauthorized:true,agent:false,lookup:uplink.lookup},res=>{
   if(res.statusCode!==200){res.destroy();finish(Error('Server returned HTTP '+res.statusCode));return;}
   let size=0,parts=[];
   res.on('data',b=>{size+=b.length;if(size>LIMIT){res.destroy();finish(Error('Catalog response exceeds limit'));return;}parts.push(b);});
   res.on('end',()=>{try{finish(null,normalize(JSON.parse(Buffer.concat(parts).toString('utf8'))));}catch(e){finish(e);}});
   res.on('error',finish);res.on('aborted',()=>finish(Error('Catalog response aborted')));
  });
  req.on('error',finish);
  deadline=setTimeout(()=>{finish(Error('Catalog timeout'));req.destroy();},8000);
 });
 return {promise:promise,cancel:()=>{finish(Error('Cancelled'));if(req)req.destroy();}};
}
module.exports={normalize:normalize,endpoint:endpoint,search:search};
