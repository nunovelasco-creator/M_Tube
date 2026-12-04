'use strict';
// An explicit, short compatibility check. It never saves or plays media.
const https=require('https'), URL=require('url').URL;
const resolver=require('./resolver'), uplink=require('./uplink');
const VIDEO='aqz-KE-bpKQ', LIMIT=4096;
function inspect(o){
 let req=null,res=null,timer=null,finish;
 const promise=new Promise(resolve=>{
  let settled=false,seen=0,header=Buffer.alloc(0);
  finish=code=>{
   if(settled)return;settled=true;clearTimeout(timer);
   if(res)res.destroy();if(req)req.destroy();resolve(code);
  };
  if(!o.allowed()){finish('cancelled');return;}
  timer=setTimeout(()=>finish('timeout'),12000);
  try{
   const u=new URL(resolver.streamURL(o.url));
   const h={Range:'bytes=0-'+(LIMIT-1),Accept:o.type+'/mp4','Accept-Encoding':'identity'};
   const agent=uplink.userAgent(o.userAgent);if(agent)h['User-Agent']=agent;
   req=(o.transport||https).get(uplink.addTrustedCA({hostname:u.hostname,port:443,path:u.pathname+u.search,headers:h,agent:false,rejectUnauthorized:true,lookup:uplink.lookup}),r=>{
    res=r;if(settled){r.destroy();return;}
    if(!o.allowed()){finish('cancelled');return;}
    if(r.statusCode!==206&&r.statusCode!==200){finish('HTTP '+r.statusCode);return;}
    const mime=String(r.headers['content-type']||'').split(';')[0].trim();
    if(mime!==o.type+'/mp4'&&!(o.type==='audio'&&mime==='audio/x-m4a')){finish('formato inesperado');return;}
    if(r.statusCode===206&&!/^bytes 0-\d+\/\d+$/.test(r.headers['content-range']||'')){finish('intervalo inválido');return;}
    r.on('data',b=>{
     if(!o.allowed()){finish('cancelled');return;}
     seen+=Math.min(b.length,LIMIT-seen);
     if(header.length<12)header=Buffer.concat([header,b.slice(0,12-header.length)]);
     if(header.length>=12&&header.toString('ascii',4,8)!=='ftyp'){finish('dados não MP4');return;}
     if(seen>=LIMIT)finish('recebido (HTTP '+r.statusCode+')');
    });
    r.on('end',()=>finish('resposta curta'));r.on('error',()=>finish('erro de rede'));r.on('aborted',()=>finish('resposta interrompida'));
   });
   req.on('error',e=>finish(e&&['ENOTFOUND','EAI_AGAIN','ENODATA'].indexOf(e.code)!==-1?'erro de DNS':'erro de rede/TLS'));
   if(settled)req.destroy();
  }catch(e){finish('pedido inválido');}
 });
 return {promise:promise,cancel:()=>finish('cancelled')};
}
function run(o){
 let r,a,b,cancelled=false;
 const allowed=()=>{try{return !cancelled&&o.allowed()===true;}catch(e){return false;}};
 const promise=(async()=>{
  if(!allowed())return null;
  const engine=o.resolver||resolver;
  if(!engine.ready(o.deps))return {message:'TubeHaus Player ou Python não disponível.'};
  if(o.progress)o.progress('A procurar as faixas do YouTube…');
  let source;
  try{r=engine.resolve(VIDEO,Object.assign({},o.deps,{kind:'av',quality:720,root:o.root,allowed:allowed}));source=await r.promise;}
  catch(e){
   if(!allowed())return null;
   const code=String(e&&e.message||'');
   const known={'player-start':'Player: falha ao iniciar','resolver-timeout':'YouTube: tempo esgotado',
    'resolver-output-limit':'YouTube: resposta demasiado grande','resolver-tls':'YouTube: erro TLS',
    'resolver-dns':'YouTube: erro DNS','resolver-access':'YouTube: acesso direto recusado',
    'resolver-http-403':'YouTube: HTTP 403','resolver-no-format':'YouTube: sem formato direto H.264/AAC',
    'resolver-network':'YouTube: erro de rede'};
   return {message:Object.prototype.hasOwnProperty.call(known,code)?known[code]:
    code.indexOf('No compatible unprotected adaptive')===0?'YouTube: sem formato direto H.264/AAC':'YouTube: erro ao procurar as faixas',
    detail:'O servidor das faixas ainda não foi testado.'};
  }
  finally{r=null;}
  if(!allowed())return null;
  if(o.progress)o.progress('Faixas encontradas. A testar a entrega…');
  const opts={transport:o.transport,allowed:allowed};
  a=inspect(Object.assign({},opts,{type:'video',url:source.url,userAgent:source.userAgent}));
  b=inspect(Object.assign({},opts,{type:'audio',url:source.audioUrl,userAgent:source.audioUserAgent}));
  const results=await Promise.all([a.promise,b.promise]);
  return allowed()?{video:results[0],audio:results[1]}:null;
 })();
 return {promise:promise,cancel(){cancelled=true;for(const op of [r,a,b])if(op)op.cancel();}};
}
module.exports={run:run};
