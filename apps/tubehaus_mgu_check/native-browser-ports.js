'use strict';
// Qualify the existing, unprivileged system PCM endpoint. No launcher, privilege
// changes, driver installation, lock repair or takeover of another client.
const fs=require('fs'),path=require('path'),engine=require('./mgu-engine-runtime');
const lock='/run/smartx/smartx_CarLifeMedia_CF_48_STEREO_p.lock';
function qualify(o){
 o=o||{};const io=o.fs||fs,proc=o.process||process;
 try{
  if(typeof proc.getuid!=='function'||proc.getuid()===0||typeof proc.getgroups!=='function'||typeof proc.getgid!=='function')return null;
  const lines=io.readFileSync('/etc/group','utf8').split('\n').filter(l=>l.split(':')[0]==='mgu_alsa');
  if(lines.length!==1)return null;
  const gid=Number(lines[0].split(':')[2]);
  if(!Number.isInteger(gid)||gid<=0||[proc.getgid()].concat(proc.getgroups()).indexOf(gid)<0)return null;
  const dir=io.lstatSync('/run/smartx');if(!dir.isDirectory()||dir.isSymbolicLink())return null;
  try{
   const st=io.lstatSync(lock);
   if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.gid!==gid||(st.mode&0o7777)!==0o660)return null;
   io.accessSync(lock,fs.constants.R_OK|fs.constants.W_OK);
  }catch(e){if(!e||e.code!=='ENOENT')return null;io.accessSync('/run/smartx',fs.constants.W_OK|fs.constants.X_OK);}
  for(const entry of ['/usr/bin/aplay','/bin/aplay']){
   try{
    const p=io.realpathSync(entry);
    if(!/^\/(?:usr\/)?bin\/aplay$/.test(p))continue;
    for(let d=path.dirname(p);d!=='/';d=path.dirname(d)){
     const st=io.statSync(d);if(!st.isDirectory()||st.uid!==0||(st.mode&0o022))throw Error('Untrusted system binary parent');
    }
    const st=io.statSync(p);if(!st.isFile()||st.uid!==0||(st.mode&0o6022))continue;
    io.accessSync(p,fs.constants.X_OK);
    return {binary:p,gid:gid};
   }catch(e){}
  }
 }catch(e){}
 return null;
}
function create(ctx,display,o){
 o=o||{};
 if(!ctx||!ctx.signals||typeof ctx.signals.proxy!=='function'||typeof ctx.signals.call!=='function'||!display||display.verified!==true||typeof display.canPresentVideo!=='function')return null;
 const runtime=(o.locate||engine.locate)(),pcm=qualify(o);
 if(!runtime||!pcm)return null;
 return {verified:true,pcmRuntime:{verified:true,binary:pcm.binary,canPlayAudio:()=>{
  const now=qualify(o);return !!(now&&now.binary===pcm.binary&&now.gid===pcm.gid);
 }},width:480,height:270};
}
module.exports={qualify:qualify,create:create};
