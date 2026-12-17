import {woodPiece} from './board-themes.mjs?v=4';
const pieces={p:['♟','pawn','سرباز'],n:['♞','knight','اسب'],b:['♝','bishop','فیل'],
 r:['♜','rook','رخ'],q:['♛','queen','وزیر']};
export function captureGroups(history){
 const groups={w:[],b:[]};
 for(const move of history) if(Object.hasOwn(pieces,move.captured)&&Object.hasOwn(groups,move.color))
  groups[move.color].push(move.captured);
 return groups;
}
export function renderCaptures(history,flipped,top,bottom,fa){
 const groups=captureGroups(history);
 for(const [node,taker] of [[top,flipped?'w':'b'],[bottom,flipped?'b':'w']]){
  const taken=taker==='w'?'b':'w';
  const label=fa?(taker==='w'?'مهره‌های گرفته‌شده توسط سفید':'مهره‌های گرفته‌شده توسط سیاه'):
    (taker==='w'?'Captured by White':'Captured by Black');
  node.closest('.chess-capture-rail').setAttribute('aria-label',fa?'مهره‌های گرفته‌شده':'Captured pieces');
  node.setAttribute('aria-label',label);
  node.dataset.capturer=taker;
  const key=taker+fa+groups[taker].join('');
  if(key===node.dataset.captureKey)continue;
  node.dataset.captureKey=key;
  node.replaceChildren(...groups[taker].map(type=>{
   const item=document.createElement('li'),glyph=document.createElement('span');
   const [symbol,en,fr]=pieces[type];
   item.dataset.piece=taken+type;
   glyph.className='capture-glyph';glyph.setAttribute('aria-hidden','true');glyph.textContent=symbol+'\uFE0E';
   item.setAttribute('aria-label',fa?fr+' '+(taken==='w'?'سفید':'سیاه'):(taken==='w'?'White ':'Black ')+en);
   item.title=item.getAttribute('aria-label');
   item.append(glyph,woodPiece(type,taken));return item;
  }));
 }
}
