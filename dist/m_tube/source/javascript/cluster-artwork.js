'use strict';
// Bounded, one-track artwork cache, separate from visible MGU thumbnails so an
// already-authorized cluster card may refresh while the app UI is in background.
const source=require('./thumbnail-source');
function create(o){
 const fetch=o.fetch||((id,allowed,url)=>source.thumbnail(id,allowed,undefined,url));
 let current=null,running=null,closed=false,version=0;
 function refresh(){if(!closed)try{o.change();}catch(e){}}
 function validImage(v){return v&&Number.isInteger(v.w)&&Number.isInteger(v.h)&&v.w>=1&&v.h>=1&&v.w<=320&&v.h<=180&&v.data instanceof Uint8Array&&v.data.length===v.w*v.h*4;}
 function forTrack(item){
  if(closed||!item||item.localProbe||!source.validId(item.id)){clear();return null;}
  if(!current||current.id!==item.id)current={id:item.id,url:source.safeURL(item.thumbnail,item.id),started:false,art:null};
  if(!running&&!current.started){
   const work=current;work.started=true;running=work;
   const allowed=()=>{try{return !closed&&current===work&&o.allowed(work.id)===true;}catch(e){return false;}};
   Promise.resolve().then(()=>{if(allowed())return fetch(work.id,allowed,work.url);}).then(img=>{
    if(allowed()&&validImage(img))work.art={id:work.id,image:{w:img.w,h:img.h,data:img.data},version:++version};
   }).then(finish,finish);
   function finish(){running=null;refresh();}
  }
  return current.art;
 }
 function clear(){current=null;}
 function close(){closed=true;clear();}
 return {forTrack:forTrack,clear:clear,close:close};
}
module.exports={create:create};
