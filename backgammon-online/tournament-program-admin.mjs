import '/backgammon-shell.mjs?v=rtl-fix';
import {origin,key} from '/nardino-auth-config.mjs';
import {accountURL,verifiedSession} from '/portal-session.mjs';

const $=id=>document.getElementById(id);
const fields=id=>$(id).elements;
const iso=value=>value?new Date(value+'Z').toISOString():null;
const inputDate=value=>value?new Date(value).toISOString().slice(0,16):'';
let db, access, events=[];
let eventId='',templateId='',draftId='';
async function data(request){
 const {data,error}=await request;
 if(error)throw error;
 return data;
}
const rpc=(name,args={})=>data(db.rpc('nardino_program_'+name,args));
function note(value){$('notice').textContent=value;}
function choices(select,rows,empty,selected){
 select.replaceChildren(...(empty?[new Option(empty,'')]:[]),...rows.map(([id,title])=>new Option(title,id)));
 select.value=selected;
 if(select.selectedIndex<0)select.selectedIndex=0;
}
function tasks(form,run){
 form.addEventListener('submit',event=>{
  event.preventDefault();
  void action(run,event.submitter);
 });
}
async function action(run,button){
 if(button)button.disabled=true;
 try{await run();await load();note('Saved.');}
 catch(error){note(error.message||'The operation could not be completed.');}
 finally{if(button)button.disabled=false;}
}
function fillTemplate(){
 const item=access.templates.find(t=>t.key===fields('templateForm').series.value);
 templateId=item.key;
 const form=fields('templateForm');
 form.start.value=item.start_time.slice(0,5);form.end.value=item.end_time.slice(0,5);
 form.start.readOnly=form.end.readOnly=item.key==='monthly';
 form.enabled.checked=item.enabled;
}
function fillPaid(){
 draftId=$('paid').value;
 const item=access.paid_drafts?.find(d=>d.id===draftId);
 const form=fields('paidForm');
 form.title.value=item?.title||'';
 form.fee.value=(item?.entry_cents??1000)/100;
 form.first.value=item?.first_percent??70;
 form.second.value=item?.second_percent??20;
 form.commission.value=item?.commission_percent??10;
 $('removeDraft').hidden=!draftId;
}
async function fillEvent(){
 eventId=$('event').value;
 const item=events.find(t=>t.id===eventId);
 const f=fields('eventForm');
 f.title.value=item?.title||'';
 f.rules.value=item?.rules_note||'';
 for(const [name,column] of Object.entries({start:'starts_at',end:'ends_at',opens:'registration_opens_at',closes:'registration_closes_at'})){
  f[name].value=inputDate(item?.[column]);
  f[name].readOnly=Boolean(item?.drawn_at&&name!=='end');
 }
 f.format.value=item?.format_override||'';
 f.target.value=item?.target_override||'';
 f.format.disabled=f.target.disabled=Boolean(item?.drawn_at);
 $('saveEvent').hidden=!access.schedule||item?.status==='completed';
 $('archiveEvent').hidden=!access.schedule||!item||Boolean(item.drawn_at||item.archived_at);
 $('results').replaceChildren();
 if(!access.results||item?.status!=='running')return;
 const [matches,entries]=await Promise.all([
  data(db.from('nardino_tournament_bracket').select('id,round_no,match_no,entry_a,entry_b,scheduled_at').eq('tournament_id',item.id).is('completed_at',null).order('round_no').order('match_no')),
  data(db.from('nardino_tournament_entries').select('id,display_name').eq('tournament_id',item.id))
 ]);
 if(eventId!==item.id)return;
 const byId=new Map(entries.map(row=>[row.id,row.display_name]));
 for(const match of matches.filter(m=>m.entry_a&&m.entry_b&&Date.parse(m.scheduled_at)<=Date.now())){
  const button=document.createElement('button');
  button.className='bg-button';
  button.textContent='Adjudicate · '+byId.get(match.entry_a)+' / '+byId.get(match.entry_b);
  button.onclick=()=>{
   const a=prompt('Score for '+byId.get(match.entry_a));if(a===null||a.trim()==='')return;
   const b=prompt('Score for '+byId.get(match.entry_b));if(b===null||b.trim()==='')return;
   const why=prompt('Reason for the result decision');if(!why)return;
   void action(()=>rpc('resolve',{p_match:match.id,p_score_a:Number(a),p_score_b:Number(b),p_reason:why}),button);
  };
  $('results').append(button);
 }
}
async function load(){
 access=await rpc('admin_state');
 if(!access){note('This account has no tournament administration access.');return;}
 $('schedulePanel').hidden=!access.schedule;
 $('eventsPanel').hidden=false;
 $('delegatesPanel').hidden=$('paidPanel').hidden=!access.owner;
 events=await data(db.from('nardino_tournaments').select('*').not('program_key','is',null).order('starts_at'));
 choices($('event'),events.map(e=>[e.id,inputDate(e.starts_at).replace('T',' ')+' GMT · '+e.title+(e.archived_at?' · removed':'')]),
  access.schedule?'New free tournament':null,eventId);
 await fillEvent();
 if(access.schedule){
  choices(fields('templateForm').series,access.templates.map(t=>[t.key,t.title]),null,templateId);
  fillTemplate();
 }
 if(access.owner){
  choices($('paid'),(access.paid_drafts||[]).map(d=>[d.id,d.title]),'New paid draft',draftId);
  fillPaid();
  $('delegates').replaceChildren(...(access.delegates||[]).map(item=>{
   const row=document.createElement('li');
   row.textContent=item.email+' · '+[item.schedule&&'Scheduling',item.results&&'Results'].filter(Boolean).join(', ');
   return row;
  }));
 }
}
fields('templateForm').series.onchange=fillTemplate;
$('paid').onchange=fillPaid;
$('event').onchange=()=>fillEvent().catch(error=>note(error.message));
tasks($('templateForm'),()=>{
 const f=fields('templateForm');
 return rpc('save_template',{p_key:f.series.value,p_start:f.start.value,p_end:f.end.value,p_enabled:f.enabled.checked});
});
function eventArgs(archive){
 const f=fields('eventForm');
 return {p_id:eventId||null,p_title:f.title.value,p_start:iso(f.start.value),p_end:iso(f.end.value),p_open:iso(f.opens.value),
  p_close:iso(f.closes.value),p_format:f.format.value||null,p_target:+f.target.value||null,p_rules:f.rules.value,p_archive:archive};
}
tasks($('eventForm'),async()=>{eventId=await rpc('save_event',eventArgs(false));});
$('archiveEvent').onclick=()=>{
 if(confirm('Remove this tournament from the published schedule?')){
  void action(()=>rpc('save_event',eventArgs(true)),$('archiveEvent'));
 }
};
function delegate(revoke){
 const f=fields('delegateForm');
 return rpc('delegate',{p_email:f.email.value,p_schedule:!revoke&&f.schedule.checked,p_results:!revoke&&f.results.checked});
}
tasks($('delegateForm'),()=>delegate(false));
$('removeAccess').onclick=()=>{if($('delegateForm').reportValidity())void action(()=>delegate(true),$('removeAccess'));};
function saveDraft(remove){
 const f=fields('paidForm');
 return rpc('paid_draft',{p_id:draftId||null,p_title:f.title.value,p_entry:Math.round(+f.fee.value*100),
  p_first:+f.first.value,p_second:+f.second.value,p_commission:+f.commission.value,p_remove:remove});
}
tasks($('paidForm'),()=>saveDraft(false));
$('removeDraft').onclick=()=>{
 if(confirm('Delete this paid tournament draft?'))void action(async()=>{await saveDraft(true);draftId='';},$('removeDraft'));
};
try{
 const session=await verifiedSession();
 if(session){
  db=window.supabase.createClient(origin,key,{accessToken:async()=>session.token});
  await load();
 }else{
  $('login').href=accountURL(location.pathname);
  $('login').hidden=false;
 }
}catch(error){note(error.message||'Tournament administration could not be loaded.');}
