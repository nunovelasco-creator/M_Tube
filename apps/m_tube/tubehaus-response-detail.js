'use strict';
// Volatile local-only explanation, never written to the journal or sent over the network.
let latest=null;
function plain(v){
 if(typeof v==='string')return v.slice(0,512);
 if(!v||typeof v!=='object')return '';
 if(typeof v.simpleText==='string')return v.simpleText.slice(0,512);
 return Array.isArray(v.runs)?v.runs.slice(0,12).map(x=>x&&typeof x.text==='string'?x.text.slice(0,128):'').join('').slice(0,512):'';
}
function clean(v){
 return plain(v).replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,' ')
 .replace(/(?:https?:\/\/|www\.)\S+/gi,'[link]').replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,'[email]')
 .replace(/\b(?:bearer|token|cookie|authorization|signature|session|password|visitorData)\b\s*[:=]\s*[^ ,;]+/gi,'[redacted]')
 .replace(/\b[A-Za-z0-9_-]{20,}\b/g,'[redacted]').replace(/\s+/g,' ').trim().slice(0,240);
}
function capture(p){
 const renderer=p&&p.errorScreen&&p.errorScreen.playerErrorMessageRenderer||{};
 const values=[p&&p.reason,renderer.reason,renderer.subreason,p&&p.messages&&p.messages[0]].map(clean).filter(Boolean);
 latest={reason:Array.from(new Set(values)).join(' / ').slice(0,360),present:values.length>0};
}
function view(){return latest?Object.assign({},latest):null;}
function clear(){latest=null;}
module.exports={plain,clean,capture,view,clear};
