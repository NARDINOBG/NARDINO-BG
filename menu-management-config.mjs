import {languages,menuText} from './menu-language-panel.mjs?v=764';
export const MENU_LOCALES=Object.freeze(Object.keys(languages));
const definitions=[["play-now","launcher","Play Now","همین حالا بازی کن","Play vs CPU","بازی با کامپیوتر",true],["play-online","launcher","Play Online","بازی آنلاین","Find Opponent","پیدا کردن حریف",true],["private-match","launcher","Private Match","بازی خصوصی","Invite Friend","دعوت دوست",true],["tournament","launcher","Tournament","تورنومنت","Coming Soon","به‌زودی",false],["shop-launcher","launcher","NARDINO Shop","فروشگاه ناردینو","Boards & Accessories","تخته‌ها و لوازم",false],["main-menu","tools","Main Menu","منوی اصلی",null,null,true],["account","tools","Account","حساب کاربری",null,null,true],["friends","tools","Friends","دوستان",null,null,false],["shop","tools","Shop","فروشگاه",null,null,false],["board","tools","Board","تخته",null,null,true],["dice","tools","Dice","تاس",null,null,true],["history","tools","Match History","سابقهٔ بازی‌ها",null,null,false],["learning","tools","Tutorials & Rules","آموزش‌ها و قوانین",null,null,false],["news","tools","News & Announcements","اخبار و اعلان‌ها",null,null,false],["feedback","tools","Feedback","بازخورد",null,null,false],["contact","tools","Contact Us","تماس با ما",null,null,true],["share","tools","Share","اشتراک‌گذاری",null,null,false],["legal","tools","Legal & Policies","قوانین و سیاست‌ها",null,null,true],["sounds","tools","Sounds","صداها",null,null,true],["language","tools","Language","زبان",null,null,true]];
export const MENU_DEFINITIONS=Object.freeze(definitions.map(([id,group,en,fa,subEn,subFa,protectedEntry])=>Object.freeze({id,group,en,fa,subEn,subFa,protected:protectedEntry})));
export const MENU_GROUPS=Object.freeze(['launcher','tools']);
const byId=Object.fromEntries(MENU_DEFINITIONS.map(d=>[d.id,d]));
export function defaultMenuConfig(){
 return Object.fromEntries(MENU_GROUPS.map(group=>[group,MENU_DEFINITIONS.filter(d=>d.group===group).map(d=>({id:d.id,hidden:false,
 titles:Object.fromEntries(MENU_LOCALES.map(code=>[code,menuText(code,d.en,d.fa)])),
 subtitles:d.subEn===null?null:Object.fromEntries(MENU_LOCALES.map(code=>[code,menuText(code,d.subEn,d.subFa)]))}))]));
}
const plain=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const exact=(object,keys)=>plain(object)&&Object.keys(object).length===keys.length&&keys.every(k=>Object.hasOwn(object,k));
const validText=(x,max)=>typeof x==='string'&&x.trim().length>0&&x.length<=max&&!/[\u0000-\u001f\u007f]/.test(x);
function validLocalized(x,max){return exact(x,MENU_LOCALES)&&MENU_LOCALES.every(code=>validText(x[code],max));}
export function validateMenuConfig(value){
 if(!exact(value,MENU_GROUPS))return false;
 for(const group of MENU_GROUPS){
  const list=value[group],expected=MENU_DEFINITIONS.filter(d=>d.group===group);
  if(!Array.isArray(list)||list.length!==expected.length)return false;
  const seen=new Set();
  for(const entry of list){
   if(!exact(entry,['id','hidden','titles','subtitles']))return false;
   const d=byId[entry.id];if(!d||d.group!==group||seen.has(entry.id)||typeof entry.hidden!=='boolean'||d.protected&&entry.hidden)return false;
   if(!validLocalized(entry.titles,80))return false;
   if(d.subEn===null?entry.subtitles!==null:!validLocalized(entry.subtitles,120))return false;
   seen.add(entry.id);
  }
 }
 return true;
}
export function moveMenuEntry(config,group,id,to){
 if(!validateMenuConfig(config)||!MENU_GROUPS.includes(group))throw Error('Invalid menu draft');
 const copy=structuredClone(config),list=copy[group],index=list.findIndex(x=>x.id===id);
 if(index<0||!Number.isInteger(to)||to<0||to>=list.length)return copy;
 const [entry]=list.splice(index,1);list.splice(to,0,entry);return copy;
}
export function setMenuHidden(config,id,hidden){
 if(!validateMenuConfig(config)||!byId[id]||typeof hidden!=='boolean'||byId[id].protected&&hidden)throw Error('Protected menu entry');
 const copy=structuredClone(config);copy[byId[id].group].find(e=>e.id===id).hidden=hidden;return copy;
}
export function setMenuText(config,id,locale,title,subtitle=null){
 if(!validateMenuConfig(config)||!byId[id]||!MENU_LOCALES.includes(locale)||!validText(title,80))throw Error('Invalid menu label');
 const copy=structuredClone(config),entry=copy[byId[id].group].find(e=>e.id===id);
 entry.titles[locale]=title.trim();
 if(entry.subtitles!==null){if(!validText(subtitle,120))throw Error('Invalid subtitle');entry.subtitles[locale]=subtitle.trim();}
 return copy;
}
export function isMenuTestSite(url){try{const u=new URL(url);return u.protocol==='https:'&&u.hostname==='nardinobg.github.io'&&u.pathname.startsWith('/NARDINO-BG/');}catch{return false;}}
// Public runtime reads only staging published data. Any malformed/missing/timeout config falls back to defaults.
export async function loadPublishedMenu({origin,key,request=fetch,timeout=750,url=globalThis.location?.href}){
 if(!isMenuTestSite(url))return defaultMenuConfig();
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
 try{
  const reply=await request(origin+'/rest/v1/rpc/nardino_menu_published',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:'{}',signal:controller.signal,cache:'no-store'});
  if(!reply.ok)return defaultMenuConfig();
  const result=await reply.json();return validateMenuConfig(result?.config)?result.config:defaultMenuConfig();
 }catch{return defaultMenuConfig();}finally{clearTimeout(timer);}
}
// Bindings only contain pre-existing controls; published JSON cannot supply routes/HTML/actions.
export function applyPublishedMenu(config,group,container,bindings,locale){
 if(!validateMenuConfig(config)||!MENU_GROUPS.includes(group))return;
 const language=MENU_LOCALES.includes(locale)?locale:'en';
 const managed=new Set(Object.values(bindings).map(x=>x.node));
 const boundary=[...container.children].find(node=>!managed.has(node))||null;
 for(const e of config[group]){
  const binding=bindings[e.id];if(!binding?.node)continue;
  binding.title(e.titles[language]);
  if(e.subtitles&&binding.subtitle)binding.subtitle(e.subtitles[language]);
  binding.node.toggleAttribute('data-menu-admin-hidden',e.hidden);
  binding.node.hidden=e.hidden;
  container.insertBefore(binding.node,boundary);
 }
}

