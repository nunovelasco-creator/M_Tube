import {test} from 'node:test';
import assert from 'node:assert/strict';
import c from '../apps/tubehaus_mgu/catalog.js';
test('valid video metadata',()=>assert.deepEqual(c.normalize([{type:'video',videoId:'abcdefghijk',title:'Hello',author:'Test',lengthSeconds:30,url:'ignored'}]),[{id:'abcdefghijk',title:'Hello',author:'Test',authorId:'',seconds:30}]));
test('non-video and malformed ids excluded',()=>assert.deepEqual(c.normalize([null,{type:'channel',videoId:'abcdefghijk'},{type:'video',videoId:'../bad'}]),[]));
test('malformed response fails',()=>assert.throws(()=>c.normalize({})));
test('metadata limit',()=>assert.equal(c.normalize(Array(60).fill({type:'video',videoId:'abcdefghijk'})).length,40));
test('query is encoded and base path retained',()=>{const u=c.endpoint('https://example.org/tube','a & b');assert.equal(u.pathname,'/tube/api/v1/search');assert.equal(u.searchParams.get('q'),'a & b');});
test('insecure and credential URLs refused',()=>{for(const u of ['http://example.org','https://user:pass@example.org','https://example.org/?token=x','file:///tmp/x'])assert.throws(()=>c.endpoint(u,'x'));});
