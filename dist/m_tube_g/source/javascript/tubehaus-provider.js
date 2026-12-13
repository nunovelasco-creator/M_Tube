'use strict';
// A selected provider owns its request; a refusal never triggers another provider.
// All calls preserve the existing {promise,cancel} handle and source identity.
var availability=require('./source-availability');
function unavailable(){throw Object.assign(Error('tubehaus-operation-unavailable'),{code:'tubehaus-operation-unavailable',mediaResponse:true});}
function handle(h){
 if(!h||!h.promise||typeof h.promise.then!=='function'||typeof h.cancel!=='function')throw Error('Invalid provider request');
 return h;
}
function create(backend){
 if(!backend||typeof backend.search!=='function'||typeof backend.start!=='function')throw Error('Invalid provider backend');
 function search(q,o){return handle(backend.search(q,o));}
 function stream(id,kind,o){
  if(!o||typeof o.allowed!=='function'||o.allowed()!==true)throw Error('authorization-lost');
  if(kind!=='audio'&&kind!=='av')throw Error('unsupported-source-kind');
  var h=handle(backend.start(id,kind,o)),pending=null,closed=false;
  function permit(){return !closed&&o.allowed()===true;}
  var promise=h.promise.then(function(source){
   if(!permit())throw Error('authorization-lost');
   pending=availability.wait(source,{allowed:permit,clock:o.availabilityClock,log:function(code,level){if(o.log)o.log(kind==='audio'?'AUDIO_SOURCE':'VIDEO_SOURCE',code,level);}});
   return pending.promise;
  }).then(function(source){pending=null;if(!permit())throw Error('authorization-lost');return source;},function(e){pending=null;throw e;});
  return {promise:promise,cancel:function(){if(closed)return;closed=true;if(pending)pending.cancel();h.cancel();}};
 }
 function optional(name){return function(value,o){if(typeof backend[name]!=='function')return unavailable();return handle(backend[name](value,o));};}
 return {search:search,stream:stream,resolve:stream,resolveReference:optional('resolveReference'),details:optional('details'),comments:optional('comments'),channel:optional('channel')};
}
module.exports={create:create};
