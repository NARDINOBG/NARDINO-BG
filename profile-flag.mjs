const countries='AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ');
import {l,element,row} from './practice-ui.mjs';

// Iran Flag Project design, public-domain PNG from Wikimedia Commons.
const iranFlag=new URL('./iran-lion-and-sun.png',import.meta.url).href;

function countryNames(){
 const locale=document.documentElement.lang||'en';
 return {names:new Intl.DisplayNames(locale,{type:'region'}),sort:new Intl.Collator(locale)};
}

export function profileFlag(code){
 if(!countries.includes(code))return null;
 const {names}=countryNames();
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

export function profileCountry(value){
 const {names,sort}=countryNames(), input=element('select');
 input.name='country';
 const blank=element('option',l('Select a country','کشور را انتخاب کن'));blank.value='';input.append(blank);
 const options=countries.map(code=>[code,code==='IR'?l('Iran · Lion and Sun','ایران · شیر و خورشید'):names.of(code)]);
 options.sort(([,a],[,b])=>sort.compare(a,b));
 for(const [code,name] of options){const option=element('option',name);option.value=code;input.append(option);}
 input.value=value??'';
 const preview=row('account-flag-preview');
 function update(){preview.replaceChildren(...[profileFlag(input.value)].filter(Boolean));}
 input.addEventListener('change',update);update();
 const wrapper=element('label','','account-field account-country-field');
 wrapper.append(element('span',l('Country flag','پرچم کشور')),row('account-country-input',input,preview));
 return {input,wrapper};
}

export function suggestedProfileCountry(locales=navigator.languages){
 for(const locale of locales||[]){
  try{const code=new Intl.Locale(locale).region;if(countries.includes(code))return code;}catch{}
 }
 return '';
}
