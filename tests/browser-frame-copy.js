'use strict';
const assert=require('assert'),vm=require('vm');
const script=require('../apps/m_tube/browser-media-page').javascript;
(async()=>{
 let copied=0,closed=0,drawn=0,seq=1,format='I420',matrix='smpte170m';
 const v={videoWidth:16,videoHeight:16,readyState:4,currentTime:1,duration:10,ended:false,paused:false,error:null,getVideoPlaybackQuality:()=>({totalVideoFrames:seq})};
 const canvas={width:16,height:16,getContext(){return {fillRect(){},drawImage(){drawn++;},getImageData(){return {data:new Uint8Array(16*16*4)};}};}};
 class Frame{constructor(){this.format=format;this.visibleRect={x:0,y:0,width:16,height:16};this.colorSpace={fullRange:false,matrix:matrix};}async copyTo(b,o){copied++;assert.deepStrictEqual(JSON.parse(JSON.stringify(o.layout)),[{offset:0,stride:16},{offset:256,stride:8},{offset:320,stride:8}]);b.fill(77);}close(){closed++;}}
 const window={},context={window,document:{getElementById:()=>v,createElement:()=>canvas},VideoFrame:Frame,Uint8Array,Math,Number,btoa:s=>Buffer.from(s,'binary').toString('base64')};
 vm.runInNewContext(script,context);
 let p=await window.__mTubePacket(16,16,true);assert.equal(Buffer.from(p.picture,'base64').length,384);assert.equal(Buffer.from(p.picture,'base64')[0],77);assert.equal(copied,1);assert.equal(closed,1);assert.equal(drawn,0);
 p=await window.__mTubePacket(16,16,true);assert.equal(p.picture,null);
 seq++;format='NV12';p=await window.__mTubePacket(16,16,true);assert.equal(Buffer.from(p.picture,'base64').length,384);assert.equal(drawn,1);assert.equal(closed,2);
 seq++;p=await window.__mTubePacket(16,16,false);assert.equal(p.picture,null);assert.equal(closed,2);
 console.log('Native I420 copy and bounded canvas fallback, duplicate frame and audio-only paths passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
