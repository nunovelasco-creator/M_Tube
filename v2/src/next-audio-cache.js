'use strict';
// A single transient, authorized next-track audio slot in the app's private data dir.
// Never stores provider URLs, tokens or identity on disk; never reuses a prior process' file.
const fs=require('fs'),path=require('path'),crypto=require('crypto');
function create(root,maxBytes,clock){
 if(!path.isAbsolute(root)||!Number.isSafeInteger(maxBytes)||maxBytes<1)throw Error('invalid-cache');
 clock=clock||Date.now;
 const file=path.join(root,'v2-next-audio.bin'),ttl=60000;let slot=null;
 function clear(){slot=null;try{const st=fs.lstatSync(file);if(st.isFile()||st.isSymbolicLink())fs.unlinkSync(file);}catch(e){if(e.code!=='ENOENT')throw e;}}
 clear();
 function put(key,data,allowed){
  if(typeof key!=='string'||!Buffer.isBuffer(data)||data.length<1||data.length>maxBytes||!permit(allowed))return false;
  const tmp=file+'.'+crypto.randomBytes(8).toString('hex')+'.tmp';
  try{fs.writeFileSync(tmp,data,{mode:0o600,flag:'wx'});if(!permit(allowed))return false;fs.renameSync(tmp,file);slot={key,size:data.length,until:clock()+ttl};return true;}
  finally{try{fs.unlinkSync(tmp);}catch(e){}}
 }
 function permit(f){try{return typeof f==='function'&&f()===true;}catch(e){return false;}}
 function get(key,allowed){if(!slot||slot.key!==key||clock()>=slot.until||!permit(allowed)){clear();return null;}
  let fd;try{fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);const st=fs.fstatSync(fd);if(!st.isFile()||st.size!==slot.size||st.size>maxBytes)return null;
   const data=fs.readFileSync(fd);return permit(allowed)&&data.length===slot.size?data:null;
  }finally{if(fd!==undefined)fs.closeSync(fd);clear();}
 }
 return {put,get,clear,stats:()=>({bytes:slot?slot.size:0,limit:maxBytes})};
}
module.exports={create};
