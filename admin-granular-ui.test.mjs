import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('./admin-dashboard.mjs',import.meta.url),'utf8').replace(/^import .*;\n/gm,'').replace(/await import\('\.\/admin-analytics\.mjs\?v=aggregate-789'\)/,"await Promise.resolve({mountAdminAnalytics:mockMount})").replace(/await import\('\.\/tournament-preview-panel\.mjs\?v=1'\)/,"await Promise.resolve({mountTournamentPreview:mockTournament})");
class N{constructor(tag,text='',cls=''){this.tag=tag;this.textContent=text;this.className=cls;this.children=[];this.value='';this.hidden=false;this.disabled=false;this.attributes={};this.listeners={};this.scrollTop=0;this.clientHeight=100;this.scrollHeight=300;}append(...xs){for(const x of xs){x.parent=this;this.children.push(x);}}replaceChildren(...xs){for(const x of this.children)x.parent=null;this.children=[];this.append(...xs);}setAttribute(k,v){this.attributes[k]=v;}removeAttribute(){}addEventListener(k,f){this.listeners[k]=f;}insertBefore(n,o){this.children.splice(this.children.indexOf(o),0,n);n.parent=this;}remove(){this.parent.children=this.parent.children.filter(n=>n!==this);this.parent=null;}focus(){}click(){return this.onclick?.();}get firstElementChild(){return this.children[0];}get isConnected(){return this.root===true||this.parent?.isConnected===true;}}
const walk=(n,f)=>f(n)?n:n.children.map(c=>walk(c,f)).find(Boolean);
const collect=(n,f)=>[...(f(n)?[n]:[]),...n.children.flatMap(c=>collect(c,f))];
async function fixture(main=true,sections=[],ready=true){
 const root=new N('div');root.root=true;const document={querySelector:()=>root,documentElement:{lang:'en'},querySelectorAll:()=>[]},window={addEventListener(){}},location={href:'https://nardinobg.github.io/NARDINO-BG/admin.html',pathname:'/NARDINO-BG/admin.html',search:'',hash:''},sessionStorage={getItem:()=>main?'main':'ordinary'},history={replaceState(_a,_b,url){location.href=url.href;location.hash=url.hash;}};
 const calls=[];let roster=[{user_id:'main',email:'main@example.invalid',role:'super_admin'},{user_id:'ordinary',email:'ordinary@example.invalid',role:'admin'}],chosen=new Set(sections),mounts=0,disposed=0,tournamentMounts=0,tournamentDisposed=0,dirty=false,confirmed=true,candidates=[{email:'me@example.invalid',confirmed:true,username:'Me'},{email:'mira@example.invalid',confirmed:true,username:'Mira'},{email:'alex@example.invalid',confirmed:true,username:'Alex'}],newPermissions={},unread=3,inboxCallback;
 const element=(...args)=>new N(...args),row=(cls,...nodes)=>{const el=new N('div','',cls);el.append(...nodes);return el},action=(label,run)=>Object.assign(new N('button',label),{onclick:run});
 const fetch=async(url,opts)=>{const path=url.split('/rest/v1/')[1],args=opts.body?JSON.parse(opts.body):undefined;calls.push([path,args]);let data=[];
 if(path.includes('nardino_admin_enter'))data=true;else if(path.includes('scope_snapshot'))data={ready,main_admin:main,sections:[...chosen]};
 else if(path.startsWith('nardino_admins?'))data=roster;else if(path.includes('permission_list'))data={ready:true,items:[{user_id:'ordinary',sections:[...chosen]},...Object.entries(newPermissions).map(([user_id,sections])=>({user_id,sections}))]};
 else if(path.includes('permission_set')){if(args.p_enabled)chosen.add(args.p_section);else chosen.delete(args.p_section);data=true;}
 else if(path.includes('admin_add_candidates')){const q=args.p_search.toLowerCase(),rows=candidates.filter(x=>x.email.startsWith(q)||x.username.toLowerCase().startsWith(q));data={items:rows.slice(args.p_offset,args.p_offset+args.p_limit),total:rows.length,grant_enabled:true};}
 else if(path.includes('admin_add_with_permissions')){roster.push({user_id:'new',email:args.email_address,role:'admin'});newPermissions.new=args.p_sections;candidates=candidates.filter(x=>x.email!==args.email_address);data=true;}
 else if(path.includes('nardino_support_stage_snapshot'))data={counts:[{unread}],read_ids:[]};
 else if(path.includes('feedback_score'))data=[{responses:0}];
 return {ok:true,status:200,headers:{get:()=> 'application/json'},json:async()=>data};};
 const mockMount=host=>{mounts++;host.append(new N('section','Analytics only'));return {disposeAnalytics:()=>disposed++}};
 const mockTournament=async(host)=>{tournamentMounts++;host.append(new N('section','Tournament preview only'));return {dirty:()=>dirty,dispose:()=>tournamentDisposed++}};
 const renderSupportInbox=async(host,_token,{onUnreadSnapshot})=>{inboxCallback=onUnreadSnapshot;onUnreadSnapshot({counts:[{unread}]});calls.push(['support-inbox']);host.append(new N('section','Grouped inbox only'));return {dispose:()=>{}};};
 const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
 const render=await new AsyncFunction('document','window','location','sessionStorage','fetch','verifiedAdminSession','element','row','action','localizeAdminChrome','installAdminBack','adminDashboardSection','uiText','origin','key','confirm','mockMount','mockTournament','renderSupportInbox','history',source+';return renderRoute;')(document,window,location,sessionStorage,fetch,async()=>({user:{id:main?'main':'ordinary',email:main?'main@example.invalid':'ordinary@example.invalid'},token:'fake'}),element,row,action,()=>{},()=>{},()=>location.hash.slice(1)||'home',en=>en,'https://example.invalid','anon',()=>confirmed,mockMount,mockTournament,renderSupportInbox,history);
 async function go(hash){location.hash=hash;location.href='https://nardinobg.github.io/NARDINO-BG/admin.html'+hash;calls.length=0;await render();for(let n=0;n<12;n++)await Promise.resolve();}
 return {root,calls,go,setUnread:n=>{unread=n;inboxCallback?.({counts:[{unread}]});},counts:()=>[mounts,disposed,tournamentMounts,tournamentDisposed],dirty:v=>dirty=v,confirm:v=>confirmed=v,location};
}
const nav=f=>walk(f.root,n=>n.className==='admin-tabs-host');const panel=f=>walk(f.root,n=>n.className==='admin-panel-host');
test('Main default Analytics, persistent six tabs, only one active view, tournament draft protected',async()=>{
 const f=await fixture(true,['ratings']);const n=nav(f);assert.equal(collect(n,x=>x.tag==='a').length,6);assert.ok(walk(panel(f),x=>x.textContent==='Analytics only'));
 assert.equal(walk(n,x=>x.tag==='a'&&x.textContent==='Analytics').attributes['aria-current'],'page');
 await f.go('#tournament');assert.equal(nav(f),n);assert.ok(walk(panel(f),x=>x.textContent==='Tournament preview only'));assert.ok(!walk(panel(f),x=>x.textContent==='Analytics only'));
 assert.deepEqual(f.counts(),[1,1,1,0]);
 f.dirty(true);f.confirm(false);await f.go('#messages');assert.equal(f.location.hash,'#tournament');assert.ok(walk(panel(f),x=>x.textContent==='Tournament preview only'));
 f.confirm(true);await f.go('#messages');assert.ok(walk(panel(f),x=>x.textContent==='Grouped inbox only'));assert.deepEqual(f.counts(),[1,1,1,1]);
});
test('Main row no permission actions; seven ordinary tiles toggle exact RPC',async()=>{
 const f=await fixture(true,['ratings']);await f.go('#administrators');
 const main=walk(panel(f),n=>n.tag==='li'&&n.textContent.includes('main@example.invalid'));assert.equal(main.children.length,0);
 const ordinary=walk(panel(f),n=>n.tag==='li'&&n.textContent.includes('ordinary@example.invalid'));
 const tiles=collect(ordinary,n=>n.className==='admin-permission');assert.equal(tiles.length,7);
 const analytics=tiles.find(n=>n.textContent==='Analytics'),ratings=tiles.find(n=>n.textContent==='Ratings');
 assert.equal(analytics.attributes['aria-pressed'],'false');assert.equal(ratings.attributes['aria-pressed'],'true');
 await analytics.onclick();assert.equal(analytics.attributes['aria-pressed'],'true');assert.deepEqual(f.calls.at(-1)[1],{p_target:'ordinary',p_section:'analytics',p_enabled:true});
});
test('ordinary starts first allowed panel and cannot directly access unauthorized routes; Library limited',async()=>{
 const f=await fixture(false,['messages','articles']);
 assert.deepEqual(collect(nav(f),n=>n.tag==='a').map(n=>n.textContent),['Messages','Library']);
 assert.ok(walk(panel(f),n=>n.textContent==='Grouped inbox only'));
 await f.go('#admin-analytics');assert.ok(walk(panel(f),n=>n.textContent==='You do not have permission for this section.'));assert.equal(f.counts()[0],0);
 await f.go('#administrators');assert.ok(!f.calls.some(([path])=>path.startsWith('nardino_admins?')));
 await f.go('#editor');assert.deepEqual(collect(panel(f),n=>n.tag==='a').map(n=>n.textContent),['Articles']);
});
test('main-only account moderation under Analytics permission; test-only tournament RPC allowlist',()=>{
 const ui=readFileSync(new URL('./admin-analytics.mjs',import.meta.url),'utf8');assert.match(ui,/if\(capabilities&&capabilities\.can_moderate!==false\)mountModerationButtons/);
 const tournament=readFileSync(new URL('./tournament-preview-panel.mjs',import.meta.url),'utf8');
 assert.match(tournament,/\['nardino_tournament_preview_access','nardino_tournament_preview_list','nardino_tournament_preview_publish'\]/);
 assert.doesNotMatch(tournament,/nardino_program_admin_state|nardino_program_save|nardino_tournament_create/);
});

