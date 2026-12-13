'use strict';
const child=require('child_process'),path=require('path');
const deps=require('./resolver'),media=require('./online-audio');
const max=3*1024*1024;
const kinds=['metadata-missing','different-video','not-publicly-playable','direct-metadata','segmented-metadata','no-direct-format'];
function start(id,o){
 if(typeof id!=='string'||!/^[A-Za-z0-9_-]{11}$/.test(id))throw Error('Invalid video id');
 let closed=false,task=null,process=null,timer,watch;
 const allowed=()=>{try{return !closed&&o.allowed()===true;}catch(e){return false;}};
 let finish;
 const promise=new Promise((yes,no)=>{
  finish=(err,value)=>{
   if(closed)return;closed=true;clearTimeout(timer);clearInterval(watch);
   if(task)task.cancel();if(process){try{process.kill('SIGKILL');}catch(e){}}
   if(err)no(err);else yes(value);
  };
  if(!allowed()){finish(Error('Video metadata request cancelled'));return;}
  timer=setTimeout(()=>finish(Error('Video metadata deadline')),18000);
  watch=setInterval(()=>{if(!allowed())finish(Error('Video metadata request cancelled'));},100);
  try{
   task=media.fetchBytes({url:'https://www.youtube.com/watch?v='+id,allowed:allowed,transport:o.transport,
    mime:['text/html'],limit:max,timeout:14000});
   task.promise.then(b=>{
    task=null;if(!allowed()){finish(Error('Video metadata request cancelled'));return;}
    const binary=deps.dependencies(o.dependencies).qjs;
    const script=path.join(__dirname,'qjs-public-page.js');
    try{
     process=child.execFile(binary,['--std','--memory-limit','33554432',script],{
      env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'},timeout:3000,maxBuffer:16384,killSignal:'SIGKILL'
     },(err,stdout)=>{
      process=null;if(err){finish(Error('QuickJS metadata worker failed'));return;}
      if(!allowed()){finish(Error('Video metadata request cancelled'));return;}
      try{
       const r=JSON.parse(stdout);if(kinds.indexOf(r.kind)<0)throw Error();
       const f=r.formats;
       if(f!==undefined&&(!Number.isInteger(f)||f<0||f>1000))throw Error();
       const result=f===undefined?{kind:r.kind}:{kind:r.kind,formats:f};
       if(o.includePage===true&&r.kind==='segmented-metadata'){
        // Kept in memory only, never sent to the UI or printed.
        Object.defineProperty(result,'page',{value:b});
       }
       finish(null,result);
      }catch(e){finish(Error('QuickJS metadata reply invalid'));}
     });
     process.stdin.on('error',()=>{});
     process.stdin.end(JSON.stringify({id:id,html:b.toString('utf8')}));
    }catch(e){finish(Error('QuickJS metadata worker unavailable'));}
   },e=>{task=null;finish(e);});
  }catch(e){finish(e);}
 });
 return {promise:promise,cancel:()=>finish(Error('Video metadata request cancelled'))};
}
module.exports={start:start};
