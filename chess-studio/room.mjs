import {Chess} from './vendor/chess.mjs';
import {buildScene} from './scene.mjs';
const el=id=>document.getElementById(id);
const game=new Chess(), files='abcdefgh', glyph={p:'♟',r:'♜',n:'♞',b:'♝',q:'♛',k:'♚'};
const faPieces={p:'پیاده',r:'رخ',n:'اسب',b:'فیل',q:'وزیر',k:'شاه'};
let view='orbit',flip=false,selection=null,pending=null,mode='local',engineBusy=false,engineFail=false,controller,scene,available=true;
const stage=el('stage'),canvas=el('board3d'),flat=el('flat'),dialog=el('promotion');
function unavailable(){
  available=false;el('orbit').disabled=true;el('orbit').title='این مرورگر نمایش سه‌بعدی را اجرا نمی‌کند';
  switchView('top');
}
scene=buildScene(canvas,stage,{onSquare:choose,onUnavailable:unavailable});
let engineModule;
const getEngine=()=>engineModule ||= import('./engine-preview.mjs');
function uciCancel(){controller?.abort();controller=null;engineBusy=false;engineFail=false;}
function gameStatus(){
  const side=game.turn()==='w'?'سفید':'سیاه';
  if(game.isCheckmate()) return 'مات؛ '+(game.turn()==='w'?'سیاه':'سفید')+' برنده شد';
  if(game.isStalemate()) return 'پات؛ بازی مساوی شد';
  if(game.isThreefoldRepetition()) return 'مساوی؛ سه بار تکرار موقعیت';
  if(game.isInsufficientMaterial()) return 'مساوی؛ مهرهٔ کافی برای مات نیست';
  if(game.isDraw()) return 'بازی مساوی شد';
  if(engineBusy)return 'رایانه در حال فکر کردن…';
  if(engineFail)return 'رایانه جواب نداد. «تلاش دوباره» را بزن یا دونفره بازی کن.';
  return 'نوبت '+side+(game.isCheck()?' • کیش':'');
}
function render(animate=false){
  const moves=game.history({verbose:true}),last=moves.at(-1),board=game.board(),check=game.isCheck()?board.flat().find(p=>p?.color===game.turn()&&p?.type==='k')?.square:undefined;
  const legal=selection?game.moves({square:selection,verbose:true}):[];
  const hint={selected:selection,moves:legal,check,last};
  if(animate||!render.initialized||render.previous!==game.fen()){scene?.sync(board,last,animate);render.previous=game.fen();render.initialized=true;}
  scene?.paint(hint);
  el('status').textContent=gameStatus();
  el('blackDesc').textContent=mode==='computer'?'رایانه • Stockfish':'بازیکن ۲';
  el('whitePlayer').querySelector('.turn').hidden=game.isGameOver()||game.turn()!=='w';
  el('blackPlayer').querySelector('.turn').hidden=game.isGameOver()||game.turn()!=='b';
  el('whiteCaps').textContent=moves.filter(m=>m.color==='w'&&m.captured).map(m=>glyph[m.captured]).join('');
  el('blackCaps').textContent=moves.filter(m=>m.color==='b'&&m.captured).map(m=>glyph[m.captured]).join('');
  el('undo').disabled=!last;
  el('restart').textContent=engineFail?'تلاش دوباره':'＋ بازی تازه';
  stage.dataset.turn=game.turn();stage.dataset.moveCount=String(moves.length);stage.dataset.fen=game.fen();
  if(view==='top')renderFlat(board,hint);
  renderMoves(moves);
}
function renderMoves(moves){
  const container=el('moves');
  const key=moves.map(m=>m.san).join(' ');if(container.dataset.key===key)return;container.dataset.key=key;
  container.replaceChildren();
  if(!moves.length){const label=document.createElement('div');label.className='empty-moves';label.dir='rtl';label.textContent='هنوز حرکتی ثبت نشده.';container.append(label);return;}
  for(let i=0;i<moves.length;i+=2){
    const row=document.createElement('div');row.className='move-row';
    [String(i/2+1)+'.',moves[i].san,moves[i+1]?.san||''].forEach(v=>{const cell=document.createElement('span');cell.textContent=v;row.append(cell);});
    container.append(row);
  }container.scrollTop=container.scrollHeight;
}
function renderFlat(board,{selected,moves,check,last}){
  const focused=flat.contains(document.activeElement)?document.activeElement.dataset.square:null;
  const bySq=new Map(board.flat().filter(Boolean).map(p=>[p.square,p]));
  const legal=new Map(moves.map(m=>[m.to,m]));const draft=document.createDocumentFragment();
  for(let r=0;r<8;r++)for(let f=0;f<8;f++){
    const col=flip?7-f:f, rank=flip?r+1:8-r,sq=files[col]+rank;
    const button=document.createElement('button'),p=bySq.get(sq),m=legal.get(sq);
    button.type='button';button.dataset.square=sq;button.className=(r+f)%2?'d':'l';
    button.setAttribute('aria-label',sq+(p?' '+faPieces[p.type]+' '+(p.color==='w'?'سفید':'سیاه'):''));
    if(p){button.classList.add(p.color+'p');button.textContent=glyph[p.type];}
    if(last?.from===sq||last?.to===sq)button.classList.add('last');
    if(check===sq)button.style.boxShadow='inset 0 0 0 3px #f08970';
    if(selected===sq){button.classList.add('sel');button.setAttribute('aria-pressed','true');}
    if(m){button.classList.add('legal');if(m.flags.includes('e')||m.flags.includes('c'))button.classList.add('capture');}
    if(r===7){const tag=document.createElement('span');tag.setAttribute('aria-hidden','true');tag.className='coord';tag.textContent=files[col];button.append(tag);}
    if(f===0){const tag=document.createElement('span');tag.setAttribute('aria-hidden','true');tag.className='coord corner';tag.textContent=rank;button.append(tag);}
    draft.append(button);
  }
  flat.replaceChildren(draft);
  if(focused)flat.querySelector('[data-square="'+focused+'"]')?.focus({preventScroll:true});
}
function choose(square){
  if(game.isGameOver()||pending||(mode==='computer'&&game.turn()==='b'))return;
  if(selection===square){selection=null;render();return;}
  const candidates=selection?game.moves({square:selection,verbose:true}).filter(m=>m.to===square):[];
  if(candidates.length){
    const promo=candidates.filter(m=>m.promotion);
    if(promo.length){
      pending={from:selection,to:square};
      const opts=el('promotionOptions');opts.replaceChildren();
      for(const candidate of promo){const b=document.createElement('button');b.value=candidate.promotion;b.textContent=glyph[candidate.promotion];b.setAttribute('aria-label',faPieces[candidate.promotion]);opts.append(b);}
      if(typeof dialog.showModal==='function')dialog.showModal();else{commit({...pending,promotion:'q'});pending=null;}
    }else commit({from:selection,to:square});
    return;
  }
  const p=game.get(square);
  selection=p?.color===game.turn()?square:null;render();
}
function commit(move,computer=false){
  try{game.move(move);}catch(err){selection=null;render();return false;}
  selection=null;render(true);if(!computer)queueComputer();return true;
}
async function queueComputer(){
  if(mode!=='computer'||game.turn()!=='b'||game.isGameOver()||engineBusy)return;
  const token=new AbortController();controller=token;engineBusy=true;engineFail=false;render();
  const state=game.fen();
  try{
    const {requestMove}=await getEngine();
    const move=await requestMove(game,el('computerLevel').value,{signal:token.signal});
    if(token.signal.aborted||mode!=='computer'||state!==game.fen())return;
    engineBusy=false;
    if(!move||!commit(move,true))throw new Error('No playable engine move');
  }catch(err){
    if(token.signal.aborted)return;
    engineBusy=false;engineFail=true;render();
  }finally{if(controller===token)controller=null;}
}
function switchView(next){
  view=next;
  el('orbit').setAttribute('aria-pressed',String(view==='orbit'));el('top').setAttribute('aria-pressed',String(view==='top'));
  el('orbit').classList.toggle('active',view==='orbit');el('top').classList.toggle('active',view==='top');
  canvas.hidden=view!=='orbit';flat.hidden=view!=='top';el('resetView').hidden=view!=='orbit';
  el('stageNote').textContent=view==='orbit'?'برای چرخش، روی صفحه بکش؛ برای حرکت، مهره و مقصد رو لمس کن.':available?'مهره و مقصد رو انتخاب کن.':'نمای بالا؛ سه‌بعدی در این مرورگر در دسترس نیست.';
  scene?.show(view==='orbit');render();
}
function switchMode(next){
  const now=mode;mode=next;uciCancel();selection=null;
  el('localMode').setAttribute('aria-pressed',String(next==='local'));el('computerMode').setAttribute('aria-pressed',String(next==='computer'));
  el('localMode').classList.toggle('active',next==='local');el('computerMode').classList.toggle('active',next==='computer');
  el('levelRow').hidden=next!=='computer';render();if(next==='computer'){if(now!==next)getEngine().then(m=>m.warmEngine?.()).catch(()=>{});queueComputer();}
}
el('orbit').onclick=()=>switchView('orbit');el('top').onclick=()=>switchView('top');
el('flip').onclick=()=>{flip=!flip;scene?.flip();render();};el('resetView').onclick=()=>scene?.angleReset();
el('localMode').onclick=()=>switchMode('local');el('computerMode').onclick=()=>switchMode('computer');
el('computerLevel').onchange=()=>{uciCancel();queueComputer();render();};
el('undo').onclick=()=>{
  uciCancel();selection=null;const last=game.undo();if(last?.color==='b'&&mode==='computer')game.undo();
  render();
};
el('restart').onclick=()=>{
  if(engineFail){queueComputer();return;}
  if(game.history().length&&!confirm('بازی فعلی پاک و از اول شروع شود؟'))return;
  uciCancel();game.reset();selection=null;render();
};
flat.addEventListener('click',e=>{const b=e.target.closest('[data-square]');if(b)choose(b.dataset.square);});
flat.addEventListener('keydown',e=>{
  const b=e.target.closest('[data-square]');if(!b)return;
  const keys={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,1],ArrowDown:[0,-1]};
  const d=keys[e.key];if(!d)return;e.preventDefault();const k=flip?-1:1;
  const f=files.indexOf(b.dataset.square[0])+d[0]*k,r=Number(b.dataset.square[1])+d[1]*k;
  if(f>=0&&f<8&&r>=1&&r<=8)flat.querySelector('[data-square="'+files[f]+r+'"]')?.focus();
});
dialog.addEventListener('close',()=>{const move=pending;pending=null;if(move&&'qrbn'.includes(dialog.returnValue)&&dialog.returnValue)commit({...move,promotion:dialog.returnValue});dialog.returnValue='';});
render();
