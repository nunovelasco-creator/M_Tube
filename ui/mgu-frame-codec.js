'use strict';
function makeCodec(){
  'use strict';
  var MAGIC=0x4656474d, HEADER=64, X_READY=0x4d520101;
  function integer(v,min,max){return Number.isInteger(v)&&v>=min&&v<=max;}
  function config(w,h,slots,matrix,range){
    if(!integer(w,16,2048)||!integer(h,16,2048)||w%2||h%2||!integer(slots,1,4)||!integer(matrix,0,1)||!integer(range,0,1)||w*h*3>12*1024*1024)throw new RangeError('Unsupported I420 format');
    return {width:w,height:h,slots:slots,matrix:matrix,range:range,frameBytes:w*h*3/2,fileBytes:HEADER+slots*w*h*3/2};
  }
  function view(bytes){if(!(bytes instanceof Uint8Array))throw new TypeError('Expected Uint8Array');return new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);}
  function header(c,seq,slot){
    c=config(c.width,c.height,c.slots,c.matrix,c.range);
    if(!integer(seq,0,0xffffffff)||!integer(slot,0,c.slots-1))throw new RangeError('Invalid sequence/slot');
    var bytes=new Uint8Array(HEADER),d=view(bytes);
    [MAGIC,1,c.width,c.height,seq,slot,c.slots,c.matrix,c.range].forEach(function(n,i){d.setUint32(i*4,n,true);});return bytes;
  }
  function decodeHeader(bytes,fileBytes){
    if(bytes.length<HEADER)throw new RangeError('Short header');
    var d=view(bytes),u=function(i){return d.getUint32(i*4,true);};
    if(u(0)!==MAGIC||u(1)!==1)throw new Error('Unsupported MGVF header');
    var c=config(u(2),u(3),u(6),u(7),u(8));
    if(!integer(u(5),0,c.slots-1)||!Number.isSafeInteger(fileBytes)||fileBytes<c.fileBytes)throw new RangeError('Invalid slot or truncated file');
    for(var i=9;i<16;i++)if(u(i)!==0)throw new Error('Reserved field not zero');
    return {config:c,seq:u(4),slot:u(5),offset:HEADER+u(5)*c.frameBytes};
  }
  // Offline fixtures only. Not a synchronized live shared-memory writer.
  function fixture(c,frames){
    c=config(c.width,c.height,c.slots,c.matrix,c.range);
    if(!Array.isArray(frames)||!frames.length)throw new RangeError('Frames required');
    var out=new Uint8Array(c.fileBytes),slot=0,seq=0;
    frames.forEach(function(frame){if(!(frame instanceof Uint8Array)||frame.length!==c.frameBytes)throw new RangeError('Invalid I420 frame');slot=(slot+1)%c.slots;out.set(frame,HEADER+slot*c.frameBytes);seq=(seq+1)>>>0;});
    out.set(header(c,seq,slot));return out;
  }
  function packet(type,payload){
    if(!integer(type,1,0xffffffff)||!(payload instanceof Uint8Array)||payload.length>24*1024*1024)throw new RangeError('Invalid packet');
    var out=new Uint8Array(8+payload.length),d=view(out);d.setUint32(0,type,true);d.setUint32(4,payload.length,true);out.set(payload,8);return out;
  }
  function capabilities(payload){
    if(payload.length!==52)throw new RangeError('Invalid X_READY size');
    var d=view(payload),u=function(i){return d.getUint32(i*4,true);},s=function(i){return d.getInt32(i*4,true);};
    if(u(0)!==1)throw new Error('Unknown protocol version');
    var modes=u(1),caps=u(2);
    return {embed:!!(modes&2),frontGate:!!(caps&4),video:!!(caps&16),embedBox:{x:s(3),y:s(4),width:s(5),height:s(6)},appBox:{x:s(7),y:s(8),width:s(9),height:s(10)},refreshMilliHz:u(12)};
  }
  return {config:config,header:header,decodeHeader:decodeHeader,fixture:fixture,packet:packet,capabilities:capabilities,X_READY:X_READY};
}
module.exports=makeCodec();
