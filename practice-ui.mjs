export {bilingual as l} from './language.mjs?v=academy-locale';
export const board=document.getElementById('game');
export function element(tag,content='',className=''){
 const node=document.createElement(tag);
 node.textContent=content;node.className=className;
 return node;
}
export function action(label,run,disabled=false){
 const button=element('button',label);button.type='button';button.disabled=disabled;button.onclick=run;
 return button;
}
export function showCard(card,onPlay,disabled=false,selected=false){
 const classes='practice-card'+(!card?' back':'♥♦'.includes(card.suit)?' red':'')+(selected?' selected':'');
 const node=onPlay?action(card.rank+card.suit,onPlay,disabled):element('span',card?card.rank+card.suit:'✦');
 node.className=classes;return node;
}
export function row(className,...children){
 const node=element('div','',className);node.append(...children);return node;
}
