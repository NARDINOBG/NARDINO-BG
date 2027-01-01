import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('./admin-account-moderation.mjs',import.meta.url),'utf8').replace(/^import .*;\n/gm,'').replace(/export /g,'');
class N{
 constructor(tag,text=''){this.tag=tag;this.textContent=text;this.children=[];this.disabled=false;this.value='';this.style={};}
 append(...xs){this.children.push(...xs);}
 setAttribute(){}
 addEventListener(){}
 showModal(){this.open=true;}
 close(){this.open=false;}
 remove(){}
 querySelectorAll(sel){const tags=sel.split(',');const all=[];const walk=n=>{if(tags.includes(n.tag))all.push(n);for(const c of n.children)walk(c);};walk(this);return all;}
}
function find(n,tag,text){if(n.tag===tag&&(text===undefined||n.textContent===text))return n;for(const c of n.children){const hit=find(c,tag,text);if(hit)return hit;}return null;}
function fixture({eligible=true,protectedRow=false}={}){
 const body=new N('body'),document={body,querySelector:()=>null,createElement:tag=>new N(tag)},calls=[];
 const api=async(name,token,args)=>{calls.push([name,args]);if(name.includes('eligibility'))return {eligible,enabled:true};if(name.includes('notice'))return true;};
 const fetcher=async(url,opts)=>{calls.push(['edge',JSON.parse(opts.body)]);return {json:async()=>({state:'deleted'})};};
 const mount=new Function('document','origin','key','fetch','confirm','crypto',source+';return mountModerationButtons;')(document,'https://example.invalid','anon',fetcher,()=>true,{randomUUID:()=> '11111111-1111-4111-8111-111111111111'});
 const card=new N('div');let changed=0;mount(card,{protected:protectedRow,username:'demo',confirmed:true,action_ref:'a'.repeat(64)},{api,token:'dummy',l:en=>en,capabilities:{notice_enabled:true},onChanged:()=>changed++});
 return {body,card,calls,changed:()=>changed};
}
test('row controls protect admins, and blocked linked account cannot submit deletion',async()=>{
 const protectedCase=fixture({protectedRow:true});assert.ok(protectedCase.card.querySelectorAll('button').every(b=>b.disabled));
 const blocked=fixture({eligible:false});await find(blocked.card,'button','Delete account').onclick();const dialog=blocked.body.children[0];assert.equal(find(dialog,'button','Delete permanently').disabled,true);assert.equal(blocked.calls.length,1);
});
test('row deletion requires reason and typed explicit phrase; only confirmed action calls Edge',async()=>{
 const f=fixture();await find(f.card,'button','Delete account').onclick();const dialog=f.body.children[0],form=find(dialog,'form'),reason=find(form,'textarea'),ack=find(form,'input');
 reason.value=' ';ack.value='DELETE NARDINO ACCOUNT';await form.onsubmit({preventDefault(){}});assert.equal(f.calls.length,1);
 reason.value='.';ack.value='wrong';await form.onsubmit({preventDefault(){}});assert.equal(f.calls.length,1);
 ack.value='DELETE NARDINO ACCOUNT';await form.onsubmit({preventDefault(){}});assert.equal(f.calls.length,2);assert.equal(f.calls[1][1].reason,'.');assert.equal(f.changed(),1);
});
test('ban is intentionally disabled, no mutation call',async()=>{const f=fixture();await find(f.card,'button','Ban').onclick();assert.equal(find(f.body,'button','Ban').disabled,true);assert.equal(f.calls.length,0);});
test('edge uses server-only Auth soft-delete with request claim and no direct user data purge',()=>{
 const source=readFileSync(new URL('./supabase/functions/nardino-admin-moderation-delete/index.ts',import.meta.url),'utf8');
 assert.match(source,/SUPABASE_SERVICE_ROLE_KEY/);assert.match(source,/nardino_moderation_delete_claim/);assert.match(source,/should_soft_delete:true/);assert.doesNotMatch(source,/storage\/v1|delete from auth\.users/);
});
