'use strict';
const assert=require('assert').strict,fs=require('fs'),os=require('os'),path=require('path');
const appPath=path.resolve('dist/tubehaus_mgu_check/source/javascript');
const make=require(path.join(appPath,'application')).createApplication;
const makeController=require(path.join(appPath,'cluster-media-controller')).create;
const Canvas=require('../kit/runtime/canvas').Canvas;
const next=()=>new Promise(r=>setImmediate(r));
async function run(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-art-'));
 const id1='abcdefghijk',id2='bcdefghijkl';
 const img={w:1,h:1,data:new Uint8Array([0,255,255,255])};
 const log=[],requests=[];let granted=false;
 const controller=makeController({Canvas,output:{
  scene:()=>({w:800,h:480}),canShow:()=>granted,
  create:t=>{log.push(['create',t]);return 1;},
  draw:(id,bytes)=>{assert(bytes.some(x=>x===255));log.push(['draw',id]);return true;},drop:id=>log.push(['drop',id])
 }});
 function open(){let ended;return {done:new Promise(r=>{ended=r;}),stop:reason=>ended({reason}),position:()=>12,ownsAudioFocus:()=>true};}
 try{
  const app=make({dir,openAudio:open,capabilities:{clusterMedia:true},clusterController:controller,
   fetchClusterArtwork:(id,allowed,url)=>new Promise(resolve=>requests.push({id,allowed,url,resolve}))});
  app.setPreference('clusterMediaDestination','kombi');app.setPreference('kombiProgress','off');
  assert(await app.audio({id:id1,title:'One',seconds:50,thumbnail:'https://example.com/unsafe.jpg'}));
  await next();assert.equal(requests.length,0,'no call without the display grant');
  granted=true;app.refreshCluster();
  await next();assert.equal(requests.length,1);assert.equal(requests[0].url,null,'untrusted URL not passed to transport');assert(requests[0].allowed());
  const safeURL='https://i.ytimg.com/vi/'+id2+'/mqdefault.jpg';
  assert(await app.audio({id:id2,title:'Two',seconds:50,thumbnail:safeURL}));
  await next();assert.equal(requests.length,1,'limited to one outstanding request');
  assert(!requests[0].allowed(),'switch removed the old artwork authorization');
  requests[0].resolve(img);await next();assert.equal(requests.length,2);assert.equal(requests[1].url,safeURL);
  granted=false;assert(!requests[1].allowed(),'a revoked display grant cancels in-flight artwork without another UI refresh');granted=true;
  assert.deepEqual(log,[],'stale image cannot grant or create a card');
  requests[1].resolve(img);await next();
  assert.deepEqual(log,[['create','panel'],['draw',1]]);
  app.refreshCluster();await next();assert.equal(requests.length,2,'already decoded artwork is reused');
  granted=false;app.refreshCluster();assert.deepEqual(log,[['create','panel'],['draw',1],['drop',1]]);
  await app.shutdown();
  console.log('Packaged cluster artwork: bounded request, verified destination, rejected stale image, cached current cover and dropped revoked layer.');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
