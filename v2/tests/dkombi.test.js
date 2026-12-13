'use strict';
var assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),settings=require('../src/dkombi-settings'),dk=require('../src/dkombi-layout');
function measure(s,n){return Array.from(s).length*n*.6;}
var area={w:520,h:300},track={title:'Uma música com um nome bastante comprido para o quadrante digital '+ '🎵'.repeat(30),artist:'Um autor com um nome extremamente longo',position:42,duration:200,bufferRatio:.6};
var p=settings.normalize(),m=dk.layout(area,track,p,measure);
assert.equal(m.lines.length,3);assert.equal(m.bar.ratio,.21);assert(m.lines[0].text.length<track.title.length);
function bounds(a,m){m.lines.forEach(function(l){assert(l.x>=0&&l.y>=0&&l.x+l.w<=a.w&&l.y+l.h<=a.h);});for(var i=1;i<m.lines.length;i++)assert(m.lines[i-1].y+m.lines[i-1].h<=m.lines[i].y);if(m.bar){assert(m.bar.x>=0&&m.bar.y>=0&&m.bar.x+m.bar.w<=a.w&&m.bar.y+m.bar.h<=a.h);m.lines.forEach(function(l){assert(l.y+l.h<=m.bar.y);});}}
bounds(area,m);
var hidden=dk.layout(area,track,{showTitle:false,showArtist:false,showTime:false,showProgress:false},measure);assert.equal(hidden.lines.length,0);assert.equal(hidden.bar,null);
var only=dk.layout(area,track,{showTitle:false,showArtist:true,showTime:false,showProgress:false},measure);assert.deepStrictEqual(only.lines.map(function(l){return l.kind;}),['artist']);
var small=dk.layout(area,{title:'A',artist:'B',duration:100},{titlePx:18,artistPx:15,barWidthPercent:30,barHeightPx:5},measure);
var large=dk.layout(area,{title:'A',artist:'B',duration:100},{titlePx:54,artistPx:40,barWidthPercent:95,barHeightPx:24},measure);
assert(large.lines[0].fontPx>small.lines[0].fontPx);assert(large.lines[1].fontPx>small.lines[1].fontPx);assert(large.bar.w>small.bar.w);assert(large.bar.h>small.bar.h);bounds(area,large);
var fixed=dk.layout(area,track,{textMode:'ellipsis',maxTitleChars:15,maxArtistChars:10},measure);assert(Array.from(fixed.lines[0].text).length<=15);assert(Array.from(fixed.lines[1].text).length<=10);
[ {w:80,h:40},{w:1920,h:720},{w:180,h:80,topReserve:30},{w:520,h:300,topReserve:110} ].forEach(function(a){bounds(a,dk.layout(a,track,{titlePx:64,artistPx:48,timePx:40,barHeightPx:30,barWidthPercent:100},measure));});
assert.equal(dk.layout(area,{title:'A',position:3,duration:0},p,measure).bar,null);
assert.equal(dk.layout(area,{title:'A',position:999,duration:100},p,measure).bar.ratio,1);
var drawn=[];var preview=dk.render(area,track,{showArtist:false},{measureText:measure,drawText:function(s,x,y,n,k){drawn.push(k);},drawProgress:function(){drawn.push('bar');}});assert.deepStrictEqual(drawn,['title','time','bar']);bounds(area,preview);
var dir=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-v2-dk-'));try{var store=settings.create(dir);store.update({titlePx:48,showArtist:false,barHeightPx:15,unknown:'ignored'});var loaded=settings.create(dir).get();assert.equal(loaded.titlePx,48);assert.equal(loaded.showArtist,false);assert.equal(loaded.barHeightPx,15);assert(!('unknown' in loaded));assert.equal(fs.statSync(path.join(dir,'dkombi-v2.json')).mode&0o777,0o600);store.reset();assert.deepStrictEqual(settings.create(dir).get(),settings.normalize());}finally{fs.readdirSync(dir).forEach(function(f){fs.unlinkSync(path.join(dir,f));});fs.rmdirSync(dir);}
console.log('PASS DKOMBI independent visibility, font sizes, progress geometry, text fit, bounds, renderer port and persisted settings');
