'use strict';
const fs=require('fs');
const path=require('path');
const MAX=400, MAX_BYTES=2*1024*1024;
function clean(v,n){return typeof v==='string'?v.replace(/[\x00-\x1f\x7f]/g,' ').slice(0,n):'';}
function video(v){
 if(!v||typeof v.id!=='string'||!/^[A-Za-z0-9_-]{11}$/.test(v.id))throw Error('Invalid video');
 return {id:v.id,title:clean(v.title,110)||'Untitled',author:clean(v.author,70),authorId:typeof v.authorId==='string'&&/^UC[A-Za-z0-9_-]{22}$/.test(v.authorId)?v.authorId:'',seconds:typeof v.seconds==='number'&&isFinite(v.seconds)?Math.max(0,Math.min(v.seconds,864000)):0};
}
function channel(v){if(!v||typeof v.id!=='string'||!/^UC[A-Za-z0-9_-]{22}$/.test(v.id))throw Error('Invalid channel');return {id:v.id,title:clean(v.title,70)||v.id};}
function blank(){return {schema:1,favorites:[],later:[],playlists:[{id:'saved',name:'',items:[]}],subscriptions:[],history:[],musicHistory:[],selectedVideos:[]};}
function unique(xs,parse,limit){if(!Array.isArray(xs)||xs.length>limit)throw Error('Invalid collection');const out=[],seen=new Set();xs.forEach(x=>{const p=parse(x);if(!seen.has(p.id)){seen.add(p.id);out.push(p);}});return out;}
function validate(v){
 if(!v||v.schema!==1)throw Error('Unsupported library schema');
 const p=blank();p.favorites=unique(v.favorites,video,MAX);p.later=unique(v.later,video,MAX);p.subscriptions=unique(v.subscriptions,channel,MAX);
 p.playlists=unique(v.playlists,x=>{if(!x||typeof x.id!=='string'||!/^[a-z0-9_-]{1,32}$/.test(x.id))throw Error('Invalid playlist');return {id:x.id,name:clean(x.name,60),items:unique(x.items,video,MAX)};},20);
 if(!p.playlists.some(x=>x.id==='saved'))p.playlists.unshift({id:'saved',name:'',items:[]});
 if(p.playlists.length>20)throw Error('Too many playlists');
 const historyEntry=x=>{const y=video(x);y.position=typeof x.position==='number'&&isFinite(x.position)?Math.max(0,Math.min(x.position,y.seconds||864000)):0;y.at=Number.isSafeInteger(x.at)&&x.at>=0?x.at:0;y.completed=x.completed===true;return y;};
 p.selectedVideos=unique(v.selectedVideos===undefined?(p.playlists.find(x=>x.id==='saved')||{items:[]}).items:v.selectedVideos,video,MAX);
 p.history=unique(v.history,historyEntry,MAX);p.musicHistory=unique(v.musicHistory===undefined?[]:v.musicHistory,historyEntry,MAX);
 return p;
}
function createLibrary(opts){
 const io=opts.fs||fs,dir=opts.dir,file=path.join(dir,'library-v1.json');
 let data=blank(),loadError=false;
 try{const st=io.statSync(file);if(st.size>MAX_BYTES)throw Error('Library too large');data=validate(JSON.parse(io.readFileSync(file,'utf8')));}catch(e){if(e.code!=='ENOENT')loadError=true;}
 function snapshot(){return JSON.parse(JSON.stringify(data));}
 function save(next){
  const valid=validate(next),body=JSON.stringify(valid);
  if(Buffer.byteLength(body,'utf8')>MAX_BYTES)throw Error('Library too large');
  if(loadError)throw Error('Library recovery required');
  const temp=file+'.new';let fd;
  try{fd=io.openSync(temp,'wx',0o600);io.writeFileSync(fd,body,'utf8');io.fsyncSync(fd);io.closeSync(fd);fd=undefined;io.renameSync(temp,file);}
  catch(e){if(fd!==undefined){try{io.closeSync(fd);}catch(x){}}if(e.code!=='EEXIST'){try{io.unlinkSync(temp);}catch(x){}}throw e;}
  data=valid;
 }
 function toggle(arr,item){const i=arr.findIndex(x=>x.id===item.id);if(i>=0){arr.splice(i,1);return false;}if(arr.length>=MAX)throw Error('Collection full');arr.unshift(item);return true;}
 function toggleVideo(kind,v){if(kind!=='favorites'&&kind!=='later')throw Error('Invalid collection');const next=snapshot(),added=toggle(next[kind],video(v));save(next);return added;}
 function togglePlaylist(id,v){const next=snapshot(),p=next.playlists.find(x=>x.id===id);if(!p)throw Error('Unknown playlist');const added=toggle(p.items,video(v));save(next);return added;}
 function createPlaylist(id,name){const next=snapshot();if(next.playlists.some(x=>x.id===id)||!clean(name,60).trim())throw Error('Invalid playlist');next.playlists.push({id:id,name:name,items:[]});save(next);}
 function toggleSubscription(v){const next=snapshot(),added=toggle(next.subscriptions,channel(v));save(next);return added;}
 function recordPlayback(v,position,at,kind,completed){const next=snapshot(),p=video(v);if(typeof position!=='number'||!isFinite(position)||position<0||!Number.isSafeInteger(at)||at<0)throw Error('Invalid playback progress');const key=kind==='audio'?'musicHistory':'history';next[key]=next[key].filter(x=>x.id!==p.id);p.position=position;p.at=at;p.completed=completed===true;next[key].unshift(p);next[key]=next[key].slice(0,MAX);save(next);}
 function addSelected(v){const next=snapshot(),p=video(v);next.selectedVideos=[p].concat(next.selectedVideos.filter(x=>x.id!==p.id)).slice(0,MAX);save(next);return true;}
 return {addSelected,snapshot:snapshot,loadError:()=>loadError,toggleVideo:toggleVideo,togglePlaylist:togglePlaylist,createPlaylist:createPlaylist,toggleSubscription:toggleSubscription,recordPlayback:recordPlayback,clearMusicHistory:()=>{const n=snapshot();n.musicHistory=[];save(n);},clearHistory:()=>{const n=snapshot();n.history=[];n.musicHistory=[];save(n);}};
}
module.exports={createLibrary:createLibrary,validate:validate,video:video};
