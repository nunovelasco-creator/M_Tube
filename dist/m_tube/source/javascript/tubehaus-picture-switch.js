'use strict';
// A single muted standby decoder, prepared against the live BMW audio clock.
// No second audio session. The old picture remains owned until commit.
function create(o){
 let job=null,closed=false;
 const now=o.now||Date.now,wait=o.wait||((ms)=>new Promise(r=>setTimeout(r,ms)));
 const allowed=()=>!closed&&o.allowed()===true;
 function dispose(j){if(!j||j.committed)return;j.cancelled=true;if(j.picture)try{j.picture.close();}catch(e){}if(j.decoder&&!j.disposing){j.disposing=true;Promise.resolve(j.decoder.close()).catch(()=>{});}}
 function cancel(){const j=job;job=null;dispose(j);if(j)j.resolve(false);}
 function stop(){closed=true;cancel();}
 function variant(source,q){return source&&Array.isArray(source.variants)?source.variants.find(v=>v.height===q&&v.id===source.id&&v.audioUrl===source.audioUrl&&v.duration===source.duration&&!v.muxed):null;}
 function start(source,q){
  if(job||!allowed()||!o.visible()||typeof o.fork!=='function')return Promise.resolve(false);
  const v=variant(source,q);if(!v||v.url===source.url)return Promise.resolve(false);
  const j={cancelled:false,committed:false,decoder:null,picture:null,ready:false};job=j;
  const result=new Promise(r=>{j.resolve=r;});
  const valid=()=>allowed()&&!j.cancelled&&(j.committed||job===j);
  const check=()=>{if(!valid()||!o.visible())throw Error('standby-cancelled');};
  const command=async line=>{check();const r=await j.decoder.command(line);check();if(!r||r.ok!==true)throw Error('standby-command');return r;};
  (async()=>{try{
   check();const e=o.fork();if(!e||!e.available())throw Error('standby-unavailable');
   j.decoder=await e.open({id:v.id,allowed:valid,quality:q,videoCacheFrames:'24',preferMuxed:false,preparedSource:Object.assign({},v,{variants:source.variants}),log:o.log});
   check();if(j.decoder.source.id!==v.id||j.decoder.source.url!==v.url||j.decoder.source.audioUrl!==v.audioUrl||j.decoder.source.height!==q)throw Error('standby-source-mismatch');
   await command('sound off');
   const p=o.position();if(!Number.isFinite(p)||p<0)throw Error('standby-clock');
   await command('play '+v.id+' '+p.toFixed(3));await command('resume');
   const deadline=now()+18000;let aligned=false;
   while(now()<deadline){
    const raw=await command('status');if(j.decoder.failure&&j.decoder.failure()||raw.state==='error')throw Error('standby-source-error');
    const t=o.position();if(!Number.isFinite(t))throw Error('standby-clock');
    if(raw.id===v.id&&raw.state==='playing'&&Number.isInteger(raw.frames)&&raw.frames>0&&Number.isFinite(raw.pos)){
     if(Math.abs(raw.pos-t)<=.65){
      if(!j.picture)j.picture=o.makePicture(j.decoder);
      const h=j.picture.read();if(h&&h.seq){j.ready=true;j.position=raw.pos;j.at=now();return;}
     }else if(!aligned){aligned=true;await command('seek '+t.toFixed(3));await command('resume');}
    }
    await wait(100);
   }
   throw Error('standby-timeout');
  }catch(e){if(job===j)cancel();else dispose(j);}})();
  return result;
 }
 // Only a synchronized, fresh standby frame may replace the active picture.
 // Commit is called synchronously from the drawing path after successful rendering.
 function candidate(){if(!job||!job.ready||!allowed()||!o.visible())return null;const p=o.position();if(now()-job.at>1800||!Number.isFinite(p)||Math.abs(job.position+(now()-job.at)/1000-p)>1.2){cancel();return null;}return job;}
 function commit(j){if(job!==j||!j.ready||!allowed()||!o.visible())return false;j.committed=true;job=null;j.resolve(true);return true;}
 return {start,candidate,commit,cancel,stop,pending:()=>!!job};
}
module.exports={create};
