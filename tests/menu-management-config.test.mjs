import test from 'node:test';import assert from 'node:assert/strict';import {defaultMenuConfig,validateMenuConfig,moveMenuEntry,setMenuHidden,setMenuText,applyPublishedMenu,loadPublishedMenu,MENU_LOCALES,completeMenuTranslations,completeMenuTranslationBatch} from '../menu-management-config.mjs';
test('default matches actual five launchers and fifteen tools; every label all 11 languages',()=>{const c=defaultMenuConfig();assert.equal(c.launcher.length,5);assert.equal(c.tools.length,15);assert.ok(validateMenuConfig(c));for(const e of [...c.launcher,...c.tools])assert.deepEqual(Object.keys(e.titles),MENU_LOCALES);});
test('protected routes cannot hide/delete; optional hide preserves stable ID and undo',()=>{const c=defaultMenuConfig();for(const id of ['play-now','play-online','private-match','account','main-menu','language','sounds','legal','contact','board','dice'])assert.throws(()=>setMenuHidden(c,id,true),/Protected/);const hidden=setMenuHidden(c,'tournament',true);assert.equal(hidden.launcher.find(x=>x.id==='tournament').hidden,true);assert.ok(validateMenuConfig(hidden));assert.equal(setMenuHidden(hidden,'tournament',false).launcher.find(x=>x.id==='tournament').hidden,false);});
test('cannot add route, delete stable ID, duplicate ID, omit locale or inject HTML property',()=>{const c=defaultMenuConfig();for(const breakIt of [x=>x.launcher.pop(),x=>x.launcher[0].url='https://evil.invalid',x=>x.launcher[0].id=x.launcher[1].id,x=>delete x.launcher[0].titles.de,x=>x.launcher[0].hidden=true]){const x=structuredClone(c);breakIt(x);assert.equal(validateMenuConfig(x),false);}});
test('draft reorder and title edits leave original config unchanged',()=>{const c=defaultMenuConfig(),r=moveMenuEntry(c,'launcher','shop-launcher',0);assert.equal(r.launcher[0].id,'shop-launcher');assert.equal(c.launcher[0].id,'play-now');const edited=setMenuText(r,'play-now','en','New label','New caption');assert.equal(edited.launcher.find(x=>x.id==='play-now').titles.en,'New label');assert.equal(c.launcher[0].titles.en,'Play Now');assert.ok(validateMenuConfig(edited));});
test('published config reorders existing actual controls without replacing routes/listeners/auxiliary',()=>{
 const c=moveMenuEntry(setMenuHidden(defaultMenuConfig(),'tournament',true),'launcher','shop-launcher',0);
 const nodes=Object.fromEntries(c.launcher.map(e=>[e.id,{id:e.id,href:'/real/'+e.id,handler:()=>e.id,hidden:false,toggleAttribute(){}}]));
 const extra={id:'install'};
 const parent={children:[nodes['play-now'],nodes['play-online'],nodes['private-match'],nodes.tournament,nodes['shop-launcher'],extra],insertBefore(node,before){this.children=this.children.filter(x=>x!==node);this.children.splice(before?this.children.indexOf(before):this.children.length,0,node);}};
 const bindings=Object.fromEntries(Object.entries(nodes).map(([id,node])=>[id,{node,title:s=>node.label=s,subtitle:s=>node.subtitle=s}]));
 applyPublishedMenu(c,'launcher',parent,bindings,'de');
 assert.equal(parent.children[0],nodes['shop-launcher']);assert.equal(parent.children.at(-1),extra);assert.equal(nodes.tournament.hidden,true);assert.equal(nodes['play-now'].href,'/real/play-now');assert.equal(nodes['play-now'].handler(),'play-now');assert.equal(nodes['play-now'].label,'Jetzt spielen');
});
test('public read accepts only validated publication; absent or malformed response falls back safely',async()=>{let config=defaultMenuConfig();config=setMenuHidden(config,'shop',true);const get=async value=>loadPublishedMenu({origin:'x',key:'key',url:'https://nardinobg.github.io/NARDINO-BG/backgammon-board-lab.html',request:async()=>({ok:true,json:async()=>value})});assert.equal((await get({config})).tools.find(x=>x.id==='shop').hidden,true);const bad=structuredClone(config);bad.launcher[0].hidden=true;assert.deepEqual(await get({config:bad}),defaultMenuConfig());assert.deepEqual(await get({draft:config}),defaultMenuConfig());});

test('Save & Publish only translates pending locales of changed labels, leaves original draft and reviewed labels intact',async()=>{
 const c=defaultMenuConfig();let called=[];const pending={'play-now':{source:'en',remaining:['de','fr']}};
 const x=await completeMenuTranslations(c,pending,async(entry,def,source)=>{called.push([entry.id,source]);return {titles:{de:'Neuer Titel',fr:'Nouveau titre'},subtitles:{de:'Neuer Untertitel',fr:'Nouveau sous-titre'}}});
 assert.deepEqual(called,[['play-now','en']]);assert.equal(x.launcher[0].titles.de,'Neuer Titel');assert.equal(x.launcher[0].titles.fa,c.launcher[0].titles.fa);assert.equal(c.launcher[0].titles.de,'Jetzt spielen');assert.deepEqual(x.launcher[1],c.launcher[1]);
 await assert.rejects(completeMenuTranslations(c,pending,async()=>{throw Error('provider unavailable')}),/provider unavailable/);assert.equal(c.launcher[0].titles.de,'Jetzt spielen');
});

test('automatic publish batches all changed entries into one quota request and preserves untouched locales',async()=>{
 const c=defaultMenuConfig(),pending={'play-now':{source:'en',remaining:['de']},account:{source:'en',remaining:['fa']}};let calls=0;
 const x=await completeMenuTranslationBatch(c,pending,async items=>{calls++;assert.equal(items.length,2);return {'play-now':{titles:{de:'Neu'},subtitles:{de:'CPU neu'}},account:{titles:{fa:'حساب تازه'},subtitles:null}}});
 assert.equal(calls,1);assert.equal(x.launcher[0].titles.de,'Neu');assert.equal(x.tools.find(e=>e.id==='account').titles.fa,'حساب تازه');assert.equal(x.launcher[0].titles.en,c.launcher[0].titles.en);
});
