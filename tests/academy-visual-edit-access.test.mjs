import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
class Node{
 constructor(tag,text=''){this.tagName=tag;this.children=[];this.parentElement=null;this.style={};this.dataset={};this.attrs={};this.textContent=text;this.disabled=false;}
 append(...children){for(const c of children){if(c.parentElement)c.parentElement.children=c.parentElement.children.filter(x=>x!==c);c.parentElement=this;this.children.push(c);}}
 prepend(c){this.append(c);this.children.unshift(this.children.pop());}
 replaceChildren(...children){for(const c of this.children)c.parentElement=null;this.children=[];this.append(...children);}
 after(c){const p=this.parentElement,i=p.children.indexOf(this);if(c.parentElement)c.parentElement.children=c.parentElement.children.filter(x=>x!==c);c.parentElement=p;p.children.splice(i+1,0,c);}
 get firstElementChild(){return this.children[0];}
 querySelectorAll(selector){const f=n=>selector==='[data-block-id]'?n.dataset.blockId!=null:n.tagName===selector;return this.children.flatMap(c=>[...(f(c)?[c]:[]),...c.querySelectorAll(selector)]);}
 setAttribute(k,v){this.attrs[k]=v;}addEventListener(){}scrollIntoView(){this.scrolled=true;}focus(){this.focused=true;}
}
const baseline={en:{articles:['history','culture','federations','events'].map(id=>({id,title:id+' title',subtitle:id+' subtitle',sections:Array.from({length:30},(_,i)=>({type:'paragraph',text:'message '+i}))}))}};
const learning={learning:true,learningIds:['start','sources'],chapters:[{id:'start',title:['Start','شروع'],paragraphs:Array.from({length:30},(_,i)=>['rule '+i,'قانون '+i])}],sources:[['Site','سایت','https://example.com/']]};
const clicked=(root,label)=>root.querySelectorAll('button').find(b=>b.textContent===label);
test('actual Article and Learning mount: edit starts immediately below controls, preserves title1/title2/message, saves local draft without publication',async()=>{
 const source=(await readFile(new URL('../academy-visual-articles.mjs',import.meta.url),'utf8')).replace(/^import \{bindPointerReorder\}.*$/m,'const bindPointerReorder=()=>{};').replace(/^import \{adminBackURL\}.*$/m,'const adminBackURL=()=>"/admin";').replace(/^import \{verifiedAdminSession\}.*$/m,'const verifiedAdminSession=async()=>({token:"synthetic-only"});').replace(/^import \{origin,key\}.*$/m,'const origin="https://mock.invalid",key="test";');
 const {mountVisualArticles}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 const prior={document:globalThis.document,window:globalThis.window,location:globalThis.location,fetch:globalThis.fetch};
 try{
  globalThis.document={createElement:t=>new Node(t)};globalThis.window={addEventListener(){}};globalThis.location={hostname:'nardinobg.github.io',pathname:'/NARDINO-BG/library.html'};
  for(const [data,options] of [[baseline,{}],[learning,{format:'international'}]]){
   let calls=0;globalThis.fetch=async(url)=>{calls++;assert.match(url,/\/rpc\/nardino_(articles|learning)_admin_get$/);return {ok:true,json:async()=>({manifest:null,revision:null})};};
   const root=new Node('div');await mountVisualArticles(root,data,'en',undefined,options);const edit=clicked(root,'Edit');assert.equal(edit.disabled,false);edit.onclick();
   let card=root.querySelectorAll('[data-block-id]')[0],form=card.children[1];assert.equal(form.tagName,'form');assert.equal(form.scrolled,true);let [title1,title2]=form.querySelectorAll('input');assert.equal(title1.focused,true);const body=form.querySelectorAll('textarea')[0];title1.value='Changed title';title2.value='Changed subtitle';body.value='Changed message';form.onsubmit({preventDefault(){}});
   card=root.querySelectorAll('[data-block-id]')[0];assert.ok(card.querySelectorAll('h2').some(x=>x.textContent==='Changed title'));assert.ok(card.querySelectorAll('h3').some(x=>x.textContent==='Changed subtitle'));assert.ok(card.querySelectorAll('p').some(x=>x.textContent==='Changed message'));assert.equal(clicked(root,'Save & Publish').disabled,false);assert.equal(calls,1);
   clicked(root,'Edit').onclick();card=root.querySelectorAll('[data-block-id]')[0];form=card.children[1];assert.equal(form.querySelectorAll('input')[1].value,'Changed subtitle');clicked(form,'Cancel').onclick();assert.equal(clicked(root,'Edit').disabled,false);
  }
 }finally{Object.assign(globalThis,prior);}
});
