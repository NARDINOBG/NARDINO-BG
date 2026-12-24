import {setGoldSwitch} from './lab-switch.mjs?v=218';
const KEY='nardino-lab-ai-settings-v1';
export function normalizeAI(s={}){
 return {length:['1','3','5','9','11'].includes(String(s?.length))?String(s.length):'1',speed:['slow','medium','fast'].includes(s?.speed)?s.speed:'medium',level:s?.level==='master'?'master':'expert',roll:s?.roll===true||s?.roll==='1'};
}
export function makeAISettings(fa){
 const l=(a,b)=>fa?b:a;
 const el=(t,c,txt)=>{const x=document.createElement(t);if(c)x.className=c;if(txt)x.textContent=txt;return x;};
 let selected=normalizeAI();try{selected=normalizeAI(JSON.parse(sessionStorage.getItem(KEY)));}catch{}
 const form=el('section','lab-inline-ai-fields');form.setAttribute('aria-label',l('AI game settings','تنظیمات بازی با هوش مصنوعی'));
 const draws=[];
 function save(){try{sessionStorage.setItem(KEY,JSON.stringify(selected));}catch{}draws.forEach(f=>f());}
 function group(name,id,options){
  const f=el('fieldset','lab-ai-group lab-ai-'+id),row=el('div','lab-ai-options');f.append(el('legend','',name),row);
  for(const [value,name] of options){const b=el('button','',name);b.type='button';b.onclick=()=>{selected[id]=value;save();};draws.push(()=>b.setAttribute('aria-pressed',String(selected[id]===value)));row.append(b);}
  form.append(f);
 }
 const styleGroup=el('fieldset','lab-ai-group lab-ai-style');styleGroup.append(el('legend','','Game Style'),el('span','lab-ai-static-style',l('International','بین‌المللی')));styleGroup.querySelector('legend').textContent=l('Game Style','نوع بازی');form.append(styleGroup);
 group(l('Match Length','طول مسابقه'),'length',[1,3,5,9,11].map(n=>[String(n),fa?n.toLocaleString('fa-IR'):String(n)]));
 group(l('Game Speed','سرعت بازی'),'speed',[['slow',l('Slow','آهسته')],['medium',l('Medium','متوسط')],['fast',l('Fast','سریع')]]);
 group(l('Game Level','سطح بازی'),'level',[['expert',l('Training','آموزشی')],['master',l('Master','استاد')]]);
 const row=el('div','lab-ai-toggle'),roll=el('button','');roll.type='button';roll.setAttribute('role','switch');roll.setAttribute('aria-label',l('Auto Roll','تاس خودکار'));roll.onclick=()=>{selected.roll=!selected.roll;save();};
 draws.push(()=>{setGoldSwitch(roll,selected.roll);});
 row.append(el('span','',l('Auto Roll','تاس خودکار')),roll);form.append(row);draws.forEach(f=>f());
 return {form,settings:()=>normalizeAI(selected)};
}
