import test from 'node:test';import assert from 'node:assert/strict';
import {languages,resolveMenuLanguage,menuText,makeMenuLanguagePanel} from '../menu-language-panel.mjs';
class Node{
 constructor(tag){this.tagName=tag;this.children=[];this.attributes={};this.events={};this.hidden=false;this.open=false;this.focused=false;}
 append(...children){this.children.push(...children);}
 setAttribute(name,value){this.attributes[name]=String(value);}
 addEventListener(name,fn){this.events[name]=fn;}
 focus(){this.focused=true;}
 click(){this.events.click?.({});}
}
const doc={createElement:tag=>new Node(tag)};
test('canonical 11 language choices, persisted code validation and main menu localization',()=>{
 assert.deepEqual(Object.keys(languages),['en','fa','ar','tr','de','fr','es','it','ru','zh','pt']);
 assert.equal(resolveMenuLanguage('de','fa'),'de');assert.equal(resolveMenuLanguage('invalid','zh'),'zh');assert.equal(resolveMenuLanguage('invalid','xx'),'en');
 for(const locale of Object.keys(languages).filter(x=>!['en','fa'].includes(x))){
  for(const label of ['Play Now','Play Online','Private Match','Tournament','NARDINO Shop','Settings','Language','Main Menu','Account','Sounds'])assert.ok(menuText(locale,label)!==label||['NARDINO Shop','Tournament','Account'].includes(label),locale+': '+label);
 }
 assert.equal(menuText('fa','Play Now','همین حالا بازی کن'),'همین حالا بازی کن');
});
test('single disclosure, selected check, tap selection, same option no reload and Escape focus',()=>{
 const chosen=[];const panel=makeMenuLanguagePanel({document:doc,selected:'fa',onSelect:x=>chosen.push(x)});
 assert.equal(panel.tagName,'details');assert.equal(panel.children.length,2);
 const [summary,list]=panel.children;assert.equal(summary.children[1].textContent,'فارسی');assert.equal(list.children.length,11);
 const buttons=list.children.map(x=>x.children[0]);
 assert.equal(buttons.filter(x=>x.attributes['aria-pressed']==='true').length,1);
 assert.equal(buttons[1].children[1].hidden,false);
 panel.open=true;buttons[4].click();assert.deepEqual(chosen,['de']);assert.equal(summary.children[1].textContent,'Deutsch');assert.equal(summary.children[0].textContent,'Sprache');assert.equal(panel.open,false);assert.equal(summary.focused,true);
 assert.equal(buttons.filter(x=>x.attributes['aria-pressed']==='true').length,1);assert.equal(buttons[4].children[1].hidden,false);assert.equal(buttons[1].children[1].hidden,true);
 buttons[4].click();assert.deepEqual(chosen,['de']);
 panel.open=true;let prevented=false;panel.events.keydown({key:'Escape',preventDefault(){prevented=true},stopPropagation(){}});assert.equal(panel.open,false);assert.equal(prevented,true);
});
