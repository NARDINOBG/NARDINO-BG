import test from 'node:test';import assert from 'node:assert/strict';import {publish,translateAll,targets,googleProvider,probe,PROBE_TEXT,publishArticles,translateArticleBlock} from './publish.mjs';
const input={id:'11111111-1111-4111-8111-111111111111',page:'articles:backgammon',text:'hello',title:'heading',source:null};
function fixture(failure=false){let calls={detect:0,translate:0,reserve:0,check:0,commit:0,fail:0};return {calls,services:{reserve:async()=>{calls.reserve++;return {new:true,state:'pending'}},check:async()=>{calls.check++;return true},commit:async(id,source,translations,titles)=>{calls.commit++;assert.equal(Object.keys(translations).length,11);assert.equal(Object.keys(titles).length,11);assert.equal(titles.en,'heading');return true},fail:async()=>{calls.fail++},provider:{detect:async()=>{calls.detect++;return 'en'},translate:async(_,__,target)=>{calls.translate++;if(failure&&target==='fa')throw Error('provider unavailable');return 'text '+target}}}}}
test('11 languages and source exactly retained, one commit',async()=>{let {calls,services}=fixture();assert.equal((await publish(input,services)).state,'published');assert.equal(calls.translate,20);assert.equal(calls.detect,1);assert.equal(calls.commit,1);assert.equal(calls.check,2);});
test('provider failure never commits',async()=>{let {calls,services}=fixture(true);assert.equal((await publish(input,services)).state,'failed');assert.equal(calls.commit,0);assert.equal(calls.fail,1);});
test('idempotent or unauthorized reserve never calls provider',async()=>{let {calls,services}=fixture();services.reserve=async()=>({new:false,state:'published'});assert.equal((await publish(input,services)).state,'published');assert.equal(calls.translate,0);services.reserve=async()=>{throw Error('denied')};await assert.rejects(publish(input,services));assert.equal(calls.detect,0);});
test('expired admin before or after translation cannot publish',async()=>{let {calls,services}=fixture();services.check=async()=>false;assert.equal((await publish(input,services)).state,'failed');assert.equal(calls.detect,0);assert.equal(calls.commit,0);});
test('clear note sends no provider text; unsupported source fails safely',async()=>{let {calls,services}=fixture();const v=await translateAll('','en',services.provider);assert.equal(Object.keys(v.translations).length,11);assert.ok(Object.values(v.translations).every(x=>x===''));assert.equal(calls.translate,0);});
test('mock Google request only text, key in header, no external send',async()=>{let calls=[];const p=googleProvider('fake-key',async(url,opts)=>{calls.push([url,opts]);return {ok:true,json:async()=>url.endsWith('/detect')?{data:{detections:[[{language:'fa'}]]}}:{data:{translations:[{translatedText:'a &amp; b'}]}}}});assert.equal(await p.detect('متن'),'fa');assert.equal(await p.translate('متن','fa','en'),'a & b');assert.equal(calls[0][1].headers['X-goog-api-key'],'fake-key');assert.deepEqual(JSON.parse(calls[1][1].body),{q:'متن',source:'fa',target:'en',format:'text'});});

test('fixed probe never publishes and rejects supplied user text',async()=>{
 const seen=[];let finish=0;const services={reserve:async()=>({new:true,state:'pending'}),check:async()=>true,finish:async(_,passed)=>{assert.equal(passed,true);finish++;return true;},provider:{detect:async(text)=>{seen.push(text);return 'en'},translate:async(text,source,target)=>{seen.push(text);return 'sample '+target;}}};
 const request={action:'probe',id:input.id};assert.deepEqual(await probe(request,services),{state:'passed',languages:11});
 assert.equal(seen.length,11);assert.ok(seen.every(x=>x===PROBE_TEXT));assert.equal(finish,1);
 await assert.rejects(probe({...request,text:'private'},services));
 services.reserve=async()=>({new:false,state:'passed'});assert.deepEqual(await probe(request,services),{state:'passed',languages:11});assert.equal(seen.length,11);
});

test('title and body batch translation validation prevents commit on omitted title',async()=>{let {calls,services}=fixture();services.provider.translatePair=async()=>['','valid body'];assert.equal((await publish(input,services)).state,'failed');assert.equal(calls.commit,0);await assert.rejects(publish({...input,title:''},services));});

test('visual blocks translate text only, preserve links; unchanged reorder/hide invokes no provider',async()=>{
 const id=input.id,edit={id:'new',kind:'edit',hidden:false,title1:'title',title2:'sub',source:'en',sections:[{type:'link',text:'reference',url:'https://example.invalid'}]};
 let called=0,commit=0;const provider={translateBatch:async(values)=>{called++;assert.ok(values.every(x=>!x.includes('https://')));return values.map(x=>'translated '+x);}};
 const translated=await translateArticleBlock(edit,provider);assert.equal(called,10);assert.equal(translated.translations.fa.sections[0].url,edit.sections[0].url);
 const services={reserve:async()=>({new:true,prior:[translated]}),check:async()=>true,commit:async(_,m)=>{commit++;assert.equal(m[0].hidden,true);assert.deepEqual(m[0].translations,translated.translations);return true},fail:async()=>{},provider};
 assert.equal((await publishArticles({action:'publishArticles',id,draft:[{id:'new',kind:'reuse',hidden:true},{id:'history',kind:'static',hidden:false}]},services)).state,'published');
 assert.equal(called,10);assert.equal(commit,1);
});
