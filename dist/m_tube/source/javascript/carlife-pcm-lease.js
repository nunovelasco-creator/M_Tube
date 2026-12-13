'use strict';
// Candidate adapter. Qualification and authorization must come from the
// platform, not the mere existence of a matching source or a binary.
const DEVICE='plug:smartx:CarLifeMedia_CF_48_STEREO';
const AM='org.genivi.am.commandinterface.CommandControl';
function id(n){return Number.isInteger(n)&&n>=0&&n<=65535;}
function rows(reply,keys){if(Array.isArray(reply)&&reply.length<=256)return reply;if(!reply||reply.amError!==undefined&&reply.amError!==0&&reply.amError!=='E_OK')throw Error('bube-audio-route-unavailable');for(const k of keys)if(Array.isArray(reply[k])&&reply[k].length<=256)return reply[k];throw Error('bube-audio-route-unavailable');}
function avail(r){const a=r.availability;return [1,'A_AVAILABLE'].includes(a&&typeof a==='object'?a.availability:a);}
function live(r){return ![4,'CS_DISCONNECTED'].includes(r.connectionState);}
// Read-only preflight under the actual application identity. Never change
// groups, locks, source availability or the platform's audio arbitration.
function smartxPreflight(fs,proc){
 const dir='/run/smartx',lock=dir+'/smartx_CarLifeMedia_CF_48_STEREO_p.lock';
 try{
  const d=fs.lstatSync(dir);
  if(!d.isDirectory())return 'PCM_SMARTX_DIRECTORY_INVALID';
  const gids=typeof proc.getgroups==='function'?proc.getgroups():[];
  const gid=typeof proc.getegid==='function'?proc.getegid():null;
  if(gid!==d.gid&&!gids.includes(d.gid))return 'PCM_SMARTX_GROUP_MISSING';
  fs.accessSync(dir,fs.constants.X_OK);
 }catch(e){return 'PCM_SMARTX_DIRECTORY_INACCESSIBLE';}
 try{
  const st=fs.lstatSync(lock);
  if(!st.isFile()||st.nlink!==1||(st.mode&0o777)!==0o660)return 'PCM_CARLIFE_LOCK_MODE';
  fs.accessSync(lock,fs.constants.R_OK|fs.constants.W_OK);
 }catch(e){return e&&e.code==='ENOENT'?'PCM_CARLIFE_LOCK_MISSING':'PCM_CARLIFE_LOCK_ACCESS';}
 return null;
}
function create(o){
 if(!o||(o.qualified!==true&&o.experimental!==true)||typeof o.permitted!=='function'||!o.sig||typeof o.sig.proxy!=='function'||typeof o.sig.call!=='function')return null;
 let busy=false;
 async function acquire(spec){
  if(busy||!spec||typeof spec.allowed!=='function'||spec.usage!=='music')throw Error('bube-audio-route-unavailable');
  const permitted=()=>{try{return o.permitted()===true&&spec.allowed()===true;}catch(e){return false;}};
  if(!permitted())throw Error('bube-audio-route-unavailable');
  const trace=c=>{if(typeof spec.log==='function')try{spec.log(c);}catch(e){}};
  if(o.experimental===true){
   // Do not create, repair or change a shared SmartX lock.
   const issue=smartxPreflight(require('fs'),process);if(issue){trace(issue);trace('PCM_CARLIFE_LOCK_UNQUALIFIED');throw Error('bube-audio-route-unavailable');}
  }
  busy=true;let p,src,dst,conn=null,timer=null,stamp=0,closed=false,checking=false,lost=false,cleanup;
  const call=(m,a)=>o.sig.call(p,m,a||{},2000);
  const check=()=>{if(closed||!permitted())throw Error('bube-audio-route-unavailable');};
  async function current(){let v;
   if(p&&typeof p.getValue==='function')try{v=rows(await p.getValue('listOfMainConnections',1200),['listOfMainConnections','listConnections','listMainConnections']);}catch(e){}
   if(!v)v=rows(await call('getListMainConnections'),['listOfMainConnections','listConnections','listMainConnections']);
   if(v.some(r=>!r||!id(r.sourceID)||!id(r.sinkID)||!id(r.mainConnectionID)||r.connectionState===undefined))throw Error('bube-audio-route-unavailable');return v;
  }
  const same=r=>r.mainConnectionID===conn&&r.sourceID===src&&r.sinkID===dst;
  const connected=r=>same(r)&&[2,'CS_CONNECTED'].includes(r.connectionState);
  const foreign=rs=>rs.some(r=>live(r)&&!same(r)&&(r.sourceID===src||r.sinkID===dst));
  function owns(){return !closed&&!lost&&permitted()&&conn!==null&&stamp>0&&Date.now()-stamp<1500;}
  function release(){if(cleanup)return cleanup;closed=true;stamp=0;clearInterval(timer);
   cleanup=(async()=>{try{if(p&&conn!==null&&!lost){const rs=await current();if(rs.some(same)){await call('disconnect',{mainConnectionID:conn});}}}finally{if(p&&typeof p.shutdown==='function')await Promise.resolve(p.shutdown()).catch(()=>{});busy=false;}})();return cleanup;
  }
  async function poll(){if(checking||closed)return;checking=true;try{if(!permitted()){stamp=0;return;}const rs=await current();if(!rs.some(connected)||foreign(rs)){stamp=0;if(!rs.some(same))lost=true;return;}stamp=Date.now();}catch(e){stamp=0;}finally{checking=false;}}
  try{
   p=await o.sig.proxy(AM,'1');check();
   const sources=rows(await call('getListMainSources'),['listMainSources']);check();const sinks=rows(await call('getListMainSinks'),['listMainSinks']);check();
   const ss=sources.filter(r=>r&&r.name==='CarLifeMedia'),ds=sinks.filter(r=>r&&/^mediasink.?front$/i.test(r.name||''));
   if(ss.length!==1||ds.length!==1||!id(ss[0].sourceID)||!id(ds[0].sinkID)||!avail(ss[0])||!avail(ds[0])){trace('PCM_CARLIFE_UNAVAILABLE');throw Error('bube-audio-route-unavailable');}
   src=ss[0].sourceID;dst=ds[0].sinkID;
   if(sources.filter(r=>r&&r.sourceID===src).length!==1||sinks.filter(r=>r&&r.sinkID===dst).length!==1||foreign(await current())){trace('PCM_CARLIFE_OCCUPIED');throw Error('bube-audio-route-unavailable');}check();
   const r=await call('connect',{sourceID:src,sinkID:dst});
   if(!r||![0,'E_OK'].includes(r.amError)||!id(r.mainConnectionID))throw Error('bube-audio-route-unavailable');
   conn=r.mainConnectionID;check();
   for(let i=0;i<20;i++){const rs=await current();check();if(rs.some(x=>x.mainConnectionID===conn&&!same(x))){lost=true;throw Error('bube-audio-route-unavailable');}
    if(foreign(rs))throw Error('bube-audio-route-unavailable');
    if(rs.some(connected)){stamp=Date.now();timer=setInterval(poll,200);trace('PCM_CARLIFE_CONNECTED');return {device:DEVICE,owns,release};}
    await new Promise(r=>setTimeout(r,150));
   }throw Error('bube-audio-route-unavailable');
  }catch(e){await release().catch(()=>{});throw Error('bube-audio-route-unavailable');}
 }
 return {verified:true,experimental:o.experimental===true,preflight:()=>o.experimental===true?smartxPreflight(require('fs'),process):null,acquire};
}
module.exports={create,DEVICE,smartxPreflight};
