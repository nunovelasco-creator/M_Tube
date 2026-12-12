'use strict';
const assert=require('assert'),path=require('path');
for(const edition of ['m_tube','m_tube_g']){
 const base=path.resolve('dist',edition,'source/javascript'),mod=require(path.join(base,'progress-overlay-v17')),model=require(path.join(base,'settings-model')),screen=require(path.join(base,'screen'));
 let now=100;const t=mod.create(()=>now);assert(!t.visible());t.show();assert(t.visible());now+=4999;assert(t.visible());now++;assert(!t.visible());t.show();now+=3000;t.show();now+=4999;assert(t.visible());now++;assert(!t.visible());
 let ops=[],text=[],seek=[];const cv={fillRect:(...a)=>ops.push(a),roundRect(){},text:(v)=>text.push(v),line(){},quad(){}};
 const nav=require(path.join(base,'navigation')).createNavigation(),ui=screen.createScreen({navigation:nav,search(){},shutdown(){},drawVideo(){return true;},seekVideo:d=>{seek.push(d);return true;},now:()=>now});
 const data={prefs:model.values(),media:{item:{id:'DemoVideo01',seconds:120},kind:'video',state:'playing',selectionId:1,position:30,duration:120}};
 function frame(){ops=[];text=[];ui.draw(cv,data);return text.includes('0:30 / 2:00');}
 assert(frame(),'window timeline always drawn');assert(ui.activate('video-window'));assert(frame(),'fullscreen entry');now+=5000;assert(!frame(),'fullscreen timeout');ui.controller(1,'video-window');assert.deepEqual(seek,[5]);assert(frame(),'seek reveals bar');now+=4999;assert(frame());now++;assert(!frame());ui.controller(-1,'video-window');assert.deepEqual(seek,[5,-5]);assert(frame());assert(ui.activate('video-window'));now+=6000;assert(frame(),'window remains visible');
 assert.equal(model.values({fullscreenBarTransparency:'65%'}).fullscreenBarTransparency,'65%');
 ops=[];text=[];mod.render(cv,{x:0,y:0,w:800,h:450},data.media,{fullscreenBarTransparency:'100%'},true);assert.equal(ops.length,0);assert.equal(text.length,0);
 ui.close();console.log(edition+' timeline window/fullscreen/seek/opacity passed');
}
