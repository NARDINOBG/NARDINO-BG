import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {adminDashboardLocales} from './admin-dashboard-locales.mjs';
const ui=readFileSync(new URL('./admin-analytics.mjs',import.meta.url),'utf8').replace(/^import .*;\n/gm,'').replace(/export /g,'');
class N{constructor(tag){this.tag=tag;this.textContent='';this.children=[];this.dataset={};this.style={};this.value='';this.listeners={};this.scrollTop=0;this.clientHeight=100;this.scrollHeight=500;}append(...xs){this.children.push(...xs);}replaceChildren(...xs){this.children=xs;}setAttribute(){}addEventListener(k,f){this.listeners[k]=f;}scrollIntoView(){}querySelector(){return null;}get options(){return this.children;}}
const walk=(n,f)=>f(n)?n:n.children.map(c=>walk(c,f)).find(Boolean);
const wait=async()=>{for(let n=0;n<12;n++)await Promise.resolve();};
test('real account-list search routes server-side, retains filter and pagination, clears back to full list',async()=>{
 const root=new N('div'),document={documentElement:{lang:'en'},head:new N('head'),createElement:tag=>new N(tag),addEventListener(){}},window={addEventListener(){}},location={hostname:'nardinobg.github.io'},calls=[];
 const profile={username:'CurrentUser',player_id:'A1TARGET',created_at:'2026-01-01',confirmed:true};
 const api=async(name,token,args)=>{calls.push([name,args]);if(name.includes('summary'))return {days:[],registered_accounts:100,confirmed_accounts:80};if(name.includes('country_hours'))return {hours:[],countries:[],days:[]};if(name.includes('capabilities'))return {};if(name.includes('account_search'))return {total:args.p_search==='miss'?0:42,items:args.p_search==='miss'?[]:Array.from({length:args.p_offset===40?2:40},()=>profile)};if(name.includes('analytics_accounts'))return {total:100,items:[profile]};return {};};
 const mount=new Function('document','window','location','mountModerationButtons','moderationDialogOpen',ui+';return mountAdminAnalytics;')(document,window,location,()=>{},()=>false);
 mount(root,{api,token:'synthetic',l:en=>en});await wait();
 const verified=walk(root,n=>n.tag==='button'&&n.children.some(c=>c.textContent==='Registered accounts'));assert.ok(verified);assert.equal(verified.children.find(c=>c.tag==='strong').textContent,'80');assert.ok(!walk(root,n=>n.tag==='button'&&n.children.some(c=>['Verified emails','Unconfirmed email accounts'].includes(c.textContent))));verified.onclick();await wait();
 const field=()=>walk(root,n=>n.tag==='input'&&n.type==='search'),records=()=>walk(root,n=>n.className==='nd-stat-scroll nd-account-records'),last=()=>calls.filter(([name])=>name.endsWith('account_search')||name.endsWith('analytics_accounts')).at(-1);
 const input=field(),delay=async()=>{await new Promise(resolve=>setTimeout(resolve,260));await wait();};
 input.value='  Current ';input.listeners.input();await delay();
 assert.equal(last()[0],'rpc/nardino_admin_analytics_account_search');assert.equal(last()[1].p_search,'Current');assert.equal(last()[1].p_filter,'verified');assert.equal(last()[1].p_offset,0);assert.equal(field(),input);
 assert.ok(walk(root,n=>n.tag==='strong'&&n.textContent==='CurrentUser'));assert.ok(!walk(root,n=>n.tag==='strong'&&n.textContent.includes('Username:')));
 records().scrollTop=450;records().listeners.scroll();await wait();assert.equal(last()[1].p_search,'Current');assert.equal(last()[1].p_offset,40);
 input.value='miss';input.listeners.input();await delay();assert.ok(walk(root,n=>n.textContent==='No matching accounts.'));
 input.value='';input.listeners.input();await delay();assert.equal(last()[0],'rpc/nardino_admin_analytics_accounts');assert.equal(last()[1].p_filter,'verified');assert.equal(last()[1].p_offset,0);assert.equal(field(),input);
 assert.ok(!walk(root,n=>n.tag==='button'&&['Next','Previous','Search accounts','Clear search'].includes(n.textContent)));

});
test('search labels localized and both daily/main cards show username without prefix',()=>{
 for(const key of ['Search by username or Player ID','Search accounts','Clear search','No matching accounts.'])assert.equal(adminDashboardLocales[key].length,9);
 assert.equal((ui.match(/node\('strong',p\.username\|\|l\('Profile incomplete'/g)||[]).length,2);
});
