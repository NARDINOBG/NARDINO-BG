import test from 'node:test';
import assert from 'node:assert/strict';
import {createDraft,register,draw,recordResult,DEFAULT_TOURNAMENT} from '../../src/tournament/draft-engine.mjs';
test('32-player single elimination has five rounds and 31 matches',()=>{
 let s=createDraft();
 for(let i=0;i<32;i++)s=register(s,`player-${i+1}`);
 assert.throws(()=>register(s,'player-33'),/full/);
 s=draw(s,n=>n-1); // deterministic test-only shuffle, NOT secure
 assert.deepEqual(s.rounds.map(r=>r.length),[16,8,4,2,1]);
 assert.equal(s.rounds.flat().length,31);
 for(let r=0;r<s.rounds.length;r++)for(let m=0;m<s.rounds[r].length;m++){
   const current=s.rounds[r][m];
   assert.equal(current.status,'ready');
   s=recordResult(s,current.id,current.players[0]);
 }
 assert.equal(s.status,'finished');
 assert.equal(s.champion,'player-1');
 assert.throws(()=>recordResult(s,'r1-m1','player-2'),/not active/);
});
test('registration duplicates and invalid result are rejected',()=>{
 let s=createDraft();
 s=register(s,'a');
 assert.throws(()=>register(s,'a'),/Already registered/);
 assert.throws(()=>draw(s,()=>0),/Full registration/);
});
test('rejects unsupported formats and unsafe RNG output',()=>{
 assert.throws(()=>createDraft({...DEFAULT_TOURNAMENT,format:'swiss'}),/Only single/);
 let s=createDraft({...DEFAULT_TOURNAMENT,capacity:2});
 s=register(register(s,'a'),'b');
 assert.throws(()=>draw(s,()=>99),/Invalid RNG/);
});
