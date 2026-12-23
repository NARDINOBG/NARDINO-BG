import {l,element,action,row} from './practice-ui.mjs';
import {face} from './card-face.mjs';
import {cardAcademy} from './card-academy.mjs';
import {languages,labels,academyUI} from './academy-locales.mjs';
import {origin,key} from './nardino-auth-config.mjs';

const root=document.querySelector('#portalPage'),params=new URLSearchParams(location.search);
const locale=Object.hasOwn(languages,params.get('lang'))?params.get('lang'):document.documentElement.lang;
const lang=locale==='fa'?'fa':'en';
const chrome=academyUI[locale]??academyUI.en;
document.documentElement.lang=locale;
document.documentElement.dir=['fa','ar'].includes(locale)?'rtl':'ltr';
document.title='NARDINO · '+chrome[0];
document.querySelector('main>h1').textContent=chrome[0];
const languageSelector=document.querySelector('select.language');
languageSelector.value=locale;
languageSelector.setAttribute('aria-label',chrome[1]);
document.querySelector('.language-label>span').textContent=chrome[1];
document.addEventListener('languagechange',()=>{
 const href=new URL(location.href);
 href.searchParams.set('lang',languageSelector.value);
 if(languageSelector.value!==locale)location.replace(href.href);
});
const ui=labels[locale]??labels.en;
const tt=(en,fa)=>lang==='fa'?fa:en;
const names={backgammon:ui[2],hokm:tt('Hokm','حکم'),shelem:tt('Shelem','شلم'),blackjack:tt('Blackjack','بلک‌جک'),poker:tt('Poker','پوکر')};
const legacy=['training','rules'].includes(params.get('section'));
const section=legacy?'learning':params.get('section');
const group=params.get('group'),game=group==='backgammon'?'backgammon':group==='cards'?params.get('game'):null;
const view=section==='articles'?0:1;
const formats={international:chrome[2],traditional:chrome[3]};
const requestedFormat=params.get('format')??({'#modern':'international','#traditional':'traditional'})[location.hash];
const format=Object.hasOwn(formats,requestedFormat)?requestedFormat:null;
const imageFiles={hokm:'hokm-emblem.webp',shelem:'shelem-emblem.webp',blackjack:'blackjack-emblem.webp',poker:'poker-nardino-true-dice.webp',backgammon:'backgammon-play/academy-board.webp'};
function url(section,group,game){
 const q=new URLSearchParams({lang:locale});
 if(section)q.set('section',section);
 if(group)q.set('group',group);
 if(game&&group==='cards')q.set('game',game);
 return '?'+q;
}
const link=(title,href)=>Object.assign(element('a',title,'portal-action'),{href});
function options(items){return row('portal-links',...items.map(args=>link(...args)));}
function heading(title){return element('h2',title);}
function body(value){return element('p',value);}
function picture(game){
 const img=element('img','','academy-image');
 img.src='./'+imageFiles[game];img.alt=names[game];img.loading='lazy';return img;
}
function article(title,contents){
 const node=element('section','','guide academy-prose');
 node.lang=lang;node.dir=lang==='fa'?'rtl':'ltr';node.append(heading(title),...contents);return node;
}
function sourceList(sources){return row('portal-links',...sources.map(([title,href])=>link(title,href)));}
const bilingualText=([en,fa])=>tt(en,fa);
function learningURL(ruleFormat){
 const query=new URLSearchParams(url('learning','backgammon').slice(1));
 if(ruleFormat)query.set('format',ruleFormat);
 return '?'+query;
}
function figure([name,en,fa]){
 const item=element('figure','','backgammon-rule-figure');
 const image=element('img');
 image.src='./backgammon-play/rules/'+name+'.webp';
 image.alt=tt(en,fa);
 image.loading='lazy';
 image.width=840;
 image.height=450;
 item.append(image,element('figcaption',tt(en,fa)));
 return item;
}
function studyTable(data){
 const table=element('table'),head=table.createTHead().insertRow(),rows=table.createTBody();
 for(const title of data.headers){
  const cell=element('th',bilingualText(title));cell.scope='col';head.append(cell);
 }
 for(const values of data.rows){
  const line=rows.insertRow();
  for(const value of values)line.insertCell().textContent=bilingualText(value);
 }
 const wrapper=element('div','','backgammon-rule-table');
 wrapper.append(table);return wrapper;
}
async function backgammonLearning(){
 const wrap=element('div','','backgammon-learning');
 wrap.lang=lang;wrap.dir=lang==='fa'?'rtl':'ltr';
 root.append(wrap);
 const online=element('p',tt(
  'One online match per account. This applies across backgammon, card games and tournaments, including on another device. Finish the current match before starting the next one.',
  'هر حساب در هر لحظه فقط یک مسابقهٔ آنلاین دارد. این قاعده در تخته‌نرد، بازی‌های ورق و تورنمنت‌ها، حتی روی دستگاه دیگر هم برقرار است. برای شروع مسابقهٔ بعدی، بازی فعلی را تمام کن.'
 ),'backgammon-online-rule');
 const lobby=element('p',tt(
  'Online lobby: a green Waiting light means a public room is open for join requests. Orange means a public match is in progress; its View button becomes available after the board opens. A private room stays red before and during the match. View opens a public match for watching when a spectator seat is available. Private Room replaces View when spectators cannot enter. In Play vs Friends, choose a friend and send the invitation to make the room private.',
  'لابی آنلاین: چراغ سبز «منتظر درخواست» یعنی اتاق عمومی آمادهٔ دریافت درخواست بازی است. نارنجی یعنی بازی عمومی در حال اجراست و دکمهٔ «تماشا» بعد از باز شدن تخته فعال می‌شود. چراغ اتاق خصوصی قبل و بعد از شروع بازی قرمز می‌مونه. «تماشا» بازی عمومی را در صورت وجود ظرفیت باز می‌کند. «اتاق خصوصی» به‌جای دکمهٔ تماشا می‌آید و قابل کلیک نیست. در «بازی با دوستان»، برای خصوصی شدن اتاق، دوستت را انتخاب کن و دعوت را بفرست.'
 ),'backgammon-online-rule');
 if(!format){
  const choices=row('backgammon-rule-choices',
   ...Object.entries(formats).map(([id,title])=>{
    const card=link(title,learningURL(id));
    const descriptions={
     international:['World Backgammon Federation · opening roll, doubling cube, Crawford and tournament play',
      'فدراسیون جهانی تخته‌نرد · تاس شروع، داو، کرافورد و مقررات مسابقات'],
     traditional:['Iranian traditional backgammon · fresh opening dice, rules for hitting at home, and scoring without a cube',
      'تخته‌نرد سنتی ایرانی · تاس تازهٔ آغاز، قانون زدن در خانه و امتیازدهی بدون داو']
    };
    card.append(element('small',bilingualText(descriptions[id])));return card;
   }));
  wrap.append(choices,online,lobby,picture('backgammon'));
  return;
 }
 const response=await fetch('./backgammon-learning.json');
 if(!response.ok)throw new Error('Could not load the rules');
 const data=await response.json();
 const chapters=[data.common[0],data[format][0],...data.common.slice(1),...data[format].slice(1)];
 wrap.append(heading(formats[format]),options([
  [chrome[4],learningURL()],
  [formats[format==='international'?'traditional':'international'],
   learningURL(format==='international'?'traditional':'international')]
 ]),online,lobby,body(tt(
  'The starting diagram shows all the checkers. The other diagrams show the checkers that matter to each example.',
  'تصویر چیدمان اولیه همهٔ مهره‌ها را نشان می‌دهد. در تصویرهای دیگر فقط مهره‌های لازم برای فهم همان مثال آمده‌اند.'
 )));
 const nav=element('nav','','portal-links backgammon-rule-contents');
 nav.setAttribute('aria-label',chrome[5]);
 for(const chapter of chapters)nav.append(link(bilingualText(chapter.title),'#'+chapter.id));
 wrap.append(nav);
 for(const chapter of chapters){
  const contents=chapter.paragraphs.map(item=>body(bilingualText(item)));
  if(chapter.figures?.length)contents.push(row('backgammon-rule-figures',...chapter.figures.map(figure)));
  if(chapter.table)contents.push(studyTable(chapter.table));
  const node=article(bilingualText(chapter.title),contents);node.id=chapter.id;
  wrap.append(node);
 }
 wrap.append(article(ui[4],[sourceList(data.sources[format].map(([en,fa,href])=>[tt(en,fa),href]))]));
 if(location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
async function backgammon(){
 if(view)return backgammonLearning();
 const content=await fetch('./backgammon-academy.json').then(res=>res.json());
 const nav=row('portal-actions');
 root.append(nav);
 for(const chapter of content[lang].articles){
  nav.append(link(chapter.title,'#'+chapter.id));
  const rendered=chapter.sections.map(item=>item.type==='link'?link(item.text,item.url):
   element(item.type==='heading'?'h3':item.type==='caption'?'small':'p',item.text,item.type==='caption'?'academy-caption':''));
  const node=article(chapter.title,rendered);node.id=chapter.id;
  root.append(node);
 }
 root.append(article(ui[4],[sourceList([
  ['WBGF — '+tt('event calendar','تقویم مسابقات'),'https://wbgf.info/calendar/'],
  ['WBGF — '+tt('player rankings','رتبه‌بندی بازیکنان'),'https://results.wbgf.info/'],
  ['WBGF — '+tt('national rankings','رتبه‌بندی کشورها'),'https://results.wbgf.info/ranknat'],
  [tt('Monte Carlo World Championship','قهرمانی جهان مونت‌کارلو'),'https://www.backgammonworldchampionship.com/'],
  ['WBGF — '+tt('official regulations','مقررات رسمی'),'https://wbgf.info/regulations/']
 ])]));
}
const drills={
 backgammon:{cards:[],prompt:['You have one checker on the bar. What must you try first?','یک مهره روی بار داری. اول چه کاری باید انجام دهی؟'],options:[['Re-enter from the bar','ورود مهره از بار'],['Bear off','خارج کردن مهره']],explain:['A checker on the bar has priority. If neither entry point is open, your turn ends.','مهرهٔ روی بار اولویت دارد. اگر هیچ خانهٔ ورود باز نباشد، نوبت تمام است.']},
 hokm:{cards:['K♥','7♥','A♠'],prompt:['The lead is K♥ and spades are trump. Which card from your hand is legal?','شروع با شاه دل است و پیک حکم است. کدام کارت دستت مجاز است؟'],options:[['7♥','۷ دل'],['A♠','آس پیک']],explain:['You hold a heart, so you must follow hearts. Trump is available only if you cannot follow suit.','چون دل داری باید دل بدهی. وقتی خال شروع را نداری می‌توانی حکم بازی کنی.']},
 shelem:{cards:['A♥','10♠','5♦','2♣'],prompt:['You captured this trick. How many points is it worth?','این دور را بردی. چند امتیاز دارد؟'],options:[['30 points','۳۰ امتیاز'],['25 points','۲۵ امتیاز']],explain:['Ace 10 + ten 10 + five 5 + trick 5 = 30.','آس ۱۰، ده ۱۰، پنج ۵ و خود دور ۵. مجموع ۳۰.']},
 blackjack:{cards:['10♣','6♠','6♥'],prompt:['You have 16, take a hit, and draw the last card shown. What happens?','۱۶ داری و با Hit کارت آخر را می‌گیری. چه می‌شود؟'],options:[['Bust at 22','سوخت با ۲۲'],['Stand on 22','ایستادن روی ۲۲']],explain:['16 + 6 is 22. That hand loses even if the dealer would also have busted.','۱۶ و ۶ می‌شود ۲۲. دست فوراً می‌سوزد، حتی اگر دیلر هم می‌توانست بسوزد.']},
 poker:{cards:['A♠','A♥','K♠','K♥','9♣'],prompt:['Read these five cards. What is the hand?','این پنج کارت را بخوان. ترکیب چیست؟'],options:[['Two pair','دو جفت'],['Full house','فول‌هاوس']],explain:['Two aces and two kings form two pair. The nine is the kicker.','دو آس و دو شاه، دو جفت‌اند. نُه کارت کمکی است.']}
};
function practice(game){
 const drill=drills[game];
 const cards=row('academy-cards',...drill.cards.map(id=>{
  const card=face({rank:id.slice(0,-1),suit:id.at(-1)});card.disabled=true;return card;
 }));
 const output=body('');output.setAttribute('role','status');
 const buttons=row('portal-actions',...drill.options.map(([en,fa],i)=>action(tt(en,fa),()=>{
  output.textContent=(i===0?tt('Correct. ','درست است. '):tt('Try again. ','دوباره امتحان کن. '))+tt(...drill.explain);
 })));
 return article(ui[5],[drill.cards.length?cards:picture(game),body(tt(...drill.prompt)),buttons,output]);
}
async function note(){
 try{
  const response=await fetch(origin+'/rest/v1/nardino_academy_notes?select=note&page=eq.'+[view?'learning':'articles',game,locale].join(':'),{headers:{apikey:key}});
  if(!response.ok)return;
  const rows=await response.json();
  if(rows[0]?.note)root.append(article(tt('NARDINO notes','یادداشت ناردینو'),[element('p',rows[0].note,'academy-note')]));
 }catch{}
}
async function render(){
 root.replaceChildren();
 root.append(row('portal-actions',link(chrome[0],url())));
 if(!['articles','learning'].includes(section)){
  root.append(options([[ui[0],url('articles')],[ui[1],url('learning')]]));return;
 }
 root.append(heading(ui[view]));
 if(!group){root.append(options([[ui[2],url(section,'backgammon')],[ui[3],url(section,'cards')]]));return;}
 if(!Object.hasOwn(names,game)){
  root.append(options(Object.entries(names).filter(([id])=>id!=='backgammon').map(([id,name])=>[name,url(section,'cards',id)])));return;
 }
 root.append(row('portal-actions',link(group==='cards'?ui[3]:ui[view],url(section,group==='cards'?'cards':undefined)),link(ui[1-view],url(view?'articles':'learning',group,game))));
 root.append(heading(names[game]));
 if(locale!=='en'&&locale!=='fa'){
  const fallback=body('Full lessons are currently available in English and فارسی.');
  root.append(fallback);
  if('Translator' in window){
   const translate=action('Translate this page · '+languages[locale],async()=>{
    try{
     const translator=await Translator.create({sourceLanguage:lang,targetLanguage:locale});
     for(const node of root.querySelectorAll('.academy-prose :is(h2,h3,p,small,button,a,figcaption,th,td), .backgammon-learning > :is(p,nav a), .backgammon-rule-choices a, .backgammon-rule-choices small')){
      const directText=[...node.childNodes].filter(child=>child.nodeType===Node.TEXT_NODE&&child.textContent.trim());
      for(const child of directText)child.textContent=await translator.translate(child.textContent);
     }
     for(const image of root.querySelectorAll('.academy-prose img[alt]')){
      if(image.alt)image.alt=await translator.translate(image.alt);
     }
     for(const node of root.querySelectorAll('.academy-prose,.backgammon-learning')){
      node.lang=locale;node.dir=locale==='ar'?'rtl':'ltr';
     }
     fallback.textContent='Automatic translation · '+languages[locale];translate.remove();
    }catch{fallback.textContent='Automatic translation is unavailable on this device.';}
   });
   root.append(translate);
  }
 }
 if(game==='backgammon')await backgammon();
 else{
  const data=cardAcademy[game];
  root.append(picture(game));
  for(const [en,fa,text,textFa] of view?data.lessons:data.article)root.append(article(tt(en,fa),[body(tt(text,textFa))]));
  root.append(article(ui[4],[sourceList(data.sources.map(([en,fa,url])=>[tt(en,fa),url]))]));
 }
 if(view&&(game!=='backgammon'||format))root.append(practice(game));
 note();
}
try{await render();}catch{root.append(body(tt('The lesson could not load. Reload to try again.','درس بارگذاری نشد. صفحه را دوباره باز کن.')));}
