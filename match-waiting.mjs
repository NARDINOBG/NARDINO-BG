const styles=`
.nardino-match-waiting{margin:1rem 0;padding:clamp(.75rem,3vw,1.15rem);background:#111f34;border:1px solid #ac895d80;border-radius:14px;color:#ffe7b7;text-align:center}
.nardino-match-waiting[hidden],.match-time-left[hidden],.match-time-label[hidden]{display:none!important}
.match-participants{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:clamp(.35rem,2.5vw,1rem);align-items:center}
.match-person{min-width:0;display:grid;justify-items:center;gap:.25rem}
.match-person strong{max-width:100%;overflow-wrap:anywhere}.match-person small{color:#d7c8ae}
.match-portrait{width:clamp(42px,12vw,61px);aspect-ratio:1;display:grid;place-items:center;overflow:hidden;border-radius:50%;border:1px solid #d8b878;background:#243653;font-size:1.4rem}
.match-portrait img{width:100%;height:100%;object-fit:cover}.match-time-label{display:block;margin:.95rem 0 .3rem;color:#edcd91}
.match-time-left{display:block;margin:0;color:#ffdf93;font-weight:750;font-variant-numeric:tabular-nums}
`;
function element(tag,text='',cls=''){const el=document.createElement(tag);el.className=cls;el.textContent=text;return el;}
export function formatMatchCountdown(ms,lang='en'){
 const fa=lang.startsWith('fa'),num=new Intl.NumberFormat(lang,{useGrouping:false});
 let s=Math.max(0,Math.ceil(ms/1000));
 return [[86400,'d','روز'],[3600,'h','ساعت'],[60,'m','دقیقه'],[1,'s','ثانیه']].flatMap(([unit,en,per])=>{
  const n=Math.floor(s/unit);s%=unit;
  return n||unit===1?[num.format(n)+' '+(fa?per:en)]:[];
 }).join('  ·  ');
}
export function makeMatchWaiting(){
 if(!document.getElementById('nardino-match-waiting-style')){
  const style=element('style',styles);style.id='nardino-match-waiting-style';document.head.append(style);
 }
 const box=element('section','','nardino-match-waiting');box.hidden=true;
 const roster=element('div','','match-participants'),label=element('span','','match-time-label'),counter=element('output','','match-time-left');
 counter.setAttribute('role','timer');counter.setAttribute('aria-live','off');box.append(roster,label,counter);
 let data,previous='';
 function profile(person){
  const panel=element('div','','match-person'),name=person?.name||'—',portrait=element('span',[...name][0].toUpperCase(),'match-portrait');
  portrait.setAttribute('aria-hidden','true');
  if(person?.avatar)try{
   const url=new URL(person.avatar,location.href);
   if(url.protocol==='https:'){
    const img=element('img');img.alt='';img.referrerPolicy='no-referrer';img.src=url.href;
    img.addEventListener('error',()=>{portrait.textContent=[...name][0].toUpperCase();},{once:true});portrait.replaceChildren(img);
   }
  }catch{}
  panel.append(portrait,element('strong',name),element('small',person?.label));return panel;
 }
 function tick(){
  if(box.hidden)return;
  const when=Date.parse(data.startsAt||''),left=when-Date.now()-(data.offset||0),lang=data.lang||'en',fa=lang.startsWith('fa');
  label.hidden=counter.hidden=!Number.isFinite(when);
  const line=left>0?formatMatchCountdown(left,lang):(data.waiting||(fa?'منتظر شروع بازی…':'Waiting for the match…'));
  if(!counter.hidden&&counter.textContent!==line)counter.textContent=line;
 }
 function set(next){
  data=next;box.hidden=!data;
  if(!data)return;
  const rosterKey=JSON.stringify([data.host,data.guest]);
  if(previous!==rosterKey){previous=rosterKey;roster.replaceChildren(profile(data.host),element('span','·'),profile(data.guest));}
  const fa=(data.lang||'en').startsWith('fa');label.textContent=fa?'زمان تا شروع':'Starts in';box.setAttribute('aria-label',fa?'جزئیات مسابقه':'Match details');
  tick();
 }
 return {box,set,tick};
}
