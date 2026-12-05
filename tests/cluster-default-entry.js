'use strict';
// A packaging check plus the normal (non-injected) executable entry point.
// Only the two platform entry modules are stubbed; app and settings are real.
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),Module=require('module');
const appPath=path.resolve('dist/m_tube/source/javascript');
const manifest=require('../apps/m_tube/app.json');
const clusterPort=require(path.join(appPath,'cluster-service-ports'));
const catalog=require('../mgu-repo.json');
assert(catalog.apps.exclude.includes(manifest.id),'development app is not a Store catalog entry');
assert.strictEqual(catalog.apps.requires['cluster-render'],'0.8.24','catalog declares the qualified cluster service; presence is not authorization');
assert(!manifest.autostart&&!manifest.readClusterClock&&!Object.keys(manifest.signals).some(name=>/hud|kombi|cluster/i.test(name)));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'m-tube-default-entry-')),settings=path.join(dir,'preferences-v3.json');
assert.strictEqual(clusterPort.ports({signals:{}},{accessSync(){throw Error('must not probe a service without watch capability');}}),null);
const prefs={clusterMediaDestination:'both',hudProgress:'on',kombiCover:'on'};
fs.writeFileSync(settings,JSON.stringify(prefs));
const initialLoad=Module._load,record={imageById:new Map()};let entry,app;
const ctx={
 dataDir:dir,ui:{isVisible:()=>true,hasFocus:()=>true},loop(){},signals:{},
 get clusterPorts(){throw Error('preferences or ctx must not give custom display permission');}
};
Module._load=function(spec,parent,main){
 const fromApp=parent&&parent.filename.startsWith(appPath+path.sep);
 if(fromApp&&/cluster-(?:media-host|media-output|artwork)|aac-native-metadata/.test(spec))
  throw Error('Normal entry point tried to activate an optional output');
 if(parent&&parent.filename===path.join(appPath,'app.js')){
  if(spec==='./kit/mgu')return {run(o){entry=o;}};
  if(spec==='./kit/record')return record;
  if(spec==='./native-host'){
   const host=initialLoad.call(this,spec,parent,main);
   return {start(...args){assert.deepStrictEqual(args,[ctx,record]);app=host.start(...args);return app;}};
  }
 }
 return initialLoad.call(this,spec,parent,main);
};
async function run(){
 try{
  require(path.join(appPath,'app.js'));assert(entry);
  await entry.start(ctx);
  assert.strictEqual(app.data().prefs.clusterMediaDestination,'both','the test must load an enabled stored preference');
  assert.strictEqual(app.data().capabilities.clusterMedia,false);
  assert.strictEqual(app.setPreference('hudProgress','off'),false);
  assert.strictEqual(app.setPreference('clusterMediaDestination','hud'),false);
  app.refreshCluster();
  await app.shutdown();
  assert.strictEqual(fs.readFileSync(settings,'utf8'),JSON.stringify(prefs));
  console.log('Normal packaged entry: saved DKOMBI/HUD selection cannot start optional output; development app excluded from Store.');
 }finally{Module._load=initialLoad;fs.rmSync(dir,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
