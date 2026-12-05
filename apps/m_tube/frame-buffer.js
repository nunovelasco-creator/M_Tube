'use strict';
// Back-pressure queue. Do not copy the full accumulated video at each pipe read.
function createFrameBuffer(limit){
 const chunks=[];let offset=0,length=0;
 function push(chunk){
  if(!Buffer.isBuffer(chunk)||chunk.length>limit-length)return false;
  if(chunk.length){chunks.push(chunk);length+=chunk.length;}
  return true;
 }
 function take(n,consume){
  if(!Number.isInteger(n)||n<1||n>length)return null;
  let left=n,index=0,start=offset,out;
  if(chunks[0].length-offset>=n){out=chunks[0].slice(offset,offset+n);start=offset+n;index=start===chunks[0].length?1:0;if(index)start=0;}
  else{
   out=Buffer.allocUnsafe(n);
   while(left){
    const c=chunks[index],len=Math.min(left,c.length-start);
    c.copy(out,n-left,start,start+len);
    left-=len;start+=len;
    if(start===c.length){index++;start=0;}
   }
  }
  if(consume){chunks.splice(0,index);offset=start;length-=n;}
  return out;
 }
 return {push:push,size:()=>length,peek:n=>take(n,false),shift:n=>take(n,true)};
}
module.exports={createFrameBuffer:createFrameBuffer};
