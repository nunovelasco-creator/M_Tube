'use strict';
const assert=require('assert'),path=require('path'),fs=require('fs'),os=require('os');
(async()=>{for(const edition of ['m_tube','m_tube_g']){
 const base=path.resolve('dist',edition,'source/javascript'),req=n=>require(path.join(base,n));
 const model=req('settings-model'),screen=req('screen'),nav=req('navigation').createNavigation(),data={prefs:model.values(),items:Array.from({length:8},(_,i)=>({id:'DemoVideo0'+i,title:'Video '+i})),capabilities:{videoQuality:true,clusterMedia:true,googleAccount:edition==='m_tube_g',region:true,audioProbe:true,mguDiagnostics:true}};
 const cv={fillRect(){},roundRect(){},text(){},line(){},quad(){}};let chosen=null;
 const ui=screen.createScreen({navigation:nav,search(){},shutdown(){},video:v=>chosen=v,audio(){},toggleFavorite(){},togglePlaylist(){},drawThumbnail:()=>true});
 nav.open('search',{query:'fixture'});let targets=ui.draw(cv,data);assert.equal(targets.filter(x=>x.id.startsWith('item-')).length,6);assert(!targets.some(x=>/^(favorite|save|audio)-/.test(x.id)));assert(targets.filter(x=>x.id.startsWith('item-')).every(x=>x.w>=400&&x.h>=150));
 assert(ui.activate('list-next'));targets=ui.draw(cv,data);assert.equal(targets.filter(x=>x.id.startsWith('item-')).length,2);assert(ui.activate('item-DemoVideo06'));assert.equal(chosen.id,'DemoVideo06');
 nav.open('library');targets=ui.draw(cv,data);assert(targets.some(x=>x.id==='favorite-DemoVideo00'));assert(targets.some(x=>x.id==='save-DemoVideo00'));assert(targets.some(x=>x.id==='audio-DemoVideo00'));
 nav.open('settings');targets=ui.draw(cv,data);assert(targets.every(x=>x.y+x.h<=screen.height));assert(ui.activate('settings-tubehausAdvanced'));targets=ui.draw(cv,data);assert(targets.some(x=>x.id==='option-sabrPlayerInfo'));assert(targets.some(x=>x.id==='option-tubehausMaxQuality'));assert(ui.activate('settings-next'));targets=ui.draw(cv,data);assert(targets.some(x=>x.id==='option-sabrStartupSeconds'));assert(targets.some(x=>x.id==='option-sabrDiskMB'));ui.close();
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-library-v17-'));
 try{
  const lib=req('library').createLibrary({dir:root}),v=data.items[0];lib.addSelected(v);lib.addSelected(v);assert.equal(lib.snapshot().selectedVideos.length,1);assert.equal(lib.snapshot().favorites.length,0);assert.equal(lib.snapshot().playlists[0].items.length,0);lib.togglePlaylist('saved',v);lib.togglePlaylist('saved',v);assert.equal(lib.snapshot().selectedVideos.length,1);
  assert.equal(req('library').createLibrary({dir:root}).snapshot().selectedVideos[0].id,v.id);
  const store=req('settings-store').createSettings({dir:root,capabilities:{}});assert(store.set('sabrStartupSeconds','2'));assert(store.set('sabrDiskMB','2048'));assert(store.set('tubehausStartupQuality','480'));assert.equal(req('settings-store').createSettings({dir:root,capabilities:{}}).get('sabrDiskMB'),'2048');
 }finally{fs.rmSync(root,{recursive:true,force:true});}
 console.log(edition+' six-card search, separate library/likes and advanced settings persistence passed');
}})().catch(e=>{console.error(e);process.exitCode=1;});
