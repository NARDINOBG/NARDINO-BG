import {tournamentText} from './backgammon-online/tournament-admin-locales.mjs?v=4';
import {presets,isTournamentTestSite,toDateInput,previewPayload,nearestPresetOccurrence} from './backgammon-online/tournament-preview-model.mjs?v=1';
// Same isolated v770 form model, mounted without a second logo/header or actual tournament writes.
export async function mountTournamentPreview(root,{api,token}){
 const t=key=>tournamentText(key,document.documentElement.lang||'en');
 const staging=isTournamentTestSite(location);
 let available=false,sourceEvents=[],drafts=[],disposed=false;
 const E=(tag,value)=>Object.assign(document.createElement(tag),value==null?{}:{textContent:value});
 const notice=E('p'),refresh=E('button',t('Refresh')),eventsPanel=E('section'),addTournament=E('button',t('Add Tournament')),formRoot=E('div');
 notice.setAttribute('role','status');refresh.type=addTournament.type='button';refresh.className=addTournament.className='portal-action';eventsPanel.hidden=true;
 eventsPanel.append(E('p',t('Test publication only. These tournaments appear on the test site; no real registrations or matches.')),formRoot,addTournament);root.append(E('h2',t('Tournament administration')),notice,refresh,eventsPanel);
 const nodes={notice,refresh,eventsPanel,addTournament,tournamentForms:formRoot};const $=id=>nodes[id];
 const note=s=>{if(!disposed)notice.textContent=t(s);};
 async function endpoint(name,args={}){
  if(disposed||!staging||!['nardino_tournament_preview_access','nardino_tournament_preview_list','nardino_tournament_preview_publish'].includes(name))throw Error('Unavailable');
  return api('rpc/'+name,token,args);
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

async function load(){
 note('Loading tournament administration…');
 const access=await endpoint('nardino_tournament_preview_access');
 if(access!==true){note('This account has no tournament administration access.');return;}
 $('eventsPanel').hidden=false;
 // Existing live rows are read-only reference dates. No live row or real identifier is passed to publish.
 sourceEvents=await api('nardino_tournaments?select=program_key,starts_at,ends_at,archived_at&program_key=not.is.null&order=starts_at',token)||[];
 try{
  const rows=await endpoint('nardino_tournament_preview_list');
  if(!Array.isArray(rows))throw Error('Unavailable');
  drafts=rows.map(fromRow);if(!drafts.length)drafts.push(blank());available=true;note('');
 }catch{available=false;drafts=[blank()];note('Test publication is not connected yet.');}
 render();
}

 addTournament.onclick=()=>{drafts.push(blank());render();formRoot.lastElementChild?.scrollIntoView({block:'nearest'});};
 refresh.onclick=()=>{if(drafts.some(d=>d.dirty||d.saving))return;void load().catch(()=>note('Could not load tournament administration. Refresh or sign in again.'));};
 const beforeUnload=event=>{if(drafts.some(d=>d.dirty||d.saving)){event.preventDefault();event.returnValue='';}};
 window.addEventListener('beforeunload',beforeUnload);
 try{if(!staging){refresh.hidden=true;note('Test publication is available only on the test site.');}else await load();}
 catch{note('Could not load tournament administration. Refresh or sign in again.');}
 return {dirty:()=>drafts.some(d=>d.dirty||d.saving),dispose:()=>{disposed=true;window.removeEventListener('beforeunload',beforeUnload);}};
}
