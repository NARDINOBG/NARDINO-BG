import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {adminDashboardLocales} from './admin-dashboard-locales.mjs';
const ui=readFileSync(new URL('./admin-analytics.mjs',import.meta.url),'utf8').replace(/^import .*;\n/gm,'').replace(/export /g,'');
class N{constructor(tag){this.tag=tag;this.textContent='';this.children=[];this.dataset={};this.style={};this.value='';}append(...xs){this.children.push(...xs);}replaceChildren(...xs){this.children=xs;}setAttribute(){}addEventListener(){}scrollIntoView(){}querySelector(){return null;}get options(){return this.children;}}
const walk=(n,f)=>f(n)?n:n.children.map(c=>walk(c,f)).find(Boolean);
const wait=async()=>{for(let n=0;n<12;n++)await Promise.resolve();};
test('real account-list search routes server-side, retains filter and pagination, clears back to full list',async()=>{
 const root=new N('div'),document={documentElement:{lang:'en'},head:new N('head'),createElement:tag=>new N(tag),addEventListener(){}},window={addEventListener(){}},location={hostname:'nardinobg.github.io'},calls=[];
 const profile={username:'CurrentUser',player_id:'A1TARGET',created_at:'2026-01-01',confirmed:true};
 const api=async(name,token,args)=>{calls.push([name,args]);if(name.includes('summary'))return {days:[],registered_accounts:100};if(name.includes('country_hours'))return {hours:[],countries:[],days:[]};if(name.includes('capabilities'))return {};if(name.includes('account_search'))return {total:args.p_search==='miss'?0:42,items:args.p_search==='miss'?[]:[profile]};if(name.includes('analytics_accounts'))return {total:100,items:[profile]};return {};};
 const mount=new Function('document','window','location','mountModerationButtons','moderationDialogOpen',ui+';return mountAdminAnalytics;')(document,window,location,()=>{},()=>false);
 mount(root,{api,token:'synthetic',l:en=>en});await wait();
 const verified=walk(root,n=>n.tag==='button'&&n.children.some(c=>c.textContent==='Verified emails'));assert.ok(verified);verified.onclick();await wait();
 const field=()=>walk(root,n=>n.tag==='input'&&n.type==='search'),form=()=>walk(root,n=>n.tag==='form'),last=()=>calls.filter(([name])=>name.endsWith('account_search')||name.endsWith('analytics_accounts')).at(-1);
 field().value='  Current ';form().onsubmit({preventDefault(){}});await wait();
 assert.equal(last()[0],'rpc/nardino_admin_analytics_account_search');assert.equal(last()[1].p_search,'Current');assert.equal(last()[1].p_filter,'verified');assert.equal(last()[1].p_offset,0);
 assert.ok(walk(root,n=>n.tag==='strong'&&n.textContent==='CurrentUser'));assert.ok(!walk(root,n=>n.tag==='strong'&&n.textContent.includes('Username:')));
 walk(root,n=>n.tag==='button'&&n.textContent==='Next').onclick();await wait();assert.equal(last()[1].p_search,'Current');assert.equal(last()[1].p_offset,40);
 field().value='miss';form().onsubmit({preventDefault(){}});await wait();assert.ok(walk(root,n=>n.textContent==='No matching accounts.'));
 walk(root,n=>n.tag==='button'&&n.textContent==='Clear search').onclick();await wait();assert.equal(last()[0],'rpc/nardino_admin_analytics_accounts');assert.equal(last()[1].p_filter,'verified');assert.equal(last()[1].p_offset,0);
});
test('search labels localized and both daily/main cards show username without prefix',()=>{
 for(const key of ['Search by username or Player ID','Search accounts','Clear search','No matching accounts.'])assert.equal(adminDashboardLocales[key].length,9);
 assert.equal((ui.match(/node\('strong',p\.username\|\|l\('Profile incomplete'/g)||[]).length,2);
});
