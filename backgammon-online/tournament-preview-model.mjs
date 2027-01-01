export const presets=Object.freeze([
 {key:'two-day',title:'NARDINO Two-Day Open'},
 {key:'three-day',title:'NARDINO Three-Day Open'},
 {key:'saturday',title:'NARDINO Saturday Open'},
 {key:'sunday',title:'NARDINO Sunday Open'},
 {key:'monthly',title:'NARDINO Monthly Championship'}
]);
export const isTournamentTestSite=({hostname,pathname})=>hostname==='nardinobg.github.io'&&pathname.startsWith('/NARDINO-BG/');
export const toDateInput=value=>value?new Date(value).toISOString().slice(0,16):'';
export function previewPayload({id=null,revision=null,preset,title,start,end},now=Date.now()){
 const a=Date.parse(start+'Z'),b=Date.parse(end+'Z');
 if(!presets.some(p=>p.key===preset)||typeof title!=='string'||title.trim().length<3||title.trim().length>100||
 !Number.isFinite(a)||!Number.isFinite(b)||a<=now||b<=a||b-a>32*86400000)return null;
 return {p_id:id,p_revision:revision,p_preset:preset,p_title:title.trim(),p_start:new Date(a).toISOString(),p_end:new Date(b).toISOString()};
}
export function nearestPresetOccurrence(events,key,now=Date.now()){
 return events.filter(e=>e.program_key===key&&!e.archived_at&&Date.parse(e.starts_at)>now).sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at))[0]||null;
}
