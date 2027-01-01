import test from 'node:test';import assert from 'node:assert/strict';import {adminBackURL} from './admin-back.mjs';
globalThis.document={documentElement:{lang:'fr'}};
test('logical editor parents retain language',()=>{
for(let [url,expected] of [['admin.html','./account.html?lang=fr'],['library.html?section=articles&admin=1','./admin.html?lang=fr#editor'],['library.html?section=learning&format=international&admin=1','./library.html?lang=fr&section=learning&group=backgammon&admin=1'],['library.html?section=learning&admin=1','./admin.html?lang=fr#editor'],['news.html?admin=1','./admin.html?lang=fr#editor']])assert.equal(adminBackURL({href:'https://nardinobg.github.io/NARDINO-BG/'+url}),expected);
});
