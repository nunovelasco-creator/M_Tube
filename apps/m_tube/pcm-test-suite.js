'use strict';
// Self-tests in memory only. No PCM endpoint opens, shell commands or privilege escalation.
const RATE=48000,CHANNELS=2,BITS=16,HZ=440,FRAMES=RATE;
function tone(start,count){if(!Number.isInteger(start)||start<0||!Number.isInteger(count)||count<0||count>FRAMES)throw Error('invalid frames');const b=Buffer.alloc(count*4);for(let i=0;i<count;i++){const v=Math.round(32767*.1*Math.sin(2*Math.PI*HZ*(start+i)/RATE));b.writeInt16LE(v,i*4);b.writeInt16LE(v,i*4+2);}return b;}
function selfTest(){
 const whole=tone(0,FRAMES);let peak=0,sum=0,crossings=0,last=0,stereo=true;
 for(let i=0;i<FRAMES;i++){const v=whole.readInt16LE(i*4);if(v!==whole.readInt16LE(i*4+2))stereo=false;if(last<=0&&v>0)crossings++;last=v;peak=Math.max(peak,Math.abs(v));sum+=v;}
 const format=whole.length===RATE*CHANNELS*(BITS/8)&&stereo&&peak>=3200&&peak<=3300&&Math.abs(sum/FRAMES)<1&&Math.abs(crossings-HZ)<=1?'PASS':'FAIL';
 const chunks=[];for(let i=0;i<FRAMES;i+=960)chunks.push(tone(i,Math.min(960,FRAMES-i)));
 const continuity=Buffer.concat(chunks).equals(whole)?'PASS':'FAIL';
 return {format,continuity,rate:RATE,bits:BITS,channels:CHANNELS,bytes:whole.length,frequency:HZ};
}
function privileges(proc){try{if(!proc||typeof proc.geteuid!=='function')return 'UNKNOWN';const uid=proc.geteuid();return uid===0?'ROOT_CONTEXT':Number.isInteger(uid)&&uid>0?'UNPRIVILEGED':'UNKNOWN';}catch(e){return 'UNKNOWN';}}
function assess(report,proc){
 const r=report||{},local=r.local||{},c=(r.candidates||[]).find(x=>x.name==='OnlineEntertainment'),src=(r.sources||[]).find(x=>x.name==='OnlineEntertainment');
 const b=selfTest();return {format:b.format,continuity:b.continuity,privileges:privileges(proc),catalog:r.catalog==='READABLE'?'PASS':'BLOCKED',source:src&&src.availability==='AVAILABLE'?'PASS':'BLOCKED',front:r.front==='IDLE'?'PASS':r.front==='OCCUPIED'?'OCCUPIED':'UNKNOWN',local:local.state==='READABLE'?'PASS':local.state==='DENIED'?'DENIED':'UNKNOWN',endpoint:c?c.state:'ENDPOINT_UNKNOWN',authorization:'UNVERIFIED',output:'NOT_TESTED',streaming:'NOT_TESTED',sync:'NOT_TESTED',details:b};
}
module.exports={tone,selfTest,privileges,assess};
