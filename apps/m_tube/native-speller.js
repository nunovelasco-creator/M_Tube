'use strict';
// BMW ID7 HMI free-text use case, documented by the MGU Store's speller.js.
// No vehicle data, own keyboard, privileged process or injected SDK.
const USE_CASE='02076b22-d19b-4aef-9e8c-0d7305d8b88c';
function spell(app,title,trace){
 const log=code=>{if(trace)try{trace(code);}catch(e){}};
 if(!app||typeof app.getUseCaseFactory!=='function')return Promise.reject(Error('Native keyboard unavailable'));
 let cancel=()=>{};
 const promise=new Promise((resolve,reject)=>{
  let proxy=null,subscription=null,finished=false,value='',timer=null;
  function end(err,result){
   if(finished)return;
   finished=true;clearTimeout(timer);
   const id=subscription;subscription=null;
   if(proxy&&id!==null)Promise.resolve().then(()=>proxy.notify.unsubscribe(id)).catch(()=>{});
   if(err)reject(err);else resolve(result);
  }
  cancel=()=>end(null,null);
  timer=setTimeout(()=>end(Error('Native keyboard timeout')),180000);
  (async()=>{
   try{
    log('KEYBOARD_REQUEST');const factory=await app.getUseCaseFactory();
    if(finished)return;
    const instance=await factory.create(USE_CASE);
    if(finished)return;
    proxy=instance.proxy;
    await proxy.init();
    if(finished)return;
    await proxy.waitUntilAvailable();
    if(finished)return;
    const id=await proxy.notify.subscribe(n=>{
     if(finished)return;
     const p=n&&n.interactionParameters;
     if(p&&typeof p.has==='function'&&p.has(102))value=String(p.get(102));
     if(p&&typeof p.has==='function'&&p.has(105))end(null,value);
     else if(n&&['ABORTED','FAILED','COMPLETED'].indexOf(n.interactionState)>=0)end(null,null);
    });
    if(finished){if(id!==undefined)await proxy.notify.unsubscribe(id);return;}
    subscription=id===undefined?null:id;
    if(await proxy.interactionState.getValue()!=='READY')throw Error('Native keyboard not ready');
    if(!finished){log('KEYBOARD_START');await proxy.start({token:instance.token,startParameters:new Map([[4,String(title).slice(0,22)]])});if(!finished)log('KEYBOARD_STARTED');}
   }catch(e){log('KEYBOARD_FAILED');end(e);}
  })();
 });
 promise.cancel=()=>cancel();return promise;
}
module.exports={spell:spell};
