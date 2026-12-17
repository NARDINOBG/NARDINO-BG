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
const woodArt=new URL('./wood-pieces/',import.meta.url);
export function woodPiece(type,color){
  const img=document.createElement('img');
  img.alt='';img.setAttribute('aria-hidden','true');img.draggable=false;
  img.className='wood-piece';
  img.src=new URL(color+type+'.svg?v=1',woodArt).href;
  return img;
}
