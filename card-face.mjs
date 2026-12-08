import {t} from './language.mjs?v=academy-locale';
import {suits} from './rules.mjs';
const suitNames=['پیک','دل','خاج','خشت'];
const suitCodes=['S','H','C','D'];
const pips={
 2:[[50,16],[50,84]],3:[[50,16],[50,50],[50,84]],4:[[27,16],[73,16],[27,84],[73,84]],
 5:[[27,16],[73,16],[50,50],[27,84],[73,84]],6:[[27,16],[73,16],[27,50],[73,50],[27,84],[73,84]],
 7:[[27,16],[73,16],[27,50],[73,50],[27,84],[73,84],[50,32]],
 8:[[27,16],[73,16],[27,50],[73,50],[27,84],[73,84],[50,32],[50,68]],
 9:[[27,13],[73,13],[27,36],[73,36],[50,50],[27,64],[73,64],[27,87],[73,87]],
 10:[[27,13],[73,13],[27,36],[73,36],[27,64],[73,64],[27,87],[73,87],[50,24],[50,76]],
 A:[[50,50]],
};
export function face(card){
 const node=document.createElement('button');node.type='button';
 node.className='card'+('♥♦'.includes(card.suit)?' red':'');
 node.setAttribute('aria-label',card.rank+' '+t(suitNames[suits.indexOf(card.suit)]));
 const corner=()=>{
  const mark=document.createElement('span');mark.className='corner';
  const suit=document.createElement('small');suit.textContent=card.suit;
  mark.append(card.rank,suit);return mark;
 };
 const art=document.createElement('span');art.className='face-art';
 if(pips[card.rank]){
  for(const [x,y] of pips[card.rank]){
   const pip=document.createElement('span');pip.className='pip';
   if(card.rank==='A')pip.classList.add('ace');
   pip.style.cssText='--x:'+x+'%;--y:'+y+'%;--flip:'+(y>55?'180deg':'0deg');
   pip.textContent=card.suit;art.append(pip);
  }
 }else{
  const portrait=document.createElement('img');
  portrait.className='court';
  portrait.alt='';portrait.draggable=false;
  portrait.src='./courts/'+suitCodes[suits.indexOf(card.suit)]+card.rank+'.svg';
  art.append(portrait);
 }
 art.setAttribute('aria-hidden','true');
 const lower=corner();lower.classList.add('lower');
 node.append(corner(),art,lower);
 return node;
}

