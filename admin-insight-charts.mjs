
const atNoon=s=>new Date(s+'T12:00:00Z');
const iso=d=>d.toISOString().slice(0,10);
export function insightRange(period,anchor,today){
 const chosen=anchor&&anchor<=today?anchor:today,d=atNoon(chosen);
 if(!Number.isFinite(d.getTime())||iso(d)!==chosen)throw Error('Invalid date');
 const lo=new Date(d),hi=new Date(d);
 if(period==='week'){lo.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);hi.setTime(lo.getTime());hi.setUTCDate(lo.getUTCDate()+6);}
 else if(period==='month'){lo.setUTCDate(1);hi.setUTCMonth(d.getUTCMonth()+1,0);}
 else if(period==='year'){lo.setUTCMonth(0,1);hi.setUTCMonth(11,31);}
 else if(period!=='day')throw Error('Invalid period');
 return {p_from:iso(lo),p_to:iso(hi)>today?today:iso(hi)};
}
export function cappedAccountRange(range){
 const d=atNoon(range.p_to);d.setUTCDate(d.getUTCDate()-89);
 return {p_from:range.p_from>iso(d)?range.p_from:iso(d),p_to:range.p_to};
}
const labels={
 traditional:['Traditional','سنتی'],international:['International','بین‌المللی'],cpu:['CPU','کامپیوتر'],play_now:['Play Now','بازی با کامپیوتر'],play_online:['Play Online','بازی آنلاین'],private_match:['Private Match','بازی خصوصی'],tournament:['Tournament','تورنمنت'],main_menu:['Main Menu','منوی اصلی'],shop:['Shop','فروشگاه'],account:['Account','حساب'],friends:['Friends','دوستان'],library:['Library','کتابخانه'],articles:['Articles','مقالات'],learning:['Learning & Rules','آموزش و قوانین'],news:['News','اخبار'],legal:['Legal & Policies','قوانین و سیاست‌ها'],feedback:['Feedback','بازخورد'],contact:['Contact Support','تماس با پشتیبانی'],match_history:['Match History','سابقه بازی'],help:['Help','راهنما'],game_board:['Game board','صفحه بازی'],other:['Other','سایر'],unknown:['Not classified','نامشخص']
};
const label=(k,l)=>labels[k]?l(...labels[k]):k;
export function peakHour(hours=[],key='active_seconds'){
 const seen=hours.filter(x=>Number.isFinite(Number(x[key]))&&Number(x[key])>0);
 return seen.length?seen.reduce((a,b)=>Number(b[key])>Number(a[key])?b:a):null;
}
const leading=(rows=[])=>rows.find(r=>Number(r.value)>0&&r.label!=='unknown'&&r.country!=='ZZ')??null;
export function leaderCards(data={}, {l,fmt,min,countryName,hourLabel}){
 const style=leading(data.styles),mode=leading(data.game_types),country=leading(data.top_play_time),page=leading(data.pages),peak=peakHour(data.hours);
 const none=l('Not measured','اندازه‌گیری نشده');
 return [
 [l('Most-played style','محبوب‌ترین سبک بازی'),style?label(style.label,l):none,style?fmt(style.value)+' '+l('completed matches','مسابقه تکمیل‌شده'):l('Recorded results only','فقط نتیجه‌های ثبت‌شده')],
 [l('Most-played mode','محبوب‌ترین حالت بازی'),mode?label(mode.label,l):none,mode?fmt(mode.value)+' '+l('completed matches','مسابقه تکمیل‌شده'):l('Recorded results only','فقط نتیجه‌های ثبت‌شده')],
 [l('Most play time','بیشترین زمان بازی'),country?countryName(country.country):none,country?min(country.value):l('Measured by profile country','بر اساس کشور پروفایل')],
 [l('Most-visited section','پربازدیدترین بخش'),page?label(page.label,l):none,page?fmt(page.value)+' '+l('section visits','بازدید بخش'):l('From category tracking','از آغاز ثبت بخش‌ها')],
 [l('Peak active hour','ساعت اوج حضور'),peak?hourLabel(peak.hour):none,peak?min(peak.active_seconds):l('Melbourne local time','وقت ملبورن')]
 ];
}
const element=(tag,t='',cls='')=>Object.assign(document.createElement(tag),{textContent:t,className:cls});
export function renderInsights(host,data,{l,fmt,min,countryName,hourLabel,zoneLabel}){
 host.replaceChildren();
 const none=l('Not enough measured data yet.','هنوز دادهٔ ثبت‌شده کافی نیست.');
 function pane(title,target=host){const sec=element('section','','nd-insight-panel');sec.append(element('h3',title));target.append(sec);return sec;}
 function bars(title,rows,format,name,target=host){
  const sec=pane(title,target);const values=(rows||[]).filter(x=>Number(x.value)>0);if(!values.length){sec.append(element('p',none,'nd-stat-hint'));return;}
  const max=Math.max(...values.map(x=>Number(x.value)));
  for(const item of values){const row=element('div','','nd-insight-bar-row'),heading=element('div','','nd-insight-bar-label');heading.append(element('span',name(item)),element('strong',format(item.value)));const track=element('div','','nd-insight-bar-track'),bar=element('div','','nd-insight-bar-fill');bar.style.width=(Number(item.value)/max*100)+'%';track.append(bar);row.append(heading,track);sec.append(row);}
 }
 const summary=pane(l('Automatic insights','نتیجهٔ خودکار'));
 const rankedPlayers=(data.top_players??[]).filter(x=>Number(x.value)>=2);const player=leading(rankedPlayers),games=leading(data.top_matches),active=leading(data.top_active_time),peakActive=peakHour(data.hours),peakPlay=peakHour(data.hours,'playing_seconds');
 const statements=[];
 if(player)statements.push(l('Most distinct players: ','بیشترین بازیکن یکتا: ')+countryName(player.country)+' · '+fmt(player.value));
 if(games)statements.push(l('Most completed matches involving a country: ','بیشترین مسابقه با مشارکت کشور: ')+countryName(games.country)+' · '+fmt(games.value));
 if(active)statements.push(l('Most site activity: ','بیشترین زمان فعالیت: ')+countryName(active.country)+' · '+min(active.value));
 if(peakActive)statements.push(l('Busiest active hour: ','شلوغ‌ترین ساعت حضور: ')+hourLabel(peakActive.hour)+' · '+min(peakActive.active_seconds));
 if(peakPlay)statements.push(l('Busiest playing hour: ','شلوغ‌ترین ساعت بازی: ')+hourLabel(peakPlay.hour)+' · '+min(peakPlay.playing_seconds));
 const measured=(data.hours??[]).filter(h=>Number(h.active_seconds)>0);if(measured.length>1){const low=measured.reduce((a,b)=>Number(a.active_seconds)<Number(b.active_seconds)?a:b);statements.push(l('Quietest measured hour: ','کم‌فعال‌ترین ساعت ثبت‌شده: ')+hourLabel(low.hour)+' · '+min(low.active_seconds));}
 if(!statements.length)summary.append(element('p',none));else for(const text of statements)summary.append(element('p',text));

 function lineChart(title,rows,series,format){
  const sec=pane(title);if(!rows?.length||!rows.some(r=>series.some(s=>r[s.key]!=null))){sec.append(element('p',none));return;}
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 640 190');svg.setAttribute('role','img');svg.setAttribute('aria-label',title);svg.classList.add('nd-insight-line');
  const add=(tag,attrs,t)=>{const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(t!=null)e.textContent=t;svg.append(e);return e;};
  const max=Math.max(1,...rows.flatMap(r=>series.map(s=>Number(r[s.key])||0))),left=55,right=620,top=15,bottom=155;
  const x=i=>rows.length===1?(left+right)/2:left+(right-left)*i/(rows.length-1),y=v=>bottom-(bottom-top)*Number(v)/max;
  for(const frac of [0,.5,1]){const yy=y(max*frac);add('line',{x1:left,y1:yy,x2:right,y2:yy,stroke:'#907448','stroke-opacity':'.42'});add('text',{x:left-7,y:yy+4,'text-anchor':'end',fill:'#f4d9a4','font-size':11},format(max*frac));}
  for(const s of series){let path='',open=false,points=[];for(let i=0;i<rows.length;i++){const v=rows[i][s.key];if(v==null){open=false;continue;}path+=(open?' L ':' M ')+x(i)+' '+y(v);open=true;points.push({i,v});}
   if(path)add('path',{d:path,fill:'none',stroke:s.color,'stroke-width':2.7,'stroke-linejoin':'round','stroke-linecap':'round'});
   if(points.length){const sorted=[...points].sort((a,b)=>Number(a.v)-Number(b.v));for(const point of [sorted[0],sorted.at(-1)]){const c=add('circle',{cx:x(point.i),cy:y(point.v),r:3.8,fill:s.color,stroke:'#101c30','stroke-width':1});const t=document.createElementNS(ns,'title');t.textContent=rows[point.i].day+' · '+format(point.v);c.append(t);}}
  }
  const ticks=[...new Set([0,Math.floor((rows.length-1)/2),rows.length-1])];
  for(const i of ticks)add('text',{x:x(i),y:174,'text-anchor':i===0?'start':i===rows.length-1?'end':'middle',fill:'#f4d9a4','font-size':11},rows[i].day);
  sec.append(svg,element('p',series.map(s=>s.name).join(' · '),'nd-stat-hint'));
 }
 lineChart(l('Daily trend · site and play time','روند روزانه · زمان حضور و بازی'),data.trend,[{key:'active_seconds',color:'#e9c476',name:l('Gold: activity','طلایی: حضور')},{key:'playing_seconds',color:'#67bce1',name:l('Blue: play','آبی: بازی')}],n=>fmt(Math.round(Number(n)/60))+'m');
 lineChart(l('Daily trend · completed matches','روند روزانه · مسابقات تکمیل‌شده'),data.trend,[{key:'matches',color:'#e9c476',name:l('Recorded matches','نتیجه‌های ثبت‌شده')}],n=>fmt(Math.round(n)));
 if(data.trend?.some(x=>x.section_views!=null))lineChart(l('Daily trend · section visits','روند روزانه · بازدید بخش‌ها'),data.trend,[{key:'section_views',color:'#67bce1',name:l('Recorded visits','بازدید ثبت‌شده')}],n=>fmt(Math.round(n)));
 const groups=element('div','','nd-insight-panels');host.append(groups);
 function grouped(title,rows,format,name){bars(title,rows,format,name,groups);}
 grouped(l('Top 3 countries · actual players','سه کشور برتر · بازیکنان واقعی'),rankedPlayers,fmt,x=>countryName(x.country));
 grouped(l('Top 3 countries · completed matches','سه کشور برتر · مسابقه تکمیل‌شده'),data.top_matches,fmt,x=>countryName(x.country));
 grouped(l('Top 3 countries · active time','سه کشور برتر · زمان حضور'),data.top_active_time,min,x=>countryName(x.country));
 grouped(l('Top 3 countries · play time','سه کشور برتر · زمان بازی'),data.top_play_time,min,x=>countryName(x.country));

 function donut(title,rows){
  const sec=pane(title,groups),items=(rows??[]).filter(x=>Number(x.value)>0);const total=items.reduce((s,r)=>s+Number(r.value),0);
  if(total===0){sec.append(element('p',none));return;}
  const palette=['#e9c476','#67bce1','#c9685a','#72bda6','#9a83c2','#9396a0'];let from=0;const stops=[],legend=element('div','','nd-donut-legend'),ring=element('div','','nd-insight-donut');
  items.forEach((item,i)=>{const to=from+Number(item.value)/total*100,color=palette[i%palette.length];stops.push(color+' '+from+'% '+to+'%');from=to;const li=element('div','','nd-insight-bar-label'),key=element('span',label(item.label,l)),sw=element('i');sw.style.background=color;key.prepend(sw);li.append(key,element('strong',fmt(item.value)+' · '+fmt(100*Number(item.value)/total)+'%'));legend.append(li);});
  ring.style.background='conic-gradient('+stops.join(',')+')';ring.append(element('span',fmt(total)));sec.append(ring,legend);
 }
 donut(l('Ruleset popularity','محبوبیت سبک‌ها'),data.styles);
 donut(l('Game mode popularity','محبوبیت حالت‌های بازی'),data.game_types);
 const breakdowns=(title,list)=>{
  const sec=pane(title),types=[...new Set((list??[]).map(x=>x.label).filter(x=>x!=='unknown'))];
  if(!types.length){sec.append(element('p',none));return;}
  for(const type of types){const block=element('div','','nd-breakdown'),entries=list.filter(x=>x.label===type&&Number(x.value)>0);block.append(element('h4',label(type,l)));const max=Math.max(1,...entries.map(x=>Number(x.value)));for(const x of entries){const row=element('div','','nd-insight-bar-row'),line=element('div','','nd-insight-bar-label'),track=element('div','','nd-insight-bar-track'),fill=element('div','','nd-insight-bar-fill');line.append(element('span',countryName(x.country)),element('strong',fmt(x.value)));fill.style.width=(100*Number(x.value)/max)+'%';track.append(fill);row.append(line,track);block.append(row);}sec.append(block);}
 };
 breakdowns(l('Where each ruleset is most played','محبوبیت هر سبک به تفکیک کشور'),data.style_country);
 breakdowns(l('Where each game mode is most played','محبوبیت هر حالت به تفکیک کشور'),data.mode_country);

 grouped(l('Most-used site sections','پربازدیدترین بخش‌ها'),data.pages,fmt,x=>label(x.label,l));
 const hrs=pane(l('Activity and play time by hour','زمان حضور و بازی بر حسب ساعت'));
 hrs.append(element('p',zoneLabel,'nd-stat-hint'));
 if(!data.hours?.some(h=>Number(h.active_seconds)>0||Number(h.playing_seconds)>0))hrs.append(element('p',none));else{
  const byHour=new Map(data.hours.map(h=>[Number(h.hour),h]));const max=Math.max(1,...data.hours.map(h=>Number(h.active_seconds)||0));const graph=element('div','','nd-hour-graph');
  for(let h=0;h<24;h++){const row=byHour.get(h)||{},bar=element('div','','nd-hour-bin'),pair=element('div','','nd-hour-pair'),a=element('div','','nd-hour-active'),p=element('div','','nd-hour-play');a.style.height=(100*(Number(row.active_seconds)||0)/max)+'%';p.style.height=(100*(Number(row.playing_seconds)||0)/max)+'%';pair.append(a,p);bar.append(pair,element('small',h%3===0?String(h).padStart(2,'0'):''));
   bar.title=hourLabel(h)+' · '+l('Active','حضور')+': '+min(row.active_seconds??null)+' · '+l('Played','بازی')+': '+min(row.playing_seconds??null);graph.append(bar);}
  hrs.append(graph,element('p',l('Gold = activity · blue = play time','طلایی = حضور · آبی = زمان بازی'),'nd-stat-hint'));
 }
 if(data.heat?.length){
  const heatPane=pane(l('Busiest days and hours','روزها و ساعت‌های شلوغ'));
  const cells=new Map(data.heat.map(x=>[x.dow+':'+x.hour,x]));const high=Math.max(1,...data.heat.map(x=>Number(x.active_seconds)||0));
  const matrix=element('div','','nd-heatmap');matrix.append(element('span'));
  for(let h=0;h<24;h++)matrix.append(element('small',h%6===0?String(h).padStart(2,'0'):''));
  const names=[l('Mon','دوش'),l('Tue','سه'),l('Wed','چهار'),l('Thu','پنج'),l('Fri','جمعه'),l('Sat','شنبه'),l('Sun','یکش')];
  for(let d=1;d<=7;d++){matrix.append(element('small',names[d-1]));for(let h=0;h<24;h++){const item=cells.get(d+':'+h),cell=element('span','','nd-heat-cell');if(item&&Number(item.active_seconds)>0)cell.style.backgroundColor='rgba(233,196,118,'+(0.22+.78*Number(item.active_seconds)/high)+')';cell.title=names[d-1]+' '+hourLabel(h)+' · '+(item?min(item.active_seconds):l('No measurement','ثبت نشده'));matrix.append(cell);}}
  heatPane.append(matrix,element('p',l('Brighter = more recorded active minutes.','روشن‌تر یعنی دقایق حضور ثبت‌شده بیشتر.'),'nd-stat-hint'));
 }
 const note=element('p',l('Country = profile flag, not location. A match involving two countries can count for both; the style and game mode charts count distinct completed matches. Activity time is historical measured telemetry only; section counts contain no personal identifier.','کشور یعنی پرچم پروفایل، نه موقعیت مکانی. مسابقهٔ دو کشور ممکن است برای هر دو شمارش شود؛ نمودار سبک و حالت، مسابقهٔ یکتا و تکمیل‌شده را می‌شمارد. زمان فعالیت فقط دادهٔ اندازه‌گیری‌شدهٔ قبلی است؛ شمارش بخش‌ها بدون شناسهٔ شخصی است.'),'nd-stat-hint');host.append(note);
}
