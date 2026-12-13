'use strict';
var assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),visibility=require('../src/display-visibility'),dk=require('../src/dkombi-settings');
var dir=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-v2-vis-'));
try{
 var store=visibility.createStore(dir),settings=dk.create(dir);
 assert.equal(visibility.effective(store.get(),'hud'),false);
 settings.update({titlePx:48,showArtist:false});
 store.update({enabled:true,dkombiEnabled:true,hudEnabled:false});
 var p=visibility.createStore(dir).get();assert(visibility.effective(p,'dkombi'));assert(!visibility.effective(p,'hud'));
 assert.equal(fs.statSync(path.join(dir,'display-visibility-v2.json')).mode&0o777,0o600);
 var layers={},calls=[],failRelease=false;
 var ctrl=visibility.controller({present:function(t,f){calls.push('present:'+t);layers[t]=f;return true;},releaseOwned:function(t){calls.push('release:'+t);if(failRelease&&t==='dkombi')return false;delete layers[t];return true;}});
 var frame={title:'music',cover:true,shade:true,progress:true,preview:true},frames={dkombi:frame,hud:frame},allowed=function(){return true;};
 assert.deepStrictEqual(ctrl.update(p,frames,allowed),{dkombi:'shown',hud:'off'});
 assert(layers.dkombi);assert(!layers.hud);
 p=store.update({enabled:false});assert.deepStrictEqual(ctrl.update(p,frames,allowed),{dkombi:'off',hud:'off'});assert.deepStrictEqual(layers,{});
 assert.equal(p.hudEnabled,false);assert.equal(p.dkombiEnabled,true);
 p=store.update({enabled:true});assert.deepStrictEqual(ctrl.update(p,frames,allowed),{dkombi:'shown',hud:'off'});
 assert.equal(dk.create(dir).get().titlePx,48);assert.equal(dk.create(dir).get().showArtist,false);
 p=store.update({hudEnabled:true});assert.deepStrictEqual(ctrl.update(p,frames,allowed),{dkombi:'shown',hud:'shown'});
 p=store.update({dkombiEnabled:false});assert.deepStrictEqual(ctrl.update(p,frames,allowed),{dkombi:'off',hud:'shown'});
 p=store.update({dkombiEnabled:true});ctrl.update(p,frames,allowed);
 failRelease=true;p=store.update({enabled:false});assert.deepStrictEqual(ctrl.update(p,frames,allowed),{dkombi:'release-pending',hud:'off'});assert(layers.dkombi);
 failRelease=false;assert.deepStrictEqual(ctrl.update(p,frames,allowed),{dkombi:'off',hud:'off'});assert.deepStrictEqual(layers,{});
 p=store.update({enabled:true});assert.deepStrictEqual(ctrl.update(p,frames,function(t){return t==='hud';}),{dkombi:'off',hud:'shown'});
 assert.deepStrictEqual(ctrl.update(p,frames,function(){throw Error('unavailable');}),{dkombi:'off',hud:'off'});
 ctrl.update(p,frames,allowed);assert.deepStrictEqual(ctrl.close(),{dkombi:'off',hud:'off'});assert.deepStrictEqual(ctrl.update(p,frames,allowed),{dkombi:'off',hud:'off'});
 console.log('PASS display master and independent toggles, settings retention, owned layer release, OEM permission, release retry and shutdown');
}finally{fs.readdirSync(dir).forEach(function(f){fs.unlinkSync(path.join(dir,f));});fs.rmdirSync(dir);}
