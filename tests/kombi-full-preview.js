'use strict';
const assert=require('assert/strict'),e=require('../apps/m_tube/kombi-shade-editor'),m=require('../apps/m_tube/settings-model');
const v=e.viewport({x:280,y:154,w:760,h:368},true),p=m.values({kombiShadeWidth:'50%',kombiShadeHeight:'50%'});
assert(Math.abs(v.w/v.h-1920/720)<1e-9);assert(v.x>=280&&v.y>=154&&v.x+v.w<=1040&&v.y+v.h<=522);
const r=e.rect(p),a=e.begin(p,v,v.x+(r.x+5)*v.k,v.y+(r.y+5)*v.k);assert(a);const next=e.drag(p,v,a,v.x+100*v.k,v.y+60*v.k);assert.equal(e.rect({...p,...next}).x,95);assert.equal(e.rect({...p,...next}).y,55);
console.log('Full cluster context and absolute shade drag coordinates passed.');
