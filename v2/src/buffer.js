'use strict';
// Half-open time intervals in seconds; no media retrieval.
function ranges(){var list=[];
 function add(a,b){if(!Number.isFinite(a)||!Number.isFinite(b)||a<0||b<=a)throw Error('invalid-range');var out=[],inserted=false;
  list.forEach(function(r){if(r[1]<a)out.push(r);else if(r[0]>b){if(!inserted){out.push([a,b]);inserted=true;}out.push(r);}else{a=Math.min(a,r[0]);b=Math.max(b,r[1]);}});
  if(!inserted)out.push([a,b]);list=out;}
 function ahead(t){for(var i=0;i<list.length;i++)if(t>=list[i][0]&&t<list[i][1])return list[i][1]-t;return 0;}
 return {add:add,ahead:ahead,clear:function(){list=[];},snapshot:function(){return list.map(function(r){return r.slice();});}};
}
function cache(maxBytes){if(!Number.isSafeInteger(maxBytes)||maxBytes<1)throw Error('invalid-budget');var entries=new Map(),used=0;
 function remove(k){var e=entries.get(k);if(!e||e.pinned)return false;entries.delete(k);used-=e.data.length;return true;}
 function put(k,data){if(typeof k!=='string'||!Buffer.isBuffer(data)||data.length>maxBytes)return false;var old=entries.get(k);if(old&&old.pinned)return false;
  var need=used-(old?old.data.length:0)+data.length-maxBytes,evict=[];
  if(need>0)entries.forEach(function(e,key){if(need>0&&key!==k&&!e.pinned){need-=e.data.length;evict.push(key);}});
  if(need>0)return false;evict.forEach(remove);if(old)remove(k);var copy=Buffer.from(data);entries.set(k,{data:copy,pinned:false});used+=copy.length;return true;}
 function get(k){var e=entries.get(k);if(!e)return null;entries.delete(k);entries.set(k,e);return Buffer.from(e.data);}
 return {put:put,get:get,remove:remove,pin:function(k,v){var e=entries.get(k);if(!e)return false;e.pinned=!!v;return true;},stats:function(){return {bytes:used,limit:maxBytes,entries:entries.size};},clear:function(){entries.clear();used=0;}};
}
module.exports={ranges:ranges,cache:cache};