// Finish only pending locale reviews, without mutating the caller's draft.
// Caller must save returned config with empty pending map before publication.
export async function completeMenuTranslations(config,pending,translate){
 if(!validateMenuConfig(config)||!plain(pending))throw Error('Invalid translation draft');
 let next=structuredClone(config);
 for(const [id,review] of Object.entries(pending)){
  const definition=byId[id];
  if(!definition||!MENU_LOCALES.includes(review?.source)||!Array.isArray(review.remaining)||!review.remaining.length||review.remaining.some(code=>!MENU_LOCALES.includes(code)||code===review.source))throw Error('Invalid translation review');
  const entry=next[definition.group].find(e=>e.id===id),result=await translate(entry,definition,review.source);
  for(const code of review.remaining)next=setMenuText(next,id,code,result?.titles?.[code],definition.subEn===null?null:result?.subtitles?.[code]);
 }
 return next;
}

export async function completeMenuTranslationBatch(config,pending,translateBatch){
 if(!validateMenuConfig(config)||!plain(pending))throw Error('Invalid translation draft');
 let next=structuredClone(config);const items=[];
 for(const [id,review] of Object.entries(pending).sort(([a],[b])=>a.localeCompare(b))){
  const d=byId[id];if(!d||!MENU_LOCALES.includes(review?.source)||!Array.isArray(review.remaining)||!review.remaining.length||review.remaining.some(code=>!MENU_LOCALES.includes(code)||code===review.source))throw Error('Invalid translation review');
  const entry=next[d.group].find(e=>e.id===id);items.push({id,source:review.source,title:entry.titles[review.source],subtitle:entry.subtitles?.[review.source]??null});
 }
 if(!items.length)return next;
 const result=await translateBatch(items);
 for(const item of items){const review=pending[item.id],translation=result?.[item.id];
  for(const code of review.remaining)next=setMenuText(next,item.id,code,translation?.titles?.[code],byId[item.id].subEn===null?null:translation?.subtitles?.[code]);
 }
 return next;
}
