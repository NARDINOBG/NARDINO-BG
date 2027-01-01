import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {melbourneDay,dateWindow,formatMetric,asMinutes} from './admin-analytics.mjs';
const text=readFileSync(new URL('./site-analytics.mjs',import.meta.url),'utf8');
const source=text.replace(/import \{origin,key\} from '\.\/nardino-auth-config\.mjs';/,"const origin='',key='';");
const analytics=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
test('Melbourne day boundaries across summer and winter',()=>{
 assert.equal(melbourneDay(new Date('2026-12-31T12:59:59Z')),'2026-12-31');
 assert.equal(melbourneDay(new Date('2026-12-31T13:00:00Z')),'2027-01-01');
 assert.equal(melbourneDay(new Date('2026-06-30T13:59:59Z')),'2026-06-30');
 assert.equal(melbourneDay(new Date('2026-06-30T14:00:00Z')),'2026-07-01');
 assert.deepEqual(dateWindow(30,'2027-01-01'),{p_from:'2026-12-03',p_to:'2027-01-01'});
 assert.equal(dateWindow(7,'2027-01-01').p_from,'2026-12-26');
});
test('Missing historical telemetry does not become zero',()=>{
 assert.equal(formatMetric(null),'—');assert.equal(asMinutes(null),null);
 assert.equal(formatMetric(0),'0');assert.equal(asMinutes(30),0.5);
});
test('Telemetry has no account identity, URLs or fingerprint fields',()=>{
 const p=analytics.payload('test','uuid',true,false,true);
 assert.deepEqual(Object.keys(p),['p_deployment','p_visitor','p_page_view','p_active','p_playing']);
 assert.equal(p.p_playing,false);
 assert.equal(analytics.payload('production','uuid',false,true,true).p_playing,true);
 assert.equal(analytics.ANALYTICS_COLLECTION_ENABLED,true);
 assert.equal(analytics.ANALYTICS_ALLOWED_DEPLOYMENT,'test');
 assert.equal(analytics.deploymentFor('nardinobg.github.io'),'test');
 assert.equal(analytics.deploymentFor('nardino.games'),'production');
 assert.equal(analytics.deploymentFor('local.example'),null);
});
test('Visitor ID remains stable in browser and rotates after 90 days',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 let i=0;const uuid=()=> 'aaaaaaaa-bbbb-cccc-dddd-'+String(++i).padStart(12,'0');
 const a=analytics.getVisitor(storage,uuid,1000);
 assert.equal(analytics.getVisitor(storage,uuid,1000+100000),a);
 assert.notEqual(analytics.getVisitor(storage,uuid,1000+90*86400000),a);
 assert.equal(i,2);
});
test('Admin SQL has date-range, auth checks, internal RLS and no client time',()=>{
 const sql=readFileSync(new URL('./docs/database/admin-analytics-proposal.sql',import.meta.url),'utf8');
 assert.equal((sql.match(/auth\.uid\(\) is null or not coalesce\(nardino_internal\.is_nardino_admin\(\),false\)/g)||[]).length,2);
 assert.equal((sql.match(/enable row level security/g)||[]).length,4);
 assert.match(sql,/date_bin\(interval '30 seconds',stamp/);
 assert.match(sql,/primary key\(deployment,user_id,bucket_start\)/);
 assert.match(sql,/when coverage is not null and v.day is not null and d.day>=/);
 assert.match(sql,/email_masked/);
 assert.match(sql,/p_to-p_from>89/);
 assert.match(sql,/Australia\/Melbourne/);
});

test('Server collection defaults disabled and ping fails closed before storage',()=>{
 const sql=readFileSync(new URL('./docs/database/admin-analytics-proposal.sql',import.meta.url),'utf8');
 assert.match(sql,/enabled boolean not null default false/);
 assert.match(sql,/values \('test'\),\('production'\) on conflict do nothing/);
 const gate=sql.indexOf('where s.deployment=p_deployment and s.enabled is true) then return; end if;');
 assert.ok(gate>0&&gate<sql.indexOf('insert into nardino_internal.analytics_coverage'));
 assert.match(sql,/revoke all on nardino_internal.analytics_collection_settings from public,anon,authenticated/);
});
test('Unavailable admin summary renders KPI placeholders',()=>{
 const ui=readFileSync(new URL('./admin-analytics.mjs',import.meta.url),'utf8');
 assert.match(ui,/function renderCards\(data=\{\}\)/);
 assert.match(ui,/renderCards\(\);chart.append/);
 assert.match(ui,/Not measured/);
});

test('Default deny: test opt-in only, decline revokes and clears visitor ID',()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 assert.equal(analytics.analyticsPermitted('test',storage),false);
 assert.equal(analytics.setAnalyticsConsent(storage,true),true);
 assert.equal(analytics.analyticsPermitted('test',storage),true);
 assert.equal(analytics.analyticsPermitted('test',storage,true),false);
 assert.equal(analytics.analyticsPermitted('production',storage),false);
 analytics.getVisitor(storage,()=> 'aaaaaaaa-bbbb-cccc-dddd-000000000001',1000);
 analytics.setAnalyticsConsent(storage,false);
 assert.equal(analytics.analyticsPermitted('test',storage),false);
 assert.equal(data.has('nardino-stat-visitor-v1'),false);
});
