'use strict';
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path');
const cache=require('../src/next-audio-cache'),recovery=require('../src/recovery-adapter');
const d=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-v2-cache-'));let t=0,permit=true;
try{
 const c=cache.create(d,8,()=>t),ok=()=>permit;
 assert(!c.put('a',Buffer.alloc(9),ok));assert(c.put('a',Buffer.from('abc'),ok));
 assert.equal(c.stats().bytes,3);assert.equal(fs.statSync(path.join(d,'v2-next-audio.bin')).mode&0o777,0o600);
 assert.equal(c.get('a',ok).toString(),'abc');assert.equal(c.stats().bytes,0);assert.equal(c.get('a',ok),null);
 assert(c.put('a',Buffer.from('abc'),ok));permit=false;assert.equal(c.get('a',ok),null);
 permit=true;assert(c.put('a',Buffer.from('abc'),ok));t=60001;assert.equal(c.get('a',ok),null);
 assert.equal(recovery.delay('audio-network-timeout',0,true),1000);assert.equal(recovery.delay('audio-http-503',2,true),4000);
 assert.equal(recovery.delay('audio-http-503',3,true),null);assert.equal(recovery.delay('audio-http-403',0,true),null);assert.equal(recovery.delay('audio-network-timeout',0,false),null);
 console.log('PASS bounded private next-track disk cache, expiry, authorization, one-use and transient retry policy');
}finally{fs.readdirSync(d).forEach(f=>fs.unlinkSync(path.join(d,f)));fs.rmdirSync(d);}