test('one candidate search, debounced prefix suggestions, exact selection, single atomic role+scope grant',async()=>{
 const f=await fixture(true);await f.go('#administrators');const p=panel(f),search=walk(p,n=>n.tag==='input'&&n.type==='search');
 assert.ok(search);assert.equal(search.placeholder,'Search account');assert.equal(collect(p,n=>n.tag==='input').length,1);
 assert.ok(!walk(p,n=>n.tag==='select'));assert.ok(!walk(p,n=>n.tag==='button'&&['Next','Previous','Search accounts'].includes(n.textContent)));
 const wait=()=>new Promise(resolve=>setTimeout(resolve,260));
 search.value='M';search.listeners.input();await wait();let choices=collect(p,n=>n.className==='admin-candidate-option');assert.deepEqual(choices.map(x=>x.textContent),['me@example.invalid','mira@example.invalid']);
 search.value='ME';search.listeners.input();await wait();choices=collect(p,n=>n.className==='admin-candidate-option');assert.deepEqual(choices.map(x=>x.textContent),['me@example.invalid']);
 assert.equal(f.calls.filter(([name])=>name.includes('admin_add')).length,2);
 choices[0].onclick();const form=walk(p,n=>n.className.includes('admin-candidate-grant'));assert.equal(form.hidden,false);
 const tiles=collect(form,n=>n.className==='admin-permission');assert.equal(tiles.length,7);
 tiles.find(n=>n.textContent==='Messages').onclick();tiles.find(n=>n.textContent==='Library').onclick();
 assert.equal(tiles.find(n=>n.textContent==='Messages').attributes['aria-pressed'],'true');
 await form.onsubmit({preventDefault(){}});const call=f.calls.filter(([name])=>name.endsWith('admin_add_with_permissions'));assert.equal(call.length,1);assert.deepEqual(call[0][1],{email_address:'me@example.invalid',p_sections:['messages','articles','learning','news','legal'],p_confirmed:true});
 assert.ok(walk(p,n=>n.tag==='li'&&n.textContent.includes('me@example.invalid')));assert.ok(!walk(p,n=>n.className==='admin-candidate-option'&&n.textContent==='me@example.invalid'));
});

test('Messages badge uses scoped server counts, updates on read, and disappears when zero',async()=>{const f=await fixture(true);const badge=()=>walk(nav(f),x=>x.className==='admin-message-unread');assert.equal(badge().textContent,'3');await f.go('#messages');assert.equal(badge().textContent,'3');f.setUnread(2);assert.equal(badge().textContent,'2');f.setUnread(0);assert.equal(badge().hidden,true);assert.equal(badge().textContent,'');await f.go('#ratings');assert.equal(badge().hidden,true);});
test('Viewer without Messages permission does not fetch message counts',async()=>{const f=await fixture(false,['ratings']);assert.equal(walk(nav(f),x=>x.className==='admin-message-unread'),undefined);assert.equal(f.calls.some(([path])=>path.includes('support_stage_snapshot')),false);});

test('ordinary fails closed on inactive scope service even when returned sections include privileged names',async()=>{const f=await fixture(false,['analytics','messages','administrators'],false);assert.equal(collect(nav(f),n=>n.tag==='a').length,0);await f.go('#admin-analytics');assert.equal(f.counts()[0],0);await f.go('#administrators');assert.ok(!f.calls.some(([path])=>path.startsWith('nardino_admins?')));});
