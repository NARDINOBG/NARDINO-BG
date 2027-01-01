import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {adminBackURL,isAdminRoute} from './admin-back.mjs';
import {tournamentLocales,tournamentText} from './backgammon-online/tournament-admin-locales.mjs';
const file=path=>readFileSync(new URL('./'+path,import.meta.url),'utf8');
const base='https://nardinobg.github.io/NARDINO-BG/';
test('actual floating-toolbar Back chooses admin stage before generic routes',()=>{
 const cases=[['admin.html','account.html?lang=fr'],['library.html?section=articles&admin=1','admin.html?lang=fr#editor'],['library.html?section=learning&format=international&admin=1','library.html?lang=fr&section=learning&group=backgammon&admin=1'],['library.html?section=learning&admin=1','admin.html?lang=fr#editor'],['news.html?admin=1','admin.html?lang=fr#editor'],['backgammon-online/tournament-program-admin.html','admin.html?lang=fr']];
 for(const [path,parent] of cases){assert.equal(isAdminRoute({href:base+path}),true);assert.equal(adminBackURL({href:base+path},'fr'),'/NARDINO-BG/'+parent);}
 assert.equal(isAdminRoute({href:base+'library.html'}),false);
 assert.ok(file('site-toolbar.mjs').indexOf('if(isAdminRoute()){location.assign(adminBackURL());return;}')<file('site-toolbar.mjs').indexOf("dispatchEvent(new Event('nardino:back'"));
 assert.match(file('menu-parent-back.mjs'),/event\.defaultPrevented\|\|isAdminRoute\(\)/);
 assert.match(file('admin-dashboard.mjs'),/current.hash='editor';history.replaceState/);
});
test('isolated account gate selects fresh admin unless explicitly delegated',()=>{
 const s=file('account-gate.mjs');
 const loc=s.indexOf('export function documentScope('),end=s.indexOf('const gateParams=',loc);
 const f=new Function('sessionKey','adminSessionKey',s.slice(loc,end).replace('export function','function')+';return documentScope;')('player','admin');
 assert.equal(f(base+'library.html?admin=1'),'admin');assert.equal(f(base+'news.html?admin=1'),'admin');assert.equal(f(base+'library.html'),'player');assert.equal(f(base+'backgammon-online/tournament-program-admin.html'),'admin');assert.equal(f(base+'backgammon-online/tournament-program-admin.html?delegate=1',true),'player');
});
test('tournament interface has static locale coverage and correct relative imports',()=>{
 const s=file('backgammon-online/tournament-program-admin.mjs'),html=file('backgammon-online/tournament-program-admin.html');
 assert.match(s,/import '\.\.\/backgammon-shell/);assert.match(s,/from '\.\.\/nardino-auth-config/);assert.match(s,/from '\.\.\/portal-session/);assert.ok(!html.includes('paidPanel')&&!s.includes("rpc('paid_draft'"));
 for(const m of s.matchAll(/\bt\('([^']+)'\)/g))assert.ok(tournamentLocales[m[1]],m[1]);
 for(const row of Object.values(tournamentLocales))assert.equal(row.length,10);
 assert.equal(tournamentText('Back','fr'),'Retour');
});
class MockNode{
 constructor(){this.hidden=true;this.disabled=false;this.value='';this.selectedIndex=0;this.elements={};this.children=[];this.listeners={};}
 replaceChildren(...children){this.children=children;this.value=children[0]?.value||'';this.selectedIndex=0;}
 append(n){this.children.push(n);}
 addEventListener(k,f){this.listeners[k]=f;}
 querySelectorAll(){return [this];}
 reportValidity(){return true;}
}
async function runTournament({delegate=false,owner=true,allow=true,session=true}={}){
 const nodes=new Map();const get=id=>{if(!nodes.has(id))nodes.set(id,new MockNode());return nodes.get(id);};
 for(const [form,names] of Object.entries({templateForm:['series','start','end','enabled'],eventForm:['title','rules','start','end','opens','closes','format','target'],delegateForm:['email','schedule','results']}))for(const name of names)get(form).elements[name]=new MockNode();
 let calls=[],admin=0,player=0;
 const query={select(){return this},not(){return this},order(){return Promise.resolve({data:[],error:null})}};
 const db={rpc(name){calls.push(name);return Promise.resolve({data:allow?{owner,schedule:true,results:true,templates:[{key:'daily',title:'Daily',start_time:'12:00:00',end_time:'13:00:00',enabled:true}],delegates:[]}:null,error:null})},from(){return query}};
 const doc={getElementById:get,documentElement:{lang:'en'},addEventListener() {},createElement:()=>new MockNode()};
 const loc={href:base+'backgammon-online/tournament-program-admin.html'+(delegate?'?delegate=1':''),pathname:'/NARDINO-BG/backgammon-online/tournament-program-admin.html',hostname:'nardinobg.github.io',search:delegate?'?delegate=1':''};
 const code=file('backgammon-online/tournament-program-admin.mjs').replace(/^import .*;\n/gm,'');
 const run=new Function('document','location','window','origin','key','verifiedAdminSession','verifiedSession','accountURL','installAdminBack','adminBackLabel','tournamentText','localizeTournamentAdmin','Option','confirm','prompt','return async()=>{'+code+'\n}');
 await run(doc,loc,{supabase:{createClient:()=>db}},'https://example.invalid','fake',async()=>{admin++;return session?{token:'fake'}:null;},async()=>{player++;return session?{token:'fake'}:null;},()=>base+'account.html',()=>{},()=>{},k=>k,()=>{},class{constructor(text,value){this.text=text;this.value=value}},()=>true,()=>null)();
 return {get,calls,admin,player};
}
test('authorized tournament loads free controls without writes; staged click remains read-only',async()=>{
 const r=await runTournament();assert.equal(r.admin,1);assert.equal(r.player,0);assert.equal(r.get('eventsPanel').hidden,false);assert.equal(r.get('schedulePanel').hidden,false);assert.deepEqual(r.calls,['nardino_program_admin_state']);
 r.get('eventForm').listeners.submit({preventDefault(){},submitter:new MockNode()});
 assert.deepEqual(r.calls,['nardino_program_admin_state']);assert.equal(r.get('notice').textContent,'Preview changes cannot be saved to the live schedule.');
});
test('ordinary delegate mode respects owner restriction and denied accounts stay hidden',async()=>{
 const owner=await runTournament({delegate:true,owner:true});assert.equal(owner.player,1);assert.equal(owner.admin,0);assert.equal(owner.get('eventsPanel').hidden,true);
 const delegate=await runTournament({delegate:true,owner:false});assert.equal(delegate.get('eventsPanel').hidden,false);assert.equal(delegate.get('delegatesPanel').hidden,true);
 const denied=await runTournament({allow:false});assert.equal(denied.get('eventsPanel').hidden,true);
});
