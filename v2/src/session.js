'use strict';
function permitted(o){try{return o&&typeof o.allowed==='function'&&o.allowed()===true;}catch(e){return false;}}
function error(code){return Object.assign(Error(code),{code:code});}
function handle(provider,id,kind,o){if(!permitted(o))throw error('authorization-lost');if(!provider||typeof provider.resolve!=='function')throw error('invalid-provider');
 var h=provider.resolve(id,kind,o);if(!h||typeof h.cancel!=='function'||!h.promise||typeof h.promise.then!=='function')throw error('invalid-handle');return h;}
function create(){var current=null,next=null,epoch=0;
 function cancelSlot(slot){if(slot){slot.closed=true;try{slot.h.cancel();}catch(e){}}}
 function slot(provider,id,kind,o){var s={closed:false,provider:provider,id:id,kind:kind,h:handle(provider,id,kind,o)};
  s.promise=s.h.promise.then(function(v){if(s.closed||!permitted(o))throw error('authorization-lost');if(!v||typeof v!=='object')throw error('invalid-source');return v;});
  // Cancelled or speculative work must not create unhandled rejections.
  s.promise.catch(function(){});return s;}
 function clearNext(){cancelSlot(next);next=null;}
 function stop(){epoch++;cancelSlot(current);current=null;clearNext();}
 function start(provider,id,kind,o){stop();var s=slot(provider,id,kind,o),generation=epoch;current=s;return {promise:s.promise.then(function(v){if(generation!==epoch||current!==s)throw error('cancelled');return v;}),cancel:function(){if(current===s)stop();}};}
 function prefetch(provider,id,kind,o){clearNext();next=slot(provider,id,kind,o);return next.promise;}
 function claim(provider,id,kind,o){if(!permitted(o)||!next||next.provider!==provider||next.id!==id||next.kind!==kind){clearNext();return null;}var s=next;next=null;cancelSlot(current);epoch++;current=s;var generation=epoch;return {promise:s.promise.then(function(v){if(current!==s||generation!==epoch||!permitted(o))throw error('cancelled');return v;}),cancel:function(){if(current===s)stop();}};}
 return {start:start,prefetch:prefetch,claim:claim,stop:stop};
}
module.exports={create:create};
