const countries='AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ');
import {l,element,row} from './practice-ui.mjs';

// Iran Flag Project design, public-domain PNG from Wikimedia Commons.
const iranFlag=new URL('./iran-lion-and-sun.png',import.meta.url).href;

function countryNames(){
 const locale=document.documentElement.lang||'en';
 return {names:new Intl.DisplayNames(locale,{type:'region'}),sort:new Intl.Collator(locale)};
}

export function profileFlag(code,displayNames){
 if(!countries.includes(code))return null;
 const names=displayNames||countryNames().names;
 if(code==='IR'){
  const image=element('img','','account-country-flag');
  image.src=iranFlag;
  image.alt=l('Iran · Lion and Sun','ایران · شیر و خورشید');
  image.referrerPolicy='no-referrer';
  return image;
 }
 const image=element('span',String.fromCodePoint(...Array.from(code,letter=>127397+letter.charCodeAt(0))),'account-country-flag');
 image.setAttribute('role','img');image.setAttribute('aria-label',names.of(code));
 return image;
}

let pickerSerial=0;
function installCountryPickerStyle(){
 if(document.getElementById('nd-country-picker-style'))return;
 const style=element('style');style.id='nd-country-picker-style';
 style.textContent=`
 .account-country-field{position:relative;min-width:0}
 .account-country-native{position:absolute!important;inline-size:1px!important;block-size:1px!important;min-width:0!important;min-height:0!important;opacity:0!important;pointer-events:none!important;clip-path:inset(50%)!important}
 .account-country-chooser{width:100%;min-width:0;display:flex;align-items:center;justify-content:space-between;gap:.65rem;padding:.65rem .75rem;min-height:48px;border:1px solid #b9a06b;border-radius:8px;background:#14243b;color:#fff5df;font:inherit;text-align:start;cursor:pointer}
 .account-country-chooser .account-country-flag,.account-country-option .account-country-flag{flex:0 0 1.7rem;width:1.7rem;max-height:1.25rem;object-fit:contain;font-size:1.24rem;line-height:1}
 .account-country-value{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 .account-country-panel{display:grid;gap:.4rem;min-width:0;padding:.45rem;background:#101d34;border:1px solid #b9a06b;border-radius:8px}
 .account-country-panel[hidden]{display:none!important}
 .account-country-search{width:100%;min-width:0;box-sizing:border-box;padding:.55rem}
 .account-country-list{display:grid;gap:2px;max-height:min(40vh,260px);overflow:auto;overscroll-behavior:contain}
 .account-country-option{width:100%;display:flex;align-items:center;gap:.65rem;box-sizing:border-box;min-height:44px;padding:.45rem .6rem;border:0;border-radius:5px;background:transparent;color:#fff2d8;cursor:pointer;text-align:start;font:inherit}
 .account-country-option[aria-selected=true],.account-country-option:hover,.account-country-option:focus-visible{background:#53402e;color:#fff3c5;outline:1px solid #d1ad6c}
 .account-country-empty{padding:.55rem;color:#e8d6af;font-size:.9rem}
 `;
 document.head.append(style);
}
export function profileCountry(value){
 installCountryPickerStyle();
 const {names,sort}=countryNames(),input=element('select','','account-country-native');
 const id='nd-country-list-'+(++pickerSerial),labelId=id+'-label';
 input.name='country';input.tabIndex=-1;input.setAttribute('aria-labelledby',labelId);
 const blank=element('option',l('Select a country','کشور را انتخاب کن'));blank.value='';input.append(blank);
 const options=countries.map(code=>[code,code==='IR'?l('Iran · Lion and Sun','ایران · شیر و خورشید'):names.of(code)]);
 options.sort(([,a],[,b])=>sort.compare(a,b));
 for(const [code,name] of options){const option=element('option',name);option.value=code;input.append(option);}
 input.value=value??'';
 const label=element('span',l('Country flag','پرچم کشور'));label.id=labelId;
 const chooser=element('button','','account-country-chooser');chooser.type='button';
 chooser.setAttribute('aria-expanded','false');chooser.setAttribute('aria-controls',id);
 chooser.setAttribute('aria-label',l('Choose country flag','انتخاب پرچم کشور'));
 const caption=element('span','','account-country-value');
 const arrow=element('span','▾');arrow.setAttribute('aria-hidden','true');
 const panel=row('account-country-panel');panel.hidden=true;
 const search=element('input','','account-country-search');search.type='search';search.placeholder=l('Search country','جست‌وجوی کشور');search.setAttribute('aria-label',search.placeholder);
 search.autocomplete='off';
 const list=row('account-country-list');list.id=id;list.setAttribute('role','listbox');list.setAttribute('aria-labelledby',labelId);
 panel.append(search,list);
 const wrapper=row('account-field account-country-field',label,input,chooser,panel);
 function update(){
  const chosen=options.find(([code])=>code===input.value);
  caption.textContent=chosen?.[1]??blank.textContent;
  chooser.replaceChildren(...[profileFlag(input.value,names),caption,arrow].filter(Boolean));
  if(!panel.hidden)filterOptions();
 }
 function close(focus=false){
  panel.hidden=true;chooser.setAttribute('aria-expanded','false');
  if(focus)chooser.focus({preventScroll:true});
 }
 function select(code){
  input.value=code;close(true);input.dispatchEvent(new Event('change',{bubbles:true}));
 }
 function normal(text){return String(text).normalize('NFKD').replace(/\p{Mark}/gu,'').toLocaleLowerCase();}
 function filterOptions(){
  const query=normal(search.value.trim()),frag=document.createDocumentFragment();
  const matches=options.filter(([code,name])=>!query||normal(name).includes(query)||normal(code).includes(query));
  for(const [code,name] of matches){
   const button=element('button','','account-country-option');button.type='button';button.dataset.country=code;
   button.setAttribute('role','option');button.setAttribute('aria-selected',String(code===input.value));
   button.append(...[profileFlag(code,names),element('span',name)].filter(Boolean));
   button.addEventListener('click',()=>select(code));frag.append(button);
  }
  if(!matches.length)frag.append(element('p',l('No countries found','کشوری پیدا نشد'),'account-country-empty'));
  list.replaceChildren(frag);
 }
 function open(){panel.hidden=false;chooser.setAttribute('aria-expanded','true');search.value='';filterOptions();search.focus({preventScroll:true});}
 chooser.addEventListener('click',()=>panel.hidden?open():close(false));
 search.addEventListener('input',filterOptions);
 wrapper.addEventListener('keydown',event=>{
  if(panel.hidden)return;
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close(true);return;}
  const buttons=[...list.querySelectorAll('.account-country-option')];
  if(event.target===search&&event.key==='Enter'){event.preventDefault();if(buttons.length)select(buttons[0].dataset.country);return;}
  if(event.key==='ArrowDown'||event.key==='ArrowUp'){
   event.preventDefault();const at=buttons.indexOf(document.activeElement),next=event.key==='ArrowDown'?at+1:at<0?buttons.length-1:at-1;
   if(buttons[next])buttons[next].focus();else search.focus();
  }
 });
 const onOutside=event=>{if(!wrapper.isConnected){document.removeEventListener('pointerdown',onOutside,true);return;}if(!wrapper.contains(event.target))close(false);};
 document.addEventListener('pointerdown',onOutside,true);
 input.addEventListener('invalid',event=>{event.preventDefault();if(panel.hidden)open();else search.focus();});
 input.addEventListener('change',update);update();
 return {input,wrapper};
}

export function suggestedProfileCountry(locales=navigator.languages){
 for(const locale of locales||[]){
  try{const code=new Intl.Locale(locale).region;if(countries.includes(code))return code;}catch{}
 }
 return '';
}
