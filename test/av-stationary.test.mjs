import {test} from 'node:test';
import assert from 'node:assert/strict';
import vehicle from '../apps/tubehaus_mgu/vehicle-state.js';
import output from '../apps/tubehaus_mgu/video-output.js';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
test('park evidence expires and a moving frame is blanked and removed',t=>{
 let now=100;const p=vehicle.createState({now:()=>now});const read=(k,v)=>p.observe(k,v,now);
 assert.equal(p.snapshot().parked,false);read('speed',{speedVehicleCentreOfGravity:0});read('gearbox',{statusActualStageDrive:1});read('selection',{statusGearSelectionDrive:3});read('brake',{statusContactHandBrake:2});assert.equal(p.snapshot().parked,true);
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'av-guard-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));const registry=new Map();const record={videoById:registry,setVideo:(i,f,w,h)=>registry.set(i,{f,w,h})};const s=output.createVideoOutput({width:16,height:16,root,record,allowed:()=>p.snapshot().parked&&p.snapshot().brake==='applied',redraw:()=>{}});
 assert.equal(s.frame(Buffer.alloc(384,80)),true);assert.equal(registry.size,1);const rect=[];assert.equal(s.draw({video:(...a)=>rect.push(a)},0,0,1600,600),true);assert.equal(rect[0][4],600);
 read('speed',{speedVehicleCentreOfGravity:64});assert.equal(s.frame(Buffer.alloc(384,80)),false);assert.equal(registry.size,0);assert.equal(fs.existsSync(s.file),false);now+=2000;assert.equal(p.snapshot().parked,false);
});
