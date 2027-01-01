import test from 'node:test';
import assert from 'node:assert/strict';
import '../backgammon-online/device-presence.js';
const {create}=globalThis.NardinoDevicePresence;
const room='00000000-0000-4000-8000-000000000001',id='00000000-0000-4000-8000-000000000002';
const ok=data=>({data,error:null}),err=code=>({data:null,error:{code}});
test('V4 enabled; force-authoritative retry uses fresh seq and same device',async()=>{
 const p=create(room,id),calls=[];const reply=await p.transmit(async(name,args)=>{calls.push([name,args]);return ok(calls.length===1?{retryAuthoritative:true}:{ownRemainingMs:123});},{opening:true});
 assert.equal(reply.data.ownRemainingMs,123);assert.equal(p.mode(),'v4');assert.equal(calls.length,2);assert.equal(calls[0][0],'nardino_web_match_presence_v4');assert.equal(calls[1][0],calls[0][0]);assert.equal(calls[0][1].p_seq,1);assert.equal(calls[1][1].p_seq,2);assert.equal(calls[1][1].p_force_authoritative,true);assert.equal(calls[1][1].p_device,id);assert.equal(calls[1][1].p_opening,true);
});
test('network and permission errors never cause legacy fallback',async()=>{
 for(const code of ['NETWORK','42501','500','PGRST301']){const p=create(room,id);let n=0;const reply=await p.transmit(async()=>{n++;return err(code)});assert.equal(reply.error.code,code);assert.equal(n,1);assert.equal(p.mode(),'unknown');}
});
test('undefined function fallback preserves opening then fast then authoritative',async()=>{
 const p=create(room,id),names=[];await p.transmit(async(name)=>{names.push(name);return name.endsWith('_v2')?ok({}):err('PGRST202');},{opening:true});assert.deepEqual(names,['nardino_web_match_presence_v4','nardino_web_opening_presence_preview','nardino_web_match_presence_v3_preview','nardino_web_match_presence_v2']);assert.equal(p.mode(),'legacy');assert.equal(p.fast(),false);names.length=0;await p.transmit(async name=>{names.push(name);return ok({})});assert.deepEqual(names,['nardino_web_match_presence_v2']);
});
test('old result and stale server sequence cannot update clocks',async()=>{
 const p=create(room,id);let resolveOld;const old=p.transmit(()=>new Promise(resolve=>{resolveOld=resolve}));const latest=await p.transmit(async()=>ok({ownRemainingMs:111}));resolveOld(ok({ownRemainingMs:180000}));assert.equal(latest.data.ownRemainingMs,111);assert.equal((await old).stale,true);assert.equal((await p.transmit(async()=>ok({staleDeviceEvent:true,serverTime:'now'}))).stale,true);
});
test('BFCache background keepalive then foreground heartbeat and late departure response',async()=>{
 const p=create(room,id),calls=[];let late;
 await p.transmit(async(name,args)=>{calls.push(args);return ok({})});
 p.invalidate();const hide=p.transmit((name,args)=>{calls.push(args);return new Promise(resolve=>{late=resolve})},{background:true,departed:false,keepalive:true});
 p.invalidate();await p.transmit(async(name,args)=>{calls.push(args);return ok({})});
 late(ok({ownRemainingMs:180000}));assert.equal((await hide).stale,true);assert.deepEqual(calls.map(x=>[x.p_seq,x.p_background,x.p_departed]),[[1,false,false],[2,true,false],[3,false,false]]);
 p.invalidate();await p.transmit(async(name,args)=>{calls.push(args);return ok({})},{departed:true,keepalive:true});assert.equal(calls[3].p_seq,4);assert.equal(calls[3].p_departed,true);
});
test('legacy BFCache fallback does not mark account departed; normal exit does',async()=>{
 const p=create(room,id),seen=[];const call=async(name,args)=>{seen.push([name,args]);return name.endsWith('_v4')?err('42883'):ok({})};await p.transmit(call,{background:true,keepalive:true});assert.equal(seen[1][0],'nardino_web_match_presence_v2');assert.equal(seen[1][1].p_departed,false);assert.equal(seen[1][1].p_background,true);await p.transmit(call,{departed:true,keepalive:true});assert.equal(seen[2][1].p_departed,true);
});
test('separate documents have separate IDs, sequence counters',async()=>{
 const a=create(room,'00000000-0000-4000-8000-000000000003'),b=create(room,'00000000-0000-4000-8000-000000000004'),calls=[];
 const call=async(name,args)=>{calls.push(args);return ok({})};
 await a.transmit(call);await b.transmit(call);assert.notEqual(calls[0].p_device,calls[1].p_device);assert.equal(calls[0].p_seq,1);assert.equal(calls[1].p_seq,1);
});

test('missing secure device identity does not downgrade protocol',async()=>{const p=create(room,null);let calls=0;assert.equal((await p.transmit(async()=>{calls++;return ok({})})).error.code,'DEVICE_ID_UNAVAILABLE');assert.equal(calls,0);});
