'use strict';
// Exact, bounded registrations of stream URLs supplied by the user-selected
// TubeHaus instance. This is not a general URL allowlist or a redirect proxy.
const URL=require('url').URL,entries=new Map(),MAX=128,TTL=6*60*60*1000;
let origin='';
function configure(value){if(value!==origin){entries.clear();origin=value;}}
function valid(u){return u.protocol==='https:'&&u.origin===origin&&!u.username&&!u.password&&!u.hash&&u.pathname==='/companion/videoplayback'&&/^(?:[a-z0-9-]+\.)+googlevideo\.com$/i.test(u.searchParams.get('host')||'')&&u.searchParams.getAll('host').length===1;}
function register(raw,server){
 if(typeof raw!=='string'||raw.length>16384||!server||server!==origin)throw Error('tubehaus-server-media-denied');
 const u=new URL(raw,server);
 if(!valid(u))throw Error('tubehaus-server-media-denied');
 entries.delete(u.href);entries.set(u.href,Date.now()+TTL);
 while(entries.size>MAX)entries.delete(entries.keys().next().value);
 return u.href;
}
function admitted(raw){try{const u=new URL(raw),expires=entries.get(u.href);return !!(expires&&expires>Date.now()&&valid(u));}catch(e){return false;}}
module.exports={configure,register,admitted};
