'use strict';
const assert=require('assert'),path=require('path'),fs=require('fs'),os=require('os');
const {createApplication}=require(path.resolve('dist/m_tube/source/javascript/application'));
const root=fs.mkdtempSync(path.join(os.tmpdir(),'m-tube-v4-ui-'));
(async()=>{
 let opens=0,stops=0,retains=0,closed=false,permit=true,options;
 const rows=Array.from({length:12},(_,i)=>({id:'DemoVideo'+String(i).padStart(2,'0'),title:'Faixa '+i}));
 const open=(_,o)=>{opens++;options=o;let end;return {done:new Promise(r=>{end=r;}),stop:r=>{stops++;end({reason:r});},position:()=>17,ownsAudioFocus:()=>o.sessionAllowed(),retainAudio(){retains++;return o.sessionAllowed();},draw:()=>true};};
 const app=createApplication({dir:root,capabilities:{videoQuality:true},search:()=>Promise.resolve(rows),openAudio:()=>{throw Error('must retain existing audio')},nativePresentation:{verified:true,allowed:()=>permit,open}});
 try{
  function paint(){return app.draw({fillRect(){},roundRect(){},text(){},line(){},quad(){}});}
  function tap(id){const t=paint().find(x=>x.id===id);assert(t,id);assert(app.tap(t.x+t.w/2,t.y+t.h/2));}
  await app.searchQuery('Fixture');assert(!paint().some(t=>t.id==='rail-shorts'));
  tap('list-next');assert(paint().some(t=>t.id==='item-'+rows[5].id));tap('save-'+rows[5].id);
  tap('rail-favorites');assert(!paint().some(t=>t.id==='item-'+rows[5].id));tap('rail-library');assert(paint().some(t=>t.id==='item-'+rows[5].id));tap('library-playlists');tap('item-saved');
  assert(paint().some(t=>t.id==='item-'+rows[5].id));assert(await app.choose(rows[5]));
  permit=false;await app.hide();assert.equal(app.data().media.kind,'audio');assert.equal(opens,1);assert.equal(stops,0);assert.equal(retains,1);assert(!options.allowed());assert(options.sessionAllowed());assert.equal(app.data().media.position,17);
  app.show();await app.powerOff();assert.equal(stops,1);assert(!options.sessionAllowed());
  app.show();tap('rail-settings');tap('settings-quality');assert(paint().some(t=>t.id==='option-quality'));
 }finally{await app.shutdown();fs.rmSync(root,{recursive:true,force:true});}
 console.log('M_Tube navigation, independent library playlists, quality and no-restart background audio passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
