const key='nardino-chess-theme';
export const themes=['green','blue','mono','wood'];
export function initBoardTheme(select,board){
  let previous;
  try{previous=localStorage.getItem(key);localStorage.removeItem('nardino-chess-view');}catch{}
  const migration={modern:'blue',classic:'wood'};
  select.value=themes.includes(previous)?previous:migration[previous]||'green';
  function apply(){
    const value=themes.includes(select.value)?select.value:'green';
    board.dataset.theme=value;
    if(board.parentElement)board.parentElement.dataset.theme=value;
    try{localStorage.setItem(key,value);}catch{}
  }
  select.addEventListener('change',apply);apply();
}
const svgNS='http://www.w3.org/2000/svg';
const woodArt=new URL('./wooden-ivory-walnut.svg?v=4',import.meta.url);
export function woodPiece(type,color){
  const svg=document.createElementNS(svgNS,'svg'), use=document.createElementNS(svgNS,'use');
  svg.setAttribute('viewBox','0 0 48 48');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');svg.classList.add('wood-piece');
  use.setAttribute('href',woodArt.href+'#'+color+type);
  svg.append(use);return svg;
}
