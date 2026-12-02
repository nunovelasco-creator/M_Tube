import {test} from 'node:test';
import assert from 'node:assert/strict';
import i from '../apps/tubehaus_mgu/i18n.js';
const keys=["previous","next","details","view","mode","refresh","settings","library","fullscreen","browser","player","disabled","parked","preview","noMedia","videos","noVideo","offline","open","configure","searching","metadata","invalid","failed","hidden","demoTitle","demoLibrary","demoAuthor","fit","fill","stretch","modeLabel","previewOnly"];
test('eight locales, all strings present',()=>{assert.equal(i.languages.length,8);for(const [lang] of i.languages)for(const k of keys){assert.ok(i.t(lang,k));assert.notEqual(i.t(lang,k),k);}});
test('unsupported language uses English',()=>assert.equal(i.t('xx','library'),'Library'));
test('Portuguese is European',()=>assert.equal(i.t('pt-PT','settings'),'Definições'));
test('prototype names rejected',()=>assert.equal(i.normalize('__proto__'),'en'));
