'use strict';
const assert=require('assert'),path=require('path'),fs=require('fs'),os=require('os'),base=path.resolve('dist/tubehaus_mgu_check/source/javascript');
const m=require(path.join(base,'mgu-readiness')),calls=[];
const mock={accessSync(){},statSync(){return {uid:0,mode:0o104755,isFile:()=>true};}};
const ctx={display:{gpu:{ready:true,native:true,info:{video:true}}},signals:{proxy:async()=>({shutdown:async()=>{}}),call:async(p,method)=>{calls.push(method);if(method==='getListMainSources')return [{name:'CarLifeMedia',sourceID:287}];if(method==='getListMainSinks')return [{name:'MediaSink_Front',sinkID:1024}];if(method==='getListMainConnections')return [];throw Error('unsafe method '+method);}}};
(async()=>{
 assert.equal(await m.report({fs:mock,ctx,dependenciesReady:()=>true}),'R:V P:+ C:+ S:+ K:+ A:+ V:- H:-');
 assert.deepEqual(calls,['getListMainSources','getListMainSinks','getListMainConnections']);
 const getterCtx={...ctx,signals:{...ctx.signals,proxy:async()=>({getValue:async key=>{assert.equal(key,'listOfMainConnections');return [{sourceID:287}];},shutdown:async()=>{}})}};
 assert.equal(await m.report({fs:mock,ctx:getterCtx,dependenciesReady:()=>true}),'R:V P:+ C:+ S:+ K:+ A:B V:- H:-');
 const absent={accessSync(){throw Error('missing');},statSync(){throw Error('missing');}};
 assert.equal(await m.report({fs:absent,dependenciesReady:()=>false}),'R:- P:- C:- S:- K:- A:? V:- H:-');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mgu-diagnostics-'));
 const app=require(path.join(base,'application')).createApplication({dir,capabilities:{mguDiagnostics:true,audioProbe:true},diagnostics:()=>m.report({fs:mock,ctx,dependenciesReady:()=>true}),openAudio:()=>{throw Error('no audio');}});
 const cv={own:true,fillRect(){},roundRect(){},line(){},quad(){},text(){}};
 try{app.draw(cv);assert(app.activate('rail-settings'));app.draw(cv);assert(app.activate('settings-about'));app.draw(cv);assert(app.activate('option-mguDiagnostics'));for(let i=0;i<30;i++)await Promise.resolve();assert.equal(app.data().diagnostic,'R:V P:+ C:+ S:+ K:+ A:+ V:- H:-');}finally{await app.shutdown();fs.rmSync(dir,{recursive:true,force:true});}
 console.log('Read-only MGU report: real host flags never inferred from renderer or files; read-only AudioManager methods and menu tested.');
})().catch(e=>{console.error(e);process.exitCode=1;});
