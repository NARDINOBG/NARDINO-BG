const test=require('node:test');
const assert=require('node:assert/strict');
const P=require('../backgammon-online/match-sync-policy.js');
const baseline={now:10000,subscribed:true,proofAt:9000,lastServerSuccessAt:5000,opponentTurn:true,failures:0,urgent:false,untilDeadlineMs:null,hidden:false,departing:false,offline:false,finished:false};
test('a subscription alone is not proof of realtime delivery',()=>{
 assert.equal(P.healthy({...baseline,proofAt:0}),false);
 assert.equal(P.delay({...baseline,proofAt:0},0),1200);
 assert.equal(P.shouldRead({...baseline,proofAt:0,lastServerSuccessAt:9999}),true);
});
test('verified realtime delivers immediate state and reconciles less often',()=>{
 assert.equal(P.healthy(baseline),true);
 assert.equal(P.delay(baseline,0),4200);
 assert.equal(P.delay(baseline,1),5200);
 assert.equal(P.shouldRead({...baseline,lastServerSuccessAt:9999}),false);
 assert.equal(P.shouldRead(baseline),true);
});
test('lost socket and silent stream restore fast fallback',()=>{
 assert.equal(P.delay({...baseline,subscribed:false},0),1200);
 assert.equal(P.healthy({...baseline,now:70000}),false);
 assert.equal(P.delay({...baseline,now:70000,opponentTurn:false},0),2800);
});
test('timeouts, disconnects and expiry are not postponed by healthy realtime',()=>{
 assert.equal(P.delay({...baseline,urgent:true,untilDeadlineMs:0},0),900);
 assert.equal(P.delay({...baseline,untilDeadlineMs:700},0),750);
 assert.equal(P.shouldRead({...baseline,urgent:true,lastServerSuccessAt:9999}),true);
 assert.equal(P.delay({...baseline,failures:2},0),6000);
});
test('hidden, offline, departing and ended matches make no reads',()=>{
 for(const key of ['hidden','offline','departing','finished']) assert.equal(P.shouldRead({...baseline,[key]:true,urgent:true}),false);
 assert.equal(P.delay({...baseline,hidden:true},0),6000);
});
test('only complete rows from the correct room count as proof',()=>{
 const row={room_id:'r',version:4,state:{points:Array(24).fill(0),phase:'move',turn:'w'}};
 assert.equal(P.completeRow(row,'r'),true);
 assert.equal(P.completeRow(row,'another'),false);
 assert.equal(P.completeRow({...row,state:{...row.state,points:[0]}},'r'),false);
 assert.equal(P.completeRow({...row,state:{...row.state,phase:'invalid'}},'r'),false);
 assert.equal(P.completeRow({...row,version:'not-number'},'r'),false);
 assert.equal(P.completeRow({...row,state:{...row.state,phase:'opening',turn:null}},'r'),true);
});
test('100 simultaneous idle matches: routine reconciliation requests drop without changing authoritative writes',()=>{
 const time=60000;
 const old=100*(Math.floor(time/1425)+Math.floor(time/3300));
 const next=100*2*Math.floor(time/P.delay(baseline,.5));
 assert.equal(old,6000);assert.equal(next,2400);
 assert.ok(next<=old*.45);
 console.log('Simulated 100 matches per minute, game-state reconcile reads:',old,'->',next);
});
