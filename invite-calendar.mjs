const encode=new TextEncoder();
const escapeText=value=>String(value).replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/[;,]/g,'\\$&');
const compact=date=>date.toISOString().replace(/[:-]|\.\d{3}/g,'');
function fold(line){
 const parts=[];let current='',bytes=0;
 for(const ch of line){
  const size=encode.encode(ch).length;
  if(bytes+size>75){parts.push(current);current=' ';bytes=1;}
  current+=ch;bytes+=size;
 }
 return [...parts,current].join('\r\n');
}
export function calendarEvent({startsAt,game,role,lang='en',id,now=new Date()}){
 if(!startsAt||!['chess','backgammon'].includes(game)||!['opponent','spectator'].includes(role)||(role==='spectator'&&game!=='backgammon'))return null;
 const start=new Date(startsAt);if(!Number.isFinite(+start))return null;
 const fa=lang==='fa',spectator=role==='spectator',chess=game==='chess',startUtc=compact(start);
 const subject=fa?(spectator?'تماشای تخته‌نرد در ناردینو':chess?'بازی شطرنج در ناردینو':'بازی تخته‌نرد در ناردینو'):
  (spectator?'Watch backgammon on Nardino':chess?'Chess match on Nardino':'Backgammon match on Nardino');
 const key=/^[a-z0-9-]{1,80}$/i.test(id||'')?id:startUtc;
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Nardino//Match calendar//EN','CALSCALE:GREGORIAN','BEGIN:VEVENT',
  'UID:'+game+'-'+role+'-'+key+'@nardinobg.github.io','DTSTAMP:'+compact(now),'DTSTART:'+startUtc,
  'SUMMARY:'+escapeText(subject),'END:VEVENT','END:VCALENDAR',''].map(fold).join('\r\n');
}
export function makeCalendarButton(){
 const button=document.createElement('button');button.className='bg-button nardino-add-calendar';button.type='button';button.hidden=true;
 const icon=document.createElement('span'),label=document.createElement('span');
 icon.setAttribute('aria-hidden','true');icon.textContent='▦';button.append(icon,document.createTextNode(' '),label);
 let config=null;
 button.addEventListener('click',()=>{
  const data=config&&calendarEvent(config);if(!data)return;
  const url=URL.createObjectURL(new Blob([data],{type:'text/calendar;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='nardino-'+config.game+'.ics';a.hidden=true;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
 });
 return {button,set(next){
  config=next?.startsAt&&Number.isFinite(Date.parse(next.startsAt))?next:null;
  button.hidden=!config;label.textContent=config?.lang==='fa'?'افزودن به تقویم':'Add to calendar';
 }};
}
