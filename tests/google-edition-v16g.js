'use strict';
const assert=require('assert/strict'),path=require('path'),crypto=require('crypto');
const root=path.resolve('dist'),normal=path.join(root,'m_tube/source/javascript'),google=path.join(root,'m_tube_g/source/javascript');
assert.equal(require(path.join(normal,'edition')).google,false);
assert.equal(require(path.join(google,'edition')).google,true);
assert.equal(require(path.join(google,'version')),(require('../apps/m_tube/app.json').version==='1.7.0'?'V1.7G':['1.7.1','1.7.2'].includes(require('../apps/m_tube/app.json').version)?'V'+require('../apps/m_tube/app.json').version+'G':'V'+require('../apps/m_tube/app.json').version+' G'));
const qr=require(path.join(google,'google-qr')),url='https://www.google.com/device';
const m=qr.encode(url);assert.equal(m.length,37);
assert.equal(crypto.createHash('sha256').update(Buffer.from(m.flat())).digest('hex'),'34d500c4879e86fd341b24be6c2cafa8cfc8f73769c991587b7ac153bbc6c28b');
assert.equal(qr.encode('https://google.com.evil.example/device'),null);
assert.equal(qr.encode('http://www.google.com/device'),null);
assert.equal(qr.encode(url+'?'+ 'x'.repeat(200)),null);
const ops=[];assert(qr.draw({fillRect:(...a)=>ops.push(a)},url,10,20,180));assert.deepEqual(ops[0],[10,20,180,180,'#ffffff']);assert(ops.slice(1).every(a=>a[0]>=26&&a[1]>=36&&a[0]+a[2]<=174&&a[1]+a[3]<=184));
for(const [base,isGoogle] of [[normal,false],[google,true]]){
 const nav=require(path.join(base,'navigation')).createNavigation(),screen=require(path.join(base,'screen')).createScreen({navigation:nav,search(){},shutdown(){}});
 let labels=[];const cv={text:t=>labels.push(t),fillRect(){},roundRect(){},line(){},quad(){}};
 const data={prefs:{},capabilities:{googleAccount:isGoogle,videoQuality:true},googleAccount:isGoogle?{state:'waiting',url,code:'TEST-1234'}:null};
 nav.open('settings');const targets=screen.draw(cv,data);assert.equal(targets.some(t=>t.id==='settings-google'),isGoogle);
 if(isGoogle){assert(labels.includes('Google'));assert(screen.activate('settings-google'));labels=[];screen.draw(cv,data);assert(labels.some(x=>x.includes('TEST-1234')));assert(labels.includes(url));}
 else assert(!labels.includes('Google'));
 screen.close();
}
console.log('Independent edition IDs and version, official QR matrix reference, local rendering, and Google-only menu passed.');
