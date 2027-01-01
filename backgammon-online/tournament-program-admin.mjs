import '../backgammon-shell.mjs?v=support-categories-2';
import {origin,key} from '../nardino-auth-config.mjs';
import {accountURL,verifiedAdminSession} from '../portal-session.mjs?v=admin-identity-790';
import {installAdminBack,adminBackLabel} from '../admin-back.mjs?v=2';
import {tournamentText,localizeTournamentAdmin} from './tournament-admin-locales.mjs?v=4';
import {presets,isTournamentTestSite,toDateInput,previewPayload,nearestPresetOccurrence} from './tournament-preview-model.mjs?v=1';
const $=id=>document.getElementById(id);
const t=key=>tournamentText(key,document.documentElement.lang||'en');
const staging=isTournamentTestSite(location);
let db,available=false,sourceEvents=[],drafts=[];
const E=(tag,value)=>Object.assign(document.createElement(tag),value==null?{}:{textContent:value});
const note=s=>{$('notice').textContent=t(s);};
const lang=()=>document.documentElement.lang||'en';
const formRoot=$('tournamentForms');
installAdminBack(adminBackLabel());localizeTournamentAdmin();
async function result(request){const {data,error}=await request;if(error)throw error;return data;}
async function endpoint(name,args={}){
 // Strict allowlist; this admin never invokes real schedule/registration/generator functions.
 if(!staging||!['nardino_tournament_preview_access','nardino_tournament_preview_list','nardino_tournament_preview_publish'].includes(name))throw Error('Unavailable');
 return result(db.rpc(name,args));
}
function blank(){return {id:null,revision:null,preset:'',title:'',start:'',end:'',dirty:false};}
function fromRow(row){return {id:row.id,revision:row.revision,preset:row.preset,title:row.title,start:toDateInput(row.starts_at),end:toDateInput(row.ends_at),dirty:false};}
function input(type,value){const x=E('input');x.type=type;x.required=true;x.value=value;return x;}
function field(label,control){const x=E('label');x.append(E('span',t(label)),control);return x;}
function render(){
 formRoot.replaceChildren();
 for(const draft of drafts){
  const form=E('form');form.className='preview-form';
  const fields=E('div');fields.className='admin-fields';
  const preset=E('select');preset.required=true;preset.append(new Option(t('Choose preset'),''));
  for(const p of presets)preset.append(new Option(t(p.title),p.key));
  preset.value=draft.preset;
  const title=input('text',draft.title);title.minLength=3;title.maxLength=100;
  const start=input('datetime-local',draft.start),end=input('datetime-local',draft.end);
  for(const input of [preset,title,start,end])input.disabled=Boolean(draft.saving);
  const status=E('p');status.setAttribute('role','status');
  const button=E('button',t('Save & Publish'));button.className='bg-button';button.type='submit';button.disabled=!available||Boolean(draft.saving);
  const collect=()=>Object.assign(draft,{preset:preset.value,title:title.value,start:start.value,end:end.value,dirty:true});
  for(const field of [title,start,end])field.addEventListener('input',collect);
  preset.onchange=()=>{
   const p=presets.find(x=>x.key===preset.value);
   if(!p){collect();return;}
   // On a new card, presets suggest the next existing occurrence; after selection the values remain fully editable.
   if(!draft.id){title.value=p.title;const next=nearestPresetOccurrence(sourceEvents,p.key);
    if(next){start.value=toDateInput(next.starts_at);end.value=toDateInput(next.ends_at);}}
   collect();
  };
  form.append(E('h3',draft.id?t('Published test tournament'):t('Tournament')),fields,button,status);
  fields.append(field('Tournament preset',preset),field('Name',title),field('Start date and time (GMT)',start),field('End date and time (GMT)',end));
  form.onsubmit=async event=>{
   event.preventDefault();if(!available||!staging||button.disabled||draft.saving)return;
   collect();const payload=previewPayload(draft);
   if(!payload){status.textContent=t('Enter a name and valid future start and end dates.');return;}
   button.disabled=true;draft.saving=true;
   for(const input of [preset,title,start,end])input.disabled=true;
   try{
    const savedId=await endpoint('nardino_tournament_preview_publish',payload);
    draft.id=savedId;draft.revision=(payload.p_revision||0)+1;draft.dirty=false;
    // Reload only this saved record, never overwrite other unsaved cards.
    const rows=await endpoint('nardino_tournament_preview_list');
    const saved=rows.find(row=>row.id===savedId);
    if(!saved)throw Error('Preview not found');
    Object.assign(draft,fromRow(saved),{saving:false});noticePublished();
    render();
   }catch{draft.saving=false;status.textContent=t('The operation could not be completed.');for(const input of [preset,title,start,end])input.disabled=false;button.disabled=!available;}
  };
  formRoot.append(form);
 }
 $('addTournament').disabled=!available;
}
function noticePublished(){note('Published to the test site.');}
$('addTournament').onclick=()=>{drafts.push(blank());render();formRoot.lastElementChild?.scrollIntoView({block:'nearest'});};
window.addEventListener('beforeunload',event=>{if(drafts.some(d=>d.dirty)){event.preventDefault();event.returnValue='';}});
document.addEventListener('backgammonlanguage',()=>{localizeTournamentAdmin();installAdminBack(adminBackLabel());render();});
async function load(){
 note('Loading tournament administration…');
 const access=await endpoint('nardino_tournament_preview_access');
 if(access!==true){note('This account has no tournament administration access.');return;}
 $('eventsPanel').hidden=false;
 // Existing live rows are read-only reference dates. No live row or real identifier is passed to publish.
 sourceEvents=await result(db.from('nardino_tournaments').select('program_key,starts_at,ends_at,archived_at').not('program_key','is',null).order('starts_at'))||[];
 try{
  const rows=await endpoint('nardino_tournament_preview_list');
  if(!Array.isArray(rows))throw Error('Unavailable');
  drafts=rows.map(fromRow);if(!drafts.length)drafts.push(blank());available=true;note('');
 }catch{available=false;drafts=[blank()];note('Test publication is not connected yet.');}
 render();
}
$('refresh').onclick=()=>{if(drafts.some(d=>d.dirty||d.saving))return;void load().catch(()=>note('Could not load tournament administration. Refresh or sign in again.'));};
try{
 if(!staging){note('Test publication is available only on the test site.');}
 else{
  const session=await verifiedAdminSession();
  if(session){
   db=window.supabase.createClient(origin,key,{accessToken:async()=>session.token});
   $('refresh').hidden=false;await load();
  }else{
   const target=new URL(accountURL(location.pathname+location.search),location.href);target.searchParams.set('admin','1');$('login').href=target.href;$('login').hidden=false;note('Admin login required.');
  }
 }
}catch{note('Could not load tournament administration. Refresh or sign in again.');}