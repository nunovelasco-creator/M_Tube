'use strict';
const assert=require('assert'),path=require('path'),fs=require('fs'),os=require('os');
const {createApplication}=require(path.resolve('dist/tubehaus_mgu_check/source/javascript/application'));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tubehaus-audio-selection-'));
const opened=[];
const a={id:'DemoAudio01',title:'First'},b={id:'DemoAudio02',title:'Second'};
const app=createApplication({dir:dir,openAudio:item=>{
 opened.push(item.id);let end;
 return {done:new Promise(done=>{end=done;}),stop:why=>end({reason:why}),position:()=>1};
}});
(async()=>{
 const first=app.audio(a),second=app.audio(b);
 assert.strictEqual(await first,false);assert.strictEqual(await second,true);
 assert.deepStrictEqual(opened,[b.id]);assert.strictEqual(app.data().error,null);
 assert.strictEqual(app.data().media.item.id,b.id);
 await app.powerOff();
 const next=app.audio(a),closing=app.powerOff();
 await next;await closing;
 assert.strictEqual(app.data().error,null,'closing must not republish errors from old playback requests');
 await app.shutdown();
 console.log('Rapid audio selections cannot leave a stale generic error or restart sound after Shutdown.');
})().catch(e=>{console.error(e);process.exitCode=1;});
