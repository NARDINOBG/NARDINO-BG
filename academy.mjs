import {l,element,action,row} from './practice-ui.mjs';
import {languages,labels,academyUI} from './academy-locales.mjs';
import {uiText,localizeAdminChrome} from './admin-ui-locale.mjs?v=1';
import {adminBackURL,installAdminBack} from './admin-back.mjs?v=2';
import {origin,key} from './nardino-auth-config.mjs';
import {fetchVisualPublication,renderVisualArticles,mountVisualArticles} from './academy-visual-articles.mjs?v=library-scroll-1';

const root=document.querySelector('#portalPage'),params=new URLSearchParams(location.search);
const locale=Object.hasOwn(languages,params.get('lang'))?params.get('lang'):document.documentElement.lang;
const lang=locale==='fa'?'fa':'en';
const chrome=academyUI[locale]??academyUI.en;
document.documentElement.lang=locale;
document.documentElement.dir=['fa','ar'].includes(locale)?'rtl':'ltr';
document.title='NARDINO · '+chrome[0];
if(params.get('admin')==='1'){localizeAdminChrome('Library','کتابخانه',locale);installAdminBack(uiText('Back','بازگشت',locale));}
const libraryTitle=document.getElementById('library-title');libraryTitle.textContent=chrome[0];if(params.get('admin')==='1')libraryTitle.removeAttribute('data-fa');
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
const tt=(en,fa)=>uiText(en,fa,locale);
const names={backgammon:ui[2]};
const legacy=['training','rules'].includes(params.get('section'));
const section=legacy?'learning':params.get('section');
const group='backgammon',game=group;
const view=section==='articles'?0:1;
const formats={international:chrome[2],traditional:chrome[3]};
const requestedFormat=params.get('format')??({'#modern':'international','#traditional':'traditional'})[location.hash];
const format=Object.hasOwn(formats,requestedFormat)?requestedFormat:null;
const imageFiles={backgammon:'backgammon-play/academy-board.webp'};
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
 if(params.get('admin')==='1')query.set('admin','1');
 return '?'+query;
}
function figure([name,en,fa]){
 const item=element('figure','','backgammon-rule-figure');
 const image=element('img');
 image.src='./backgammon-play/rules/'+name+(name.endsWith('.svg')?'':'.webp');
 image.alt=tt(en,fa);
 image.loading='lazy';
 image.width=840;
 image.height=name==='iran-six-five-steps.svg'?1070:450;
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
  wrap.append(choices,picture('backgammon'));
  return;
 }
 const response=await fetch('./backgammon-learning.json?v=693');
 if(!response.ok)throw new Error('Could not load the rules');
 const data=await response.json();
 const chapters=[data.common[0],data[format][0],...data.common.slice(1),...data[format].slice(1)];
 wrap.append(heading(formats[format]),options([
  [chrome[4],learningURL()],
  [formats[format==='international'?'traditional':'international'],
   learningURL(format==='international'?'traditional':'international')]
  ]),body(tt(
  'The starting diagram shows all the checkers. The other diagrams show the checkers that matter to each example.',
  'تصویر چیدمان اولیه همهٔ مهره‌ها را نشان می‌دهد. در تصویرهای دیگر فقط مهره‌های لازم برای فهم همان مثال آمده‌اند.'
 )));
 const baseline={learning:true,learningIds:[...chapters.map(c=>c.id),'sources'],chapters,sources:data.sources[format]};
 const referenceRenderer=(id)=>{
  const chapter=chapters.find(c=>c.id===id);if(!chapter||(!chapter.figures?.length&&!chapter.table))return null;
  const refs=element('div','','academy-rule-references');refs.lang=lang;refs.dir=lang==='fa'?'rtl':'ltr';
  if(locale!==lang)refs.append(element('small',tt('Reference diagrams/table in original English','نمودارها و جدول مرجع به زبان اصلی')));
  if(chapter.figures?.length)refs.append(row('backgammon-rule-figures',...chapter.figures.map(figure)));
  if(chapter.table)refs.append(studyTable(chapter.table));
  return refs;
 };
 if(params.get('admin')==='1'){
  await mountVisualArticles(wrap,baseline,locale,tt,{format,referenceRenderer});return;
 }
 try{const publication=await fetchVisualPublication('learning-'+format);if(publication){renderVisualArticles(wrap,publication.manifest,baseline,locale,{referenceRenderer});if(location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView();return;}}catch{}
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
 try{const publication=await fetchVisualPublication();if(publication){renderVisualArticles(root,publication.manifest,content,locale);return;}}catch{}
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
const drill={cards:[],prompt:['You have one checker on the bar. What must you try first?','یک مهره روی بار داری. اول چه کاری باید انجام دهی؟'],options:[['Re-enter from the bar','ورود مهره از بار'],['Bear off','خارج کردن مهره']],explain:['A checker on the bar has priority. If neither entry point is open, your turn ends.','مهرهٔ روی بار اولویت دارد. اگر هیچ خانهٔ ورود باز نباشد، نوبت تمام است.']};
function practice(game){
 const output=body('');output.setAttribute('role','status');
 const buttons=row('portal-actions',...drill.options.map(([en,fa],i)=>action(tt(en,fa),()=>{
  output.textContent=(i===0?tt('Correct. ','درست است. '):tt('Try again. ','دوباره امتحان کن. '))+tt(...drill.explain);
 })));
 return article(ui[5],[picture(game),body(tt(...drill.prompt)),buttons,output]);
}
async function note(){
 try{
  const response=await fetch(origin+'/rest/v1/nardino_academy_notes?select=title,note&page=eq.'+[view?'learning':'articles',game,locale].join(':'),{headers:{apikey:key}});
  if(!response.ok)return;
  const rows=await response.json();
  if(rows[0]?.note){
   const note=element('section','','guide academy-prose academy-published-note'),text=element('p',rows[0].note,'academy-note');
   note.lang=locale;note.dir=['fa','ar'].includes(locale)?'rtl':'ltr';text.style.whiteSpace='pre-wrap';
   const title=heading(rows[0].title||tt('NARDINO notes','یادداشت ناردینو'));note.append(title,text);root.append(note);
  }
 }catch{}
}
async function render(){
 root.replaceChildren();
 if(root.dataset.page!=='library')root.append(row('portal-actions',link(chrome[0],url())));
 if(!['articles','learning'].includes(section)){
  root.append(options([[ui[0],url('articles',group)],[ui[1],url('learning',group)]]));return;
 }
 root.append(heading(names[game]));
 if(section==='articles'&&params.get('admin')==='1'){
  const content=await fetch('./backgammon-academy.json').then(res=>res.json());await mountVisualArticles(root,content,locale,tt);return;
 }
 if(section==='learning'&&params.get('admin')==='1'){await backgammonLearning();return;}
 if(locale!=='en'&&locale!=='fa'){
  const fallback=body(tt('Full lessons are currently available in English and Persian.','درس‌های کامل در حال حاضر به انگلیسی و فارسی در دسترس‌اند.'));
  root.append(fallback);
  if('Translator' in window){
   const translate=action(tt('Translate this page','ترجمه این صفحه')+' · '+languages[locale],async()=>{
    try{
     const translator=await Translator.create({sourceLanguage:lang,targetLanguage:locale});
     for(const node of root.querySelectorAll('.academy-prose:not(.academy-published-note) :is(h2,h3,p,small,button,a,figcaption,th,td), .backgammon-learning > :is(p,nav a), .backgammon-rule-choices a, .backgammon-rule-choices small')){
      const directText=[...node.childNodes].filter(child=>child.nodeType===Node.TEXT_NODE&&child.textContent.trim());
      for(const child of directText)child.textContent=await translator.translate(child.textContent);
     }
     for(const image of root.querySelectorAll('.academy-prose:not(.academy-published-note) img[alt]')){
      if(image.alt)image.alt=await translator.translate(image.alt);
     }
     for(const node of root.querySelectorAll('.academy-prose:not(.academy-published-note),.backgammon-learning')){
      node.lang=locale;node.dir=locale==='ar'?'rtl':'ltr';
     }
     fallback.textContent=tt('Automatic translation','ترجمه خودکار')+' · '+languages[locale];translate.remove();
    }catch{fallback.textContent=tt('Automatic translation is unavailable on this device.','ترجمهٔ خودکار در این دستگاه در دسترس نیست.');}
   });
   root.append(translate);
  }
 }
 await backgammon();
 if(view&&format)root.append(practice(game));
 void note();
}
try{await render();}catch{root.append(body(tt('The lesson could not load. Reload to try again.','درس بارگذاری نشد. صفحه را دوباره باز کن.')));}
