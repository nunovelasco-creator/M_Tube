'use strict';
const assert=require('assert/strict'),path=require('path'),base=path.resolve('dist/m_tube_pcm/source/javascript'),req=n=>require(path.join(base,n));
const inv=req('smartx-inventory'),sources=[{sourceID:1024,name:'OnlineEntertainment',availability:1},{sourceID:1035,name:'ExternalDeviceUsbFrontA',availability:2}];let links=[];
const sig={proxy:async()=>({shutdown(){}}),call:async(p,m)=>{if(m==='getListMainSources')return {amError:0,listMainSources:sources};if(m==='getListMainSinks')return {amError:0,listMainSinks:[{sinkID:99,name:'MediaSink_Front'}]};if(m==='getListMainConnections')return {amError:0,listConnections:links};throw Error('Not read-only');}};
const io={lstatSync(){const e=Error();e.code='EACCES';throw e;}};
(async()=>{
 let r=await inv.scan(sig,io);assert.equal(r.online,'ADVERTISED_IDLE');assert.equal(r.sources[0].family,'ONLINE_ENTERTAINMENT');assert.equal(r.local.state,'DENIED');assert.equal(r.output,'UNVERIFIED');
 links=[{sourceID:1024,sinkID:99,connectionState:2}];assert.equal((await inv.scan(sig,io)).online,'OCCUPIED');links=[];sources[0].availability=2;assert.equal((await inv.scan(sig,io)).online,'UNAVAILABLE_OR_UNKNOWN');sources[0].availability=1;sources.push({sourceID:1025,name:'OnlineEntertainment',availability:1});assert.equal((await inv.scan(sig,io)).online,'AMBIGUOUS');sources.pop();
 const nav=req('navigation').createNavigation(),prefs=req('settings-model').values({clusterMediaDestination:'both'}),data={prefs,capabilities:{clusterMedia:true,pcmDiagnostics:true,videoQuality:true}};
 const ui=req('screen').createScreen({navigation:nav,language:()=> 'pt-PT',search(){},shutdown(){},setPreference(k,v){assert(req('settings-model').valid(k,v));prefs[k]=v;}});
 const cv={fillRect(){},roundRect(){},text(){},line(){},quad(){}};const draw=()=>ui.draw(cv,data);const activate=id=>{assert(draw().some(x=>x.id===id),id);assert(ui.activate(id),id);};
 nav.open('settings');activate('settings-clusterMedia');activate('cluster-palette');activate('palette-progressColor-red');activate('palette-bufferColor-ice');activate('palette-mediaTextColor-green');activate('back');assert(draw().some(x=>x.id==='option-kombiCover'));activate('settings-next');activate('cluster-palette');activate('palette-close');assert(draw().some(x=>x.id==='option-hudCover'));
 const session={state:'playing',item:{id:'DemoVideo01',title:'Test',seconds:120},position:20};for(const target of ['hud','panel']){const card=req('cluster-media').content(prefs,target,session);assert.equal(card.progressColor,'red');assert.equal(card.bufferColor,'ice');assert.equal(card.textColor,'green');}
 activate('back');activate('settings-display');activate('option-mediaPalette');assert(draw().some(x=>x.id==='palette-progressColor-red'&&x.active));activate('palette-close');assert(draw().some(x=>x.id==='option-mediaPalette'));ui.close();
 console.log('OnlineEntertainment detection and shared HUD/DKOMBI palette: navigation, back, selected colors and renderer contract passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
