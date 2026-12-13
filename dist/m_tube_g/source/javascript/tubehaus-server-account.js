'use strict';
// Pair with the user's own TubeHaus server using its native browser approval.
// The BMW keyboard never receives the account password.
const fs=require('fs'),path=require('path'),URL=require('url').URL;
const TOKEN=/^[a-z0-9_]{3,24}\.\d+\.\d+\.[0-9a-f]{64}$/;
let file=null,session=null,pending=null;
function validOrigin(s){try{return typeof s==='string'&&s.length<=250&&new URL(s).protocol==='https:'&&new URL(s).origin===s;}catch(e){return false;}}
function configure(dir){
 file=path.join(dir,'tubehaus-server-session-v1.json');session=null;pending=null;
 try{const st=fs.statSync(file);if(st.isFile()&&st.size<=4096&&(st.mode&0o077)===0){const v=JSON.parse(fs.readFileSync(file,'utf8'));if(validOrigin(v.origin)&&TOKEN.test(v.token)&&Number(v.token.split('.')[1])>Date.now()/1000)session=v;}}catch(e){}
}
function save(v){
 if(!file)throw Error('tubehaus-account-storage-unavailable');
 const tmp=file+'.new';try{fs.writeFileSync(tmp,JSON.stringify(v)+'\n',{mode:0o600,flag:'wx'});fs.renameSync(tmp,file);}catch(e){try{fs.unlinkSync(tmp);}catch(x){}throw Error('tubehaus-account-storage-unavailable');}
 session=v;
}
function clear(){pending=null;session=null;if(file)try{fs.unlinkSync(file);}catch(e){if(e.code!=='ENOENT')throw e;}}
function view(server){
 if(session&&session.origin===server&&Number(session.token.split('.')[1])>Date.now()/1000)return {state:'connected'};
 if(pending&&pending.origin===server&&pending.expires>Date.now())return {state:'waiting',code:pending.code,url:server+'/activate'};
 return {state:'signed-out'};
}
function headerFor(raw){try{
 const u=new URL(raw);if(!session||u.protocol!=='https:'||u.origin!==session.origin||u.username||u.password||u.hash||!TOKEN.test(session.token)||Number(session.token.split('.')[1])<=Date.now()/1000)return null;
 if(!(/^\/api\/v1\/search$|^\/api\/v1\/videos\/[A-Za-z0-9_-]{11}$|^\/api\/p\/(health|auth\/me)$/.test(u.pathname)||require('./tubehaus-server-media').admitted(u.href)))return null;
 return 'Bearer '+session.token;
 }catch(e){return null;}}
function request(server,route,o,body){if(!validOrigin(server)||typeof o.allowed!=='function'||!o.allowed())throw Error('tubehaus-account-unavailable');const opt={url:server+route,mime:['application/json'],limit:32768,timeout:12000,allowed:o.allowed,transport:o.transport,tubehausPair:true};if(body!==undefined)opt.body=JSON.stringify(body);return (o.fetch||require('./online-audio').fetchBytes)(opt);}
async function start(server,o){const h=request(server,'/api/p/auth/app/start',o,{name:'M_Tube'});const d=JSON.parse((await h.promise).toString('utf8'));if(!o.allowed()||!d||! /^[A-Z0-9]{8}$/.test(d.code)||d.path!=='/api/p/auth/app?c='+d.code)throw Error('tubehaus-pair-invalid');pending={origin:server,code:d.code,expires:Date.now()+600000};return view(server);}
async function poll(server,o){
 if(!pending||pending.origin!==server||pending.expires<=Date.now())throw Error('tubehaus-pair-expired');
 const old=pending,h=request(server,'/api/p/auth/app/poll?c='+encodeURIComponent(old.code),o);
 const d=JSON.parse((await h.promise).toString('utf8'));if(!o.allowed()||pending!==old)throw Error('tubehaus-pair-cancelled');
 if(d&&d.waiting===true)return view(server);
 if(!d||!TOKEN.test(d.token)||Number(d.token.split('.')[1])<=Date.now()/1000)throw Error('tubehaus-pair-invalid');
 save({origin:server,token:d.token});pending=null;return view(server);
}
module.exports={configure,clear,view,headerFor,start,poll};
