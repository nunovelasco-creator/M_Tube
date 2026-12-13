'use strict';
// A single existing WEB metadata request. No download, no account, no retry or fallback.
var engine=require('../apps/m_tube/tubehaus-direct-engine'),fs=require('fs'),os=require('os'),path=require('path'),journal=require('../apps/m_tube/technical-log');
var dir=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-p1-live-')),log=journal.create({dir:dir});
(async function(){
 var final='OK';
 try{
  var h=engine.execute('stream',['jNQXAC9IVRw'],{allowed:function(){return true;},quality:720,log:function(s,c,l){log.add(s,c,l);}});
  await h.promise;
 }catch(e){final=e&&e.mediaResponse===true&&typeof e.code==='string'?e.code:'DIAGNOSTIC_REQUEST_FAILED';}
 finally{
  var rows=log.entries().reverse();
  rows.forEach(function(r){console.log('LIVE METADATA '+r.stage+' '+r.code);});
  console.log('LIVE METADATA FINAL='+final);
  console.log('LIVE METADATA PROVIDER_STATUS_RECEIVED='+Number(rows.some(function(r){return /^PLAYER_STATUS_/.test(r.code);})));
  fs.readdirSync(dir).forEach(function(f){fs.unlinkSync(path.join(dir,f));});fs.rmdirSync(dir);
 }
})().catch(function(){console.log('LIVE METADATA DIAGNOSTIC_FAILED');process.exitCode=1;});
