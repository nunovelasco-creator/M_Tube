'use strict';
const assert=require('assert'),m=require('../apps/tubehaus_mgu_check/native-browser-ports');
function fixture(o){
 o=o||{};const stat=(x)=>Object.assign({uid:0,gid:50,mode:0o755,nlink:1,isFile:()=>true,isDirectory:()=>false,isSymbolicLink:()=>false},x);
 const io={readFileSync:()=> 'mgu_alsa:x:50:\n',realpathSync:p=>p,accessSync(){},lstatSync(p){
  if(p==='/run/smartx')return stat({isFile:()=>false,isDirectory:()=>true});
  return stat({mode:o.badLock?0o666:0o660,gid:50,nlink:o.link?2:1,isSymbolicLink:()=>!!o.symlink});
 },statSync(p){return /\/aplay$/.test(p)?stat({mode:o.badBinary?0o4777:0o755}):stat({isDirectory:()=>true,isFile:()=>false});}};
 return {fs:io,process:{getuid:()=>o.root?0:3911,getgid:()=>42,getgroups:()=>o.noGroup?[]:[50]},locate:()=>o.noBrowser?null:{binary:'/pinned/chromium'}};
}
const ctx={signals:{proxy(){},call(){}}},display={verified:true,canPresentVideo:()=>true};
assert.deepStrictEqual(m.qualify(fixture()),{binary:'/usr/bin/aplay',gid:50});
for(const k of ['root','noGroup','badLock','link','symlink','badBinary'])assert.strictEqual(m.create(ctx,display,fixture({[k]:true})),null,k);
assert.strictEqual(m.create(ctx,display,fixture({noBrowser:true})),null);
assert.strictEqual(m.create(ctx,{verified:false},fixture()),null);
const options={},p=m.create(ctx,display,fixture(options));assert(p&&p.verified&&p.pcmRuntime.canPlayAudio());options.badLock=true;assert(!p.pcmRuntime.canPlayAudio());
console.log('Native browser selection: existing unprivileged PCM rights only; root, missing group, unsafe binary or lock rejected, and access revocation detected.');
