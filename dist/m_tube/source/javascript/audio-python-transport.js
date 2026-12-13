'use strict';
// HTTPS is terminated in Python with the existing CA and app-owned CONNECT
// proxy. One request, same URL and headers; the normal redirect and spool
// validators still apply. No signed URL or proxy credential appears in argv.
const cp=require('child_process'),path=require('path'),E=require('events'),PassThrough=require('stream').PassThrough;
function create(o){
 const deps=o.dependencies||require('./resolver').dependencies();
 return {get(opts,receive){
  const q=new E();let bridge,child,body,closed=false,failed=false,meta=false,header=Buffer.alloc(0),exited=false,stdoutEnded=false,code=null,stderr='',detail=null;
  const allowed=()=>{try{return !closed&&o.allowed()===true;}catch(e){return false;}};
  function destroy(){if(closed)return;closed=true;if(body&&!body.destroyed)body.destroy();if(child&&!exited)try{child.kill('SIGKILL');}catch(e){}if(bridge)bridge.stop();q.emit('close');}
  q.destroy=destroy;q.setTimeout=()=>q;
  function fault(){if(closed||failed)return;failed=true;const e=Error(detail||'audio-python-transfer');if(body)body.emit('error',e);else q.emit('error',e);destroy();}
  function complete(){if(closed||!stdoutEnded||!exited)return;if(code!==0||!meta){fault();return;}body.end();if(bridge)bridge.stop();q.emit('close');}
  process.nextTick(async()=>{
   try{
    if(!allowed()){destroy();return;}
    bridge=(o.proxy||require('./stream-proxy')).start(allowed);
    const proxy=await bridge.ready;if(!allowed()){destroy();return;}
    child=(o.spawn||cp.spawn)(deps.python,['-u',path.join(__dirname,'audio-https-reader.py')],{stdio:['pipe','pipe','pipe'],env:{PATH:'/usr/bin:/bin',HOME:'/tmp',PYTHONNOUSERSITE:'1',LANG:'C'}});
    if(child.stderr)child.stderr.on('data',chunk=>{stderr=(stderr+String(chunk)).slice(-1024);const m=/(?:^|\n)PYHTTPS_(INPUT|PROXY|CA|CONNECT|RESPONSE|BODY)_(TLS|TIMEOUT|CONNECTION|IO|INVALID|FAILED)\n/.exec(stderr);if(m)detail='audio-python-'+m[1].toLowerCase()+'-'+m[2].toLowerCase();});
    child.once('error',fault);child.stdin.on('error',fault);child.stdout.on('error',fault);
    child.once('close',c=>{exited=true;code=c;complete();});
    child.stdout.on('end',()=>{stdoutEnded=true;complete();});
    child.stdout.on('data',chunk=>{
     if(closed)return;
     try{
      if(!meta){
       const b=Buffer.concat([header,chunk]),at=b.indexOf(10);
       if(at<0){if(b.length>32768)throw Error('header limit');header=b;return;}
       if(at>32768)throw Error('header limit');
       const m=JSON.parse(b.slice(0,at).toString('utf8'));if(!Number.isInteger(m.status)||m.status<100||m.status>599||!m.headers||typeof m.headers!=='object')throw Error('invalid response');
       body=new PassThrough();body.statusCode=m.status;body.headers=m.headers;meta=true;header=Buffer.alloc(0);receive(body);chunk=b.slice(at+1);
      }
      if(!closed&&chunk.length&&!body.write(chunk)){child.stdout.pause();body.once('drain',()=>{if(!closed)child.stdout.resume();});}
     }catch(e){fault();}
    });
    child.stdin.end(JSON.stringify({url:'https://'+opts.hostname+opts.path,proxy,ca:deps.ca,headers:opts.headers})+'\n');
   }catch(e){fault();}
  });
  return q;
 }};
}
module.exports={create};
