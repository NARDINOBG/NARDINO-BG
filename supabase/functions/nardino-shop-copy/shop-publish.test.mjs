import assert from 'node:assert/strict';
import test from 'node:test';
import {processShop} from './shop-publish.mjs';
const targets=['en','fa','ar','tr','de','fr','es','it','ru','zh','pt'];
const blocks=[{id:'a',title1:'Title',title2:'Subheading',message:'Message',hidden:false}];
function fixture(old=[],allowed=true){let calls=0,result=null,failed=0;return {services:{reserve:async()=>({new:true,old}),check:async()=>allowed,commit:async(id,b)=>{result=b;return true},fail:async()=>failed++,provider:{detect:async()=> 'en',translate:async(t,s,to)=>{calls++;return to+' '+t}}},read:()=>({calls,result,failed})};}
test('all eleven fields saved atomically',async()=>{let f=fixture();assert.equal((await processShop({id:'1',anchor:'hero',blocks},f.services)).state,'published');assert.equal(Object.keys(f.read().result[0].translations).length,11);assert.equal(f.read().calls,30);});
test('hide and reorder reuse prior translations',async()=>{let first=fixture();await processShop({id:'1',anchor:'hero',blocks},first.services);let next=fixture(first.read().result);await processShop({id:'2',anchor:'hero',blocks:[{...blocks[0],hidden:true}]},next.services);assert.equal(next.read().calls,0);assert.equal(next.read().result[0].hidden,true);});
test('admin denial no publish',async()=>{let f=fixture([],false);assert.equal((await processShop({id:'3',anchor:'hero',blocks},f.services)).state,'failed');assert.equal(f.read().calls,0);assert.equal(f.read().result,null);});
test('provider failure retains previous',async()=>{let f=fixture();f.services.provider.translate=async()=>{throw Error('provider')};assert.equal((await processShop({id:'4',anchor:'hero',blocks},f.services)).state,'failed');assert.equal(f.read().result,null);});
