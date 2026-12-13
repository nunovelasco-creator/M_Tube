'use strict';
// Manage only this application's own marked SABR directories. Never remove
// an active session, unknown directory, symlink or unrelated file.
const fs=require('fs'),path=require('path'),active=new Set(),MARK='mtube-sabr-v1';
function mark(dir){fs.writeFileSync(path.join(dir,'.owner'),MARK,{flag:'wx',mode:0o600});active.add(dir);}
function release(dir){active.delete(dir);try{fs.unlinkSync(path.join(dir,'.owner'));}catch(e){}}
function clear(root){
 let removed=0;
 for(const name of fs.readdirSync(root)){
  if(!/^mtube-sabr-[A-Za-z0-9]{6}$/.test(name))continue;
  const dir=path.join(root,name);if(active.has(dir))continue;
  try{
   if(!fs.lstatSync(dir).isDirectory())continue;
   const files=fs.readdirSync(dir);if(!files.includes('.owner')||files.some(f=>!['.owner','audio.mp4','video.mp4'].includes(f)))continue;
   const marker=path.join(dir,'.owner'),st=fs.lstatSync(marker);
   if(!st.isFile()||st.size!==MARK.length||fs.readFileSync(marker,'utf8')!==MARK)continue;
   if(files.some(f=>!fs.lstatSync(path.join(dir,f)).isFile()))continue;
   // Refuse to touch recently created or potentially active sessions from
   // another instance. Normal Shutdown removes its own files immediately.
   if(Date.now()-st.mtimeMs<24*60*60*1000)continue;
   files.filter(f=>f!=='.owner').forEach(f=>fs.unlinkSync(path.join(dir,f)));
   fs.unlinkSync(marker);fs.rmdirSync(dir);removed++;
  }catch(e){}
 }
 return removed;
}
module.exports={mark,release,clear};
