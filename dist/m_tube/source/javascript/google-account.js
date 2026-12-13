'use strict';
// Google OAuth device authorization. Only official API endpoints; no cookie
// relay, password collection, playback authorization or token logging.
const https=require('https'),fs=require('fs'),path=require('path'),query=require('querystring'),uplink=require('./uplink');
const scope='https://www.googleapis.com/auth/youtube.readonly';
function config(dir){
 try{
  const p=path.join(dir,'google-oauth.json'),s=fs.lstatSync(p);
  if(!s.isFile()||s.isSymbolicLink()||s.size>8192||(s.mode&63)!==0)return null;
  const c=JSON.parse(fs.readFileSync(p,'utf8'));
  if(!/^[A-Za-z0-9._-]{10,250}\.apps\.googleusercontent\.com$/.test(c.client_id)||typeof c.client_secret!=='string'||!c.client_secret||c.client_secret.length>512)return null;
  return {client_id:c.client_id,client_secret:c.client_secret};
 }catch(e){return null;}
}
function request(endpoint,form,token){
 const api=endpoint==='channel',host=api?'www.googleapis.com':'oauth2.googleapis.com';
 const paths={device:'/device/code',token:'/token',revoke:'/revoke',channel:'/youtube/v3/channels?part=snippet&mine=true&maxResults=1'};
 if(!paths[endpoint])return Promise.reject(Error('invalid endpoint'));
 const body=api?'':query.stringify(form),headers={Accept:'application/json'};
 if(api)headers.Authorization='Bearer '+token;else{headers['Content-Type']='application/x-www-form-urlencoded';headers['Content-Length']=Buffer.byteLength(body);}
 return new Promise((resolve,reject)=>{
  const req=https.request(uplink.addTrustedCA({hostname:host,path:paths[endpoint],method:api?'GET':'POST',headers,agent:false,rejectUnauthorized:true,lookup:uplink.lookup}),res=>{
   let text='',size=0;res.on('data',b=>{size+=b.length;if(size>65536){req.destroy();reject(Error('response limit'));}else text+=b.toString();});
   res.on('error',reject);res.on('end',()=>{try{resolve({status:res.statusCode,data:text?JSON.parse(text):{}});}catch(e){reject(Error('invalid response'));}});
  });req.on('error',reject);req.setTimeout(10000,()=>{req.destroy();reject(Error('network timeout'));});req.end(body);
 });
}
function create(o){
 const call=o.request||request,getConfig=o.config||(()=>config(o.dir)),now=o.now||Date.now,schedule=o.schedule||setTimeout,cancel=o.cancel||clearTimeout;
 let state='signed-out',challenge=null,session=null,timer=null,generation=0;
 function notify(){if(o.change)o.change();}
 function view(){return {state:state==='signed-out'&&!getConfig()?'unconfigured':state,code:challenge&&challenge.code||'',url:challenge&&challenge.url||'',channel:session&&session.channel||''};}
 function reset(next){generation++;if(timer!==null)cancel(timer);timer=null;challenge=null;session=null;state=next;notify();}
 function validUrl(s){return typeof s==='string'&&/^https:\/\/(?:www\.google\.com|google\.com|accounts\.google\.com)\/(?:device|o\/oauth2\/device\/usercode)(?:[?#].*)?$/.test(s);}
 function poll(g,c){
  if(g!==generation||!challenge)return;
  if(now()>=challenge.expires){reset('expired');return;}
  timer=schedule(async()=>{
   timer=null;if(g!==generation||!challenge)return;
   if(now()>=challenge.expires){reset('expired');return;}
   try{
    const r=await call('token',{client_id:c.client_id,client_secret:c.client_secret,device_code:challenge.device,grant_type:'urn:ietf:params:oauth:grant-type:device_code'});
    if(g!==generation||!challenge)return;const d=r.data||{};
    if(d.error==='authorization_pending'||d.error==='slow_down'){if(d.error==='slow_down')challenge.interval+=5;poll(g,c);return;}
    if(d.error==='access_denied'){reset('denied');return;}
    if(d.error==='expired_token'){reset('expired');return;}
    if(r.status!==200||typeof d.access_token!=='string'||!d.access_token||d.access_token.length>8192||typeof d.scope!=='string'||d.scope.split(' ').indexOf(scope)<0){reset('error');return;}
    session={token:d.access_token,refresh:typeof d.refresh_token==='string'?d.refresh_token:null,channel:''};challenge=null;
    state='connected';notify();
    // Verify account access with an official YouTube Data API request.
    const a=await call('channel',null,session.token);
    if(g!==generation||!session)return;
    const channel=a.status===200&&a.data&&Array.isArray(a.data.items)&&a.data.items[0];
    if(a.status!==200){state='account-error';notify();return;}
    if(channel&&channel.snippet&&typeof channel.snippet.title==='string')session.channel=channel.snippet.title.replace(/[\x00-\x1f\x7f]/g,'').slice(0,40);
    notify();
   }catch(e){if(g===generation)reset('error');}
  },challenge.interval*1000);
 }
 async function start(){
  if(state==='requesting'||state==='waiting'||session)return false;
  const c=getConfig();if(!c){reset('signed-out');return false;}
  reset('requesting');const g=generation;
  try{
   const r=await call('device',{client_id:c.client_id,scope:scope});if(g!==generation)return false;
   const d=r.data||{},u=d.verification_url||d.verification_uri;
   if(r.status!==200||!validUrl(u)||typeof d.device_code!=='string'||d.device_code.length>4096||typeof d.user_code!=='string'||! /^[A-Z0-9-]{4,24}$/.test(d.user_code)||!Number.isFinite(d.expires_in)||d.expires_in<=0||d.expires_in>3600){reset('error');return false;}
   challenge={device:d.device_code,code:d.user_code,url:u,expires:now()+d.expires_in*1000,interval:Math.max(5,Math.min(60,Number(d.interval)||5))};state='waiting';notify();poll(g,c);return true;
  }catch(e){if(g===generation)reset('error');return false;}
 }
 async function signOut(){
  const token=session&&(session.refresh||session.token);reset('signed-out');
  if(!token)return true;
  const g=generation;try{const r=await call('revoke',{token});if(r.status===200)return true;}catch(e){}
  if(g===generation){state='revoke-error';notify();}return false;
 }
 // Session-only: no access/refresh tokens persisted. Close cancels polling.
 return {view,start,signOut,cancel:()=>reset('signed-out')};
}
module.exports={create,config};
