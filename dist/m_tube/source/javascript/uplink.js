'use strict';
// Per-app DNS using the Store's read-only uplink lease. Do not alter system DNS,
// interfaces, firewall, permissions or routing. Keep TLS hostname verification.
const fs=require('fs'),path=require('path'),dns=require('dns'),net=require('net');
let root=null;
function configure(dir){root=typeof dir==='string'?dir:null;}
function servers(dir){
 try{const p=path.join(dir,'uplink.json');if(fs.statSync(p).size>8192)return [];const v=JSON.parse(fs.readFileSync(p,'utf8'));return Array.isArray(v.dns)?v.dns.filter(x=>typeof x==='string'&&net.isIP(x)===4).slice(0,4):[];}catch(e){return [];}
}
function lookup(host,opts,cb){
 if(typeof opts==='function'){cb=opts;opts={};}opts=opts||{};
 const list=root?servers(root):[];
 if(!list.length)return dns.lookup(host,opts,cb);
 try{const r=new dns.Resolver();r.setServers(list);r.resolve4(host,(e,a)=>{if(e)return cb(e);if(!a||!a.length)return cb(Object.assign(Error('DNS no address'),{code:'ENODATA'}));if(opts.all)return cb(null,a.map(address=>({address:address,family:4})));cb(null,a[0],4);});}catch(e){cb(e);}
}
function status(){return root&&servers(root).length?'uplink-dns':'system-dns';}
// MGU's Node 8 trust store is old. Use the CA bundle already supplied by
// the Store's Python tool, keeping certificate and hostname verification on.
const caPath='/var/opt/mgu-python/current/ssl/cacert.pem';
let bundle=null,checkedAt=0;
function addTrustedCA(o){
 const now=Date.now();
 if(!checkedAt||now-checkedAt>60000){
  checkedAt=now;bundle=null;
  try{
   const st=fs.statSync(caPath);
   if(st.isFile()&&st.size>0&&st.size<=1024*1024){
    const data=fs.readFileSync(caPath);
    if(data.toString('ascii').indexOf('-----BEGIN CERTIFICATE-----')>=0)bundle=data;
   }
  }catch(e){}
 }
 if(bundle)o.ca=bundle;
 return o;
}
function userAgent(v){return typeof v==='string'&&v.length<=512&&/^[ -~]+$/.test(v)&&v.trim()?v.trim():null;}
module.exports={configure:configure,lookup:lookup,servers:servers,status:status,addTrustedCA:addTrustedCA,userAgent:userAgent};
