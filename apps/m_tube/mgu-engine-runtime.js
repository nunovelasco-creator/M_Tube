'use strict';
// Versioned Store component, independent of the MGU Browser frontend.
// This establishes the installed runtime path, NOT a display/audio grant.
const fs=require('fs'),path=require('path');
const ROOT='/var/opt/mgu-browser-engine/versions/0.1.0/engine';
function locate(io){
 io=io||fs;
 try{
  // Reject redirects and writable parents of the pinned executable tree.
  if(io.realpathSync(ROOT)!==ROOT)return null;
  for(let dir=ROOT;dir!=='/';dir=path.dirname(dir)){
   const st=io.statSync(dir);
   if(!st.isDirectory()||st.uid!==0||(st.mode&0o022)!==0)return null;
  }
  const binary=path.join(ROOT,'chromium'),sandbox=path.join(ROOT,'chrome-sandbox');
  const loader=path.join(ROOT,'lib/ld-linux-x86-64.so.2');
  for(const file of [binary,sandbox,loader]){
   const actual=io.realpathSync(file);
   if(actual.indexOf(ROOT+'/')!==0)return null;
   const s=io.statSync(actual);
   if(!s.isFile()||s.uid!==0||(s.mode&0o022)!==0)return null;
   io.accessSync(actual,fs.constants.X_OK);
  }
  const st=io.lstatSync(sandbox);
  if(!st.isFile()||st.uid!==0||(st.mode&0o7777)!==0o4755)return null;
  const env={CHROME_DEVEL_SANDBOX:sandbox};
  // This file is optional across releases; if present, use only the immutable
  // component's own font configuration, not a file in the application data.
  const fonts=path.join(ROOT,'fonts.conf');
  try{const p=io.realpathSync(fonts),s=io.statSync(p);if(p.indexOf(ROOT+'/')===0&&s.isFile()&&s.uid===0&&!(s.mode&0o022))env.FONTCONFIG_FILE=p;}catch(e){}
  return {version:'0.1.0',binary:binary,environment:env};
 }catch(e){return null;}
}
module.exports={ROOT:ROOT,locate:locate};
