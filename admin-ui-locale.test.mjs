import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {uiText,localizeAdminChrome} from './admin-ui-locale.mjs';import {visualLocales} from './admin-visual-locales.mjs';import {adminDashboardLocales} from './admin-dashboard-locales.mjs';
const locales=['ar','tr','de','fr','es','it','ru','zh','pt'];
test('every literal administrative UI key is covered in all nine extra languages',()=>{
 for(const file of ['admin-dashboard.mjs','admin-analytics.mjs','academy-visual-articles.mjs','news.mjs','academy.mjs']){
  const content=readFileSync(new URL('./'+file,import.meta.url),'utf8');
  for(const m of content.matchAll(/\b(?:l|tt|uiText)\(\s*'((?:\\.|[^'])*)'\s*,\s*'((?:\\.|[^'])*)'/g)){
   const key=m[1];assert.ok(visualLocales[key]||adminDashboardLocales[key],file+': '+key);
   for(const lang of locales)assert.ok(uiText(key,m[2],lang).trim(),key+' '+lang);
  }
 }
 for(const table of [visualLocales,adminDashboardLocales])for(const row of Object.values(table)){assert.equal(row.length,9);assert.ok(row.every(x=>typeof x==='string'&&x.trim()));}
});
test('selected language text, English/Persian source fallback, and RTL chrome',()=>{
 assert.equal(uiText('Back','بازگشت','fr'),'Retour');assert.equal(uiText('Back','بازگشت','fa'),'بازگشت');assert.equal(uiText('Back','بازگشت','en'),'Back');
 const fixture={documentElement:{lang:'ar',dir:'',style:{}},querySelector:()=>null};globalThis.document=fixture;
 localizeAdminChrome('Admin','مدیریت','ar');assert.equal(fixture.documentElement.dir,'rtl');localizeAdminChrome('Admin','مدیریت','de');assert.equal(fixture.documentElement.dir,'ltr');
});
