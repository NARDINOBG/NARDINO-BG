import '../backgammon-shell.mjs?v=rtl-fix';
import {origin,key} from '../nardino-auth-config.mjs';
import {accountURL,verifiedSession,verifiedAdminSession} from '../portal-session.mjs?v=player-session-1';
import {installAdminBack,adminBackLabel} from '../admin-back.mjs?v=2';
import {tournamentText,localizeTournamentAdmin} from './tournament-admin-locales.mjs?v=3';
import {formatScheduledDate,recurringDays,nextScheduledTournament,endOnThirdDay,validEventDates} from './tournament-admin-dates.mjs?v=1';

const $=id=>document.getElementById(id);
const fields=id=>$(id).elements;
const iso=value=>value?new Date(value+'Z').toISOString():null;
const inputDate=value=>value?new Date(value).toISOString().slice(0,16):'';
let db, access, events=[];
let eventId='',templateId='',creating=false;
const staging=location.hostname==='nardinobg.github.io'&&location.pathname.startsWith('/NARDINO-BG/');
const delegateMode=new URLSearchParams(location.search).get('delegate')==='1';
const lang=()=>document.documentElement.lang||'en';
const t=key=>tournamentText(key,lang());
const labelDate=value=>formatScheduledDate(value,lang(),'GMT');
const eventTitle=item=>['three-day','two-day','saturday','sunday','monthly'].includes(item.program_key)?t(item.title):item.title;
const newEventButton=$('newEvent'),threeDayButton=$('threeDay');
installAdminBack(adminBackLabel());localizeTournamentAdmin();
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
 if(staging){note(t('Preview changes cannot be saved to the live schedule.'));return;}
 if(button)button.disabled=true;
 try{await run();await load();note(t('Saved.'));}
 catch(error){note(t('The operation could not be completed.'));}
 finally{if(button)button.disabled=false;}
}
function fillTemplate(){
 const item=(access?.templates||[]).find(t=>t.key===fields('templateForm').series.value);
 if(!item){$('recurringDays').textContent='';$('nextTournament').textContent='';templateId='';note(t('No recurring schedules found.'));return;}
 templateId=item.key;
 const form=fields('templateForm');
 form.start.value=item.start_time.slice(0,5);form.end.value=item.end_time.slice(0,5);
 form.start.readOnly=form.end.readOnly=item.key==='monthly';
 form.enabled.checked=item.enabled;
 $('recurringDays').textContent=recurringDays(item,lang())??t('First day of each month to first day of next month');
 const next=nextScheduledTournament(events,item.key);
 $('nextTournament').textContent=next?[formatScheduledDate(next.starts_at,lang()),formatScheduledDate(next.ends_at,lang())].join(' → '):t('No future tournament scheduled.');
}
async function fillEvent(){
 eventId=$('event').value;
 const item=events.find(t=>t.id===eventId);
 $('eventForm').hidden=!item&&!creating;
 const f=fields('eventForm');
 f.title.value=item?.title||'';
 newEventButton.hidden=!access.schedule;
 threeDayButton.hidden=Boolean(item)||!access.schedule;
 for(const name of ['title','rules','start','end','opens','closes','format','target'])f[name].disabled=!access.schedule;
 f.rules.value=item?.rules_note||'';
 for(const [name,column] of Object.entries({start:'starts_at',end:'ends_at',opens:'registration_opens_at',closes:'registration_closes_at'})){
  f[name].value=inputDate(item?.[column]);
  f[name].readOnly=Boolean(item?.drawn_at&&name!=='end');
 }
 f.format.value=item?.format_override||'';
 f.target.value=item?.target_override||'';
 f.format.disabled=f.target.disabled=!access.schedule||Boolean(item?.drawn_at);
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
  button.textContent=t('Adjudicate · ')+byId.get(match.entry_a)+' / '+byId.get(match.entry_b);
  button.onclick=()=>{
   const a=prompt(t('Score for ')+byId.get(match.entry_a));if(a===null||a.trim()==='')return;
   const b=prompt(t('Score for ')+byId.get(match.entry_b));if(b===null||b.trim()==='')return;
   const why=prompt(t('Reason for the result decision'));if(!why)return;
   void action(()=>rpc('resolve',{p_match:match.id,p_score_a:Number(a),p_score_b:Number(b),p_reason:why}),button);
  };
  button.disabled=staging;$('results').append(button);
 }
}
async function load(){
 access=await rpc('admin_state');
 if(!access||(delegateMode&&access.owner)){for(const id of ['schedulePanel','eventsPanel'])$(id).hidden=true;note(t('This account has no tournament administration access.'));return;}
 $('schedulePanel').hidden=!access.schedule;
 $('eventsPanel').hidden=false;
 events=await data(db.from('nardino_tournaments').select('*').not('program_key','is',null).order('starts_at'))||[];
 renderEventChoices();
 await fillEvent();
 if(access.schedule){
  choices(fields('templateForm').series,(access.templates||[]).map(item=>[item.key,t(item.title)]),null,templateId);
  fillTemplate();
 }

}
function renderEventChoices(){
 choices($('event'),events.map(e=>[e.id,labelDate(e.starts_at)+' → '+labelDate(e.ends_at)+' GMT · '+eventTitle(e)+(e.archived_at?t(' · removed'):'')]),t('Select tournament'),eventId);
 $('event').options[0].disabled=true;
}
newEventButton.onclick=()=>{if(!access?.schedule)return;creating=true;$('event').value='';void fillEvent().then(()=>fields('eventForm').title.focus()).catch(()=>note(t('The operation could not be completed.')));};
threeDayButton.onclick=()=>{if(!access?.schedule||eventId)return;const f=fields('eventForm');const value=endOnThirdDay(f.start.value,f.end.value);if(!value){note(t('Choose a start date and time first.'));return;}f.end.value=value;};
fields('templateForm').series.onchange=fillTemplate;
$('event').onchange=()=>{creating=false;void fillEvent().catch(()=>note(t('The operation could not be completed.')));};
tasks($('templateForm'),()=>{
 const f=fields('templateForm');
 return rpc('save_template',{p_key:f.series.value,p_start:f.start.value,p_end:f.end.value,p_enabled:f.enabled.checked});
});
function eventArgs(archive){
 const f=fields('eventForm');
 return {p_id:eventId||null,p_title:f.title.value,p_start:iso(f.start.value),p_end:iso(f.end.value),p_open:iso(f.opens.value),
  p_close:iso(f.closes.value),p_format:f.format.value||null,p_target:+f.target.value||null,p_rules:f.rules.value,p_archive:archive};
}
$('eventForm').addEventListener('submit',event=>{event.preventDefault();if(!access?.schedule)return;const f=fields('eventForm');if(!validEventDates(Object.fromEntries(['start','end','opens','closes'].map(n=>[n,f[n].value])))){note(t('Dates must follow: registration opens, registration closes, tournament starts, tournament ends.'));return;}if(!eventId&&Date.parse(f.start.value+'Z')<=Date.now()){note(t('Tournament must start in the future.'));return;}void action(async()=>{eventId=await rpc('save_event',eventArgs(false));creating=false;},event.submitter);});
$('archiveEvent').onclick=()=>{
 if(confirm(t('Remove this tournament from the published schedule?'))){
  void action(()=>rpc('save_event',eventArgs(true)),$('archiveEvent'));
 }
};
function lockPreview(){
 if(!staging)return;
 $('previewNote').hidden=false;$('previewNote').textContent=t('Preview only on the test site. Saving and adjudicating currently affect the shared schedule, so changes are disabled here.');
 for(const id of ['templateForm','eventForm'])for(const b of $(id).querySelectorAll('button'))if(b!==threeDayButton)b.disabled=true;
 for(const b of $('results').querySelectorAll('button'))b.disabled=true;
}
$('refresh').onclick=async()=>{try{note(t('Loading tournament administration…'));await load();lockPreview();if(access&&!(delegateMode&&access.owner))note('');}catch{note(t('Could not load tournament administration. Refresh or sign in again.'));}};
document.addEventListener('backgammonlanguage',()=>{localizeTournamentAdmin();installAdminBack(adminBackLabel());if(access){renderEventChoices();const f=fields('templateForm');choices(f.series,(access.templates||[]).map(item=>[item.key,t(item.title)]),null,templateId);const item=(access.templates||[]).find(item=>item.key===templateId);if(item){$('recurringDays').textContent=recurringDays(item,lang())??t('First day of each month to first day of next month');const next=nextScheduledTournament(events,item.key);$('nextTournament').textContent=next?[formatScheduledDate(next.starts_at,lang()),formatScheduledDate(next.ends_at,lang())].join(' → '):t('No future tournament scheduled.');}}lockPreview();});
try{
 note(t('Checking tournament administration…'));
 // Ordinary sessions are accepted only in explicit delegate mode; owner uses isolated admin.
 const session=delegateMode?await verifiedSession():await verifiedAdminSession();
 if(session){
  db=window.supabase.createClient(origin,key,{accessToken:async()=>session.token});
  $('refresh').hidden=false;await load();lockPreview();if(access&&!(delegateMode&&access.owner))note('');
 }else{
  const target=new URL(accountURL(location.pathname+location.search),location.href);if(!delegateMode)target.searchParams.set('admin','1');$('login').href=target.href;note(t('Admin login required.'));
  $('login').hidden=false;
 }
}catch(error){note(t('Could not load tournament administration. Refresh or sign in again.'));$('refresh').hidden=!db;}
