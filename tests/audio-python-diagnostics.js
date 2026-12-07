'use strict';
const assert=require('node:assert/strict'),cp=require('node:child_process'),path=require('node:path');
const src=path.resolve('dist/m_tube/source/javascript'),transport=require(path.join(src,'audio-python-transport'));
const reader=cp.spawnSync('python3',[path.join(src,'audio-https-reader.py')],{input:'{"url":"https://example.invalid/secret"}\n',encoding:'utf8'});
assert.equal(reader.status,1);assert.equal(reader.stderr.trim(),'PYHTTPS_INPUT_INVALID');assert(!reader.stderr.includes('secret'));
const t=transport.create({allowed:()=>true,dependencies:{python:'python3',ca:'/unused'},proxy:{start:()=>({ready:Promise.resolve('http://user:secret@127.0.0.1:1234'),stop(){}})},spawn:(bin,args,opts)=>cp.spawn(bin,['-u','-c',"import sys; sys.stdin.readline(); sys.stderr.write('PYHTTPS_CONNECT_TLS\\n'); sys.exit(1)"],opts)});
const q=t.get({hostname:'fixture.googlevideo.com',path:'/videoplayback?fixture=1',headers:{}},()=>{throw Error('unexpected response');});
const timer=setTimeout(()=>{q.destroy();throw Error('diagnostic timeout');},3000);
q.on('error',e=>{clearTimeout(timer);assert.equal(e.message,'audio-python-connect-tls');console.log('Python HTTPS safe diagnostics: original stage and cause retained.');});
