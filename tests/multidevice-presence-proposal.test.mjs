import test from 'node:test';
import assert from 'node:assert/strict';
// Synthetic model of the proposed lease semantics, not a database integration test.
function leases(){
 const rows=new Map();
 return {
  beat(id,seq,t,bg=false,departed=false){const p=rows.get(id);if(p&&p.seq>=seq)return false;rows.set(id,{seq,t,bg,departed});return true;},
  until(t){return Math.max(0,...[...rows.values()].filter(x=>!x.departed&&x.t+(x.bg?75000:12000)>t).map(x=>x.t+(x.bg?75000:12000)));},
  foreground(t){return [...rows.values()].some(x=>!x.departed&&!x.bg&&x.t+12000>t);}
 };
}
test('phone departure does not extend or kill laptop lease',()=>{const a=leases();a.beat('phone',1,0);a.beat('mac',1,4000);a.beat('phone',2,5000,false,true);assert.equal(a.until(5000),16000);assert.equal(a.until(16000),0);});
test('background lease and foreground proof are separate',()=>{const a=leases();a.beat('phone',1,0,true);a.beat('mac',1,15000);assert.equal(a.until(15000),75000);assert.equal(a.foreground(15000),true);a.beat('mac',2,17000,false,true);assert.equal(a.until(17000),75000);assert.equal(a.foreground(17000),false);assert.equal(a.until(75000),0);});
test('late heartbeat cannot resurrect departed document',()=>{const a=leases();a.beat('phone',2,5000,false,true);assert.equal(a.beat('phone',1,6000),false);assert.equal(a.until(6000),0);a.beat('new-document',1,7000);assert.equal(a.until(7000),19000);});
test('all devices depart; aggregate loss only then',()=>{const a=leases();a.beat('phone',1,0);a.beat('mac',1,1000);a.beat('phone',2,2000,false,true);assert.ok(a.until(2000));a.beat('mac',2,3000,false,true);assert.equal(a.until(3000),0);});
test('same version admits only one state mutation in CAS model',()=>{let version=8,actions=0;const action=(expected)=>{if(expected!==version)return false;version++;actions++;return true;};assert.equal(action(8),true);assert.equal(action(8),false);assert.equal(actions,1);assert.equal(version,9);});
