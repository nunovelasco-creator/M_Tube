'use strict';
const fs=require('fs'),path=require('path');
function normalize(v){return typeof v==='string'?v.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,120):'';}
function create(o){
 const file=path.join(o.dir,'search-history-v1.json'),tmp=file+'.new';let entries=[];
 try{if(fs.statSync(file).size<=16384){const v=JSON.parse(fs.readFileSync(file,'utf8'));if(Array.isArray(v))entries=v.map(normalize).filter(Boolean).slice(0,30);}}catch(e){}
 function save(){try{fs.writeFileSync(tmp,JSON.stringify(entries),{mode:0o600});fs.renameSync(tmp,file);}catch(e){try{fs.unlinkSync(tmp);}catch(e){}}}
 function add(v){v=normalize(v);if(!v)return;entries=[v].concat(entries.filter(q=>q.toLowerCase()!==v.toLowerCase())).slice(0,30);save();}
 function clear(){entries=[];save();}
 return {entries:()=>entries.slice(),add,clear};
}
module.exports={create};
