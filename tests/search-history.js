'use strict';
const fs=require('fs'),os=require('os'),path=require('path'),assert=require('assert'),H=require('../apps/m_tube/search-history'),app=require('../apps/m_tube/application');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mtube-recent-'));
async function main(){
 const h=H.create({dir});for(let i=0;i<35;i++)h.add('Pesquisa '+i);h.add('pesquisa 34');assert.equal(h.entries().length,30);assert.equal(h.entries()[0],'pesquisa 34');assert.equal(H.create({dir}).entries().length,30);
 let calls=[],spellCalls=0,resolveSpell;
 const a=app.createApplication({dir,openAudio:()=>{throw Error('not needed');},search:q=>{calls.push(q);return Promise.resolve([]);},spell:()=>{spellCalls++;return new Promise(r=>resolveSpell=r);}});
 assert.equal(a.data().query,'pesquisa 34');
 const pending=a.search();assert.equal(await a.search(),false);assert.equal(spellCalls,1);resolveSpell('BMW Portugal');assert(await pending);assert.equal(a.data().searchHistory[0],'BMW Portugal');
 const cv={fillRect(){},roundRect(){},text(){},line(){}};
 let targets=a.draw(cv);assert(a.activate('search-history'));assert.equal(spellCalls,1);
 targets=a.draw(cv);assert(targets.some(t=>t.id==='search-new'));assert(targets.some(t=>t.id==='recent-next'));a.activate('recent-next');assert(a.draw(cv).some(t=>t.id==='recent-6'));a.activate('recent-prev');targets=a.draw(cv);assert(targets.some(t=>t.id==='recent-1'));a.activate('recent-1');await new Promise(r=>setImmediate(r));assert.equal(calls[calls.length-1],'pesquisa 34');assert.equal(spellCalls,1);
 a.draw(cv);a.activate('search-history');a.draw(cv);a.activate('recent-clear');assert.deepEqual(a.data().searchHistory,[]);assert.equal(a.data().query,'');const bar=a.draw(cv).find(t=>t.id==='search');assert(a.tap(bar.x+10,bar.y+10));assert.equal(spellCalls,2,'touch search directly opens native speller');resolveSpell(null);await new Promise(r=>setImmediate(r));await a.shutdown();
 assert.deepEqual(H.create({dir}).entries(),[]);
 console.log('Persistent recent searches, duplicate keyboard suppression, selection without typing and clear passed.');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).then(()=>fs.rmSync(dir,{recursive:true,force:true}));
