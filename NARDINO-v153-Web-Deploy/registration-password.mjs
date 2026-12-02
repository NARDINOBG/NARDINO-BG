const minLength=12;
const maxBytes=72;
const common=/password|qwerty|letmein|adminadmin|12345678|iloveyou|رمزعبور/iu;

export function assessPassword(password){
 const length=[...password].length;
 if(!length)return {state:'empty'};
 if(length<minLength)return {state:'short',remaining:minLength-length};
 if(new TextEncoder().encode(password).length>maxBytes)return {state:'long'};
 const compact=password.replace(/[^\p{L}\p{N}]/gu,'').toLowerCase();
 if(!compact||/^(.*)\1{2,}$/u.test(password.trim())||
   (common.test(compact)&&compact.replace(new RegExp(common.source,'gu'),'').length<8)){
  return {state:'weak'};
 }
 const words=password.trim().split(/\s+/u);
 const variety=[/\p{Ll}/u,/\p{Lu}/u,/\p{N}/u,/[^\p{L}\p{N}\s]/u].filter(pattern=>pattern.test(password)).length;
 const strong=(new Set(words).size>=4&&length>=20)||(length>=minLength&&variety>=3&&new Set(compact).size>=9);
 return {state:strong?'strong':'acceptable'};
}
export function passwordGuide(input,t){
 const group=document.createElement('div');
 group.className='password-guide';
 const rules=document.createElement('small');
 rules.id='password-rules';
 rules.textContent=t(
  'Use at least 12 characters. Mix uppercase and lowercase letters, numbers and symbols, or use a phrase made of unrelated words.',
  'حداقل ۱۲ کاراکتر وارد کن. حروف بزرگ و کوچک، عدد و علامت را ترکیب کن یا از چند کلمهٔ نامرتبط یک عبارت بساز.'
 );
 const meter=document.createElement('meter');
 meter.min=0;meter.max=3;meter.low=2;meter.high=3;meter.optimum=3;
 meter.setAttribute('aria-label',t('Password strength','قدرت رمز عبور'));
 const status=document.createElement('p');
 status.id='password-strength';
 status.setAttribute('role','status');
 input.setAttribute('aria-describedby',rules.id+' '+status.id);
 const update=()=>{
  const {state,remaining}=assessPassword(input.value);
  const messages={
   empty:'',
   short:t('Too short. Add '+remaining+' more character(s).',remaining+' کاراکتر دیگر لازم است.'),
   long:t('Too long. Use a password of at most 72 UTF-8 bytes.','رمز خیلی طولانی است. حداکثر ۷۲ بایت UTF-8 مجاز است.'),
   weak:t('Weak. Choose a less predictable password.','ضعیف است. رمزی انتخاب کن که پیش‌بینی آن سخت‌تر باشد.'),
   acceptable:t('Acceptable password.','رمز قابل قبول است.'),
   strong:t('Strong password.','رمز قوی است.')
  };
  meter.value={empty:0,short:1,long:1,weak:1,acceptable:2,strong:3}[state];
  group.dataset.strength=state;
  status.dataset.strength=state;
  if(status.textContent!==messages[state])status.textContent=messages[state];
  input.setCustomValidity(['short','long','weak'].includes(state)?messages[state]:'');
  return input.validationMessage;
 };
 input.addEventListener('input',update);
 group.append(rules,meter,status);
 update();
 return {group,update};
}
