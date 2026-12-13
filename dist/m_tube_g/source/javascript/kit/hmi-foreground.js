'use strict';
// A display-availability observer, not a parking check. Do not query vehicle data.
function sync(ui,names,report){
 let last=null;
 return stack=>{
  const keys=stack&&typeof stack==='object'&&!Array.isArray(stack)?Object.keys(stack):[];
  // An empty event can occur while changing pages. It never grants foreground.
  if(!keys.length)return;
  const root=Object.prototype.hasOwnProperty.call(stack,'ROOT_APP');
  const returning=root&&last!==true;
  last=root;
  report(root);
  const open=root?new Set([].concat.apply([],keys.map(k=>Array.isArray(stack[k])?stack[k]:[]))):new Set();
  for(const name of names){
   const state=ui.comp(name);if(!state||typeof state.getId!=='function')continue;
   const shown=open.has(state.getId());
   ui._setVisible(name,shown);
   // A repeated ROOT_APP snapshot must not override a loss of UI focus to a popup.
   if(shown&&returning&&keys.length===1)ui._setFocus(name,true);
  }
 };
}
module.exports={sync:sync};
