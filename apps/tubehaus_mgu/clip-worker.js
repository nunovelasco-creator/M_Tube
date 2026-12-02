'use strict';
// Separate bounded decoder process. Only the parent-created session directory is used.
const fs=require('fs'),path=require('path'),codec=require('./portable-codec');
const dir=process.argv[2];if(!dir)throw Error('Missing session directory');
const input=fs.readFileSync(path.join(dir,'clip.ts')),out=path.join(dir,'frames.i420');
const fd=fs.openSync(out,'wx',0o600);let first=null,frames=[],offset=0,width=0,height=0;
try{
 codec.decodeSegment({segment:input,allowed:()=>true,frame:(b,m)=>{
  if(first===null){first=m.pts;width=m.width;height=m.height;}
  const ms=Math.round((m.pts-first)*1000);
  if(m.width!==width||m.height!==height||ms<0||ms>15000||offset+b.length>32*1024*1024)throw Error('Clip limit');
  let i=0;while(i<b.length){const n=fs.writeSync(fd,b,i,b.length-i,offset+i);if(n<=0)throw Error('Frame write');i+=n;}
  frames.push(ms);offset+=b.length;return true;
 }});
 process.stdout.write(JSON.stringify({width:width,height:height,frames:frames,bytes:offset}));
}finally{fs.closeSync(fd);}
