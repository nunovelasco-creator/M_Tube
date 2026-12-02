'use strict';
const rail=['home','shorts','subscriptions','music','library','resume','settings'];
const library=['history','later','favorites','downloads','playlists'];
const routes=rail.concat(library,['search','playlist','details','player']);
function createNavigation(){
 let stack=[{route:'home',selection:0}],focus='content';
 function current(){return Object.assign({},stack[stack.length-1]);}
 function open(route,params){if(routes.indexOf(route)<0)throw Error('Unknown screen');const next={route:route,selection:0};if(params&&typeof params.id==='string')next.id=params.id;if(params&&typeof params.query==='string')next.query=params.query.slice(0,120);if(current().route===route&&current().id===next.id&&current().query===next.query)return current();stack.push(next);if(stack.length>40)stack.splice(1,1);focus='content';return current();}
 function back(){if(stack.length>1)stack.pop();focus='content';return current();}
 function select(i){if(!Number.isSafeInteger(i)||i<0)throw Error('Invalid selection');stack[stack.length-1].selection=i;return current();}
 function setFocus(v){if(['rail','search','content','back','power'].indexOf(v)<0)throw Error('Unknown focus');focus=v;}
 return {current:current,open:open,back:back,select:select,setFocus:setFocus,focus:()=>focus,reset:()=>{stack=[{route:'home',selection:0}];focus='content';}};
}
function homeRows(data){const d=data||{},seen=new Set();return ['history','later','favorites','recommendations','subscriptions'].map(k=>({key:k,items:(Array.isArray(d[k])?d[k]:[]).filter(v=>v&&typeof v.id==='string'&&v.short!==true&&v.isShort!==true&&v.kind!=='short'&&v.channel!==true&&!seen.has(v.id)&&seen.add(v.id)).slice(0,12)})).filter(s=>s.items.length);}
module.exports={rail:rail,library:library,createNavigation:createNavigation,homeRows:homeRows};
