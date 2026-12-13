'use strict';
// A playback queue is independent of the visible screen and its search results.
function createQueue(){
 let items=[],index=-1;
 function set(list,id){
  const seen=new Set();
  items=(Array.isArray(list)?list:[]).filter(x=>x&&typeof x.id==='string'&&!x.channel&&!seen.has(x.id)&&seen.add(x.id)).slice(0,200).map(x=>Object.assign({},x));
  index=items.findIndex(x=>x.id===id);
  if(index<0){items=[];index=-1;}
  return current();
 }
 function current(){return index>=0?items[index]:null;}
 function step(delta){if(delta!==1&&delta!==-1)return null;const n=index+delta;if(index<0||n<0||n>=items.length)return null;index=n;return current();}
 function select(id){const n=items.findIndex(v=>v.id===id);if(n<0)return null;index=n;return current();}
 function peek(delta){const n=index+delta;return index>=0&&n>=0&&n<items.length?items[n]:null;}
 function clear(){items=[];index=-1;}
 function snapshot(){return {index:index,length:items.length,current:current(),upcoming:index>=0?items.slice(index+1,index+6).map(v=>Object.assign({},v)):[]};}
 return {set:set,current:current,step:step,select:select,peek:peek,clear:clear,snapshot:snapshot};
}
module.exports={createQueue:createQueue};
