// Read-only presentation helpers for the existing program schedule.
export const ADMIN_SCHEDULE_ZONE='Australia/Melbourne';
export function formatScheduledDate(value,lang='en',zone=ADMIN_SCHEDULE_ZONE){
 const date=new Date(value);
 return Number.isFinite(date.getTime())?new Intl.DateTimeFormat(lang,{calendar:'gregory',timeZone:zone,weekday:'short',year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(date):'';
}
export function recurringDays(item,lang='en'){
 if(!item||item.weekday==null)return null;
 const day=Number(item.weekday),days=Number(item.days);
 if(!Number.isInteger(day)||day<1||day>7||!Number.isInteger(days)||days<1)return '';
 const fmt=new Intl.DateTimeFormat(lang,{weekday:'long',timeZone:'UTC'});
 const name=n=>fmt.format(new Date(Date.UTC(2024,0,1+n-1)));
 return name(day)+(days>1?' → '+name(day+days-1):'');
}
export function nextScheduledTournament(events,key,now=Date.now()){
 return events.filter(e=>e.program_key===key&&!e.archived_at&&Date.parse(e.starts_at)>now).sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at))[0]||null;
}
export function endOnThirdDay(start,currentEnd=''){
 if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(start))return '';
 const d=new Date(start+'Z');if(!Number.isFinite(d.getTime()))return '';
 d.setUTCDate(d.getUTCDate()+2);
 const endTime=/^\d{4}-\d\d-\d\dT(\d\d:\d\d)$/.exec(currentEnd)?.[1]||'22:00';
 return d.toISOString().slice(0,10)+'T'+endTime;
}
export function validEventDates({start,end,opens,closes}){
 const [s,e,o,c]=[start,end,opens,closes].map(d=>Date.parse(d+'Z'));
 return [s,e,o,c].every(Number.isFinite)&&o<c&&c<=s&&s<e;
}
