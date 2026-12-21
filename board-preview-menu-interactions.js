const gameChoices = document.querySelector('#gameChoices');
const artwork = [...gameChoices.querySelectorAll('.choice-art')];
let preview = null;
let homes = null;
let dismissTimer = null;
let hoverTimer = null;
let hoverCandidate = null;
const desktop = matchMedia('(hover:hover) and (pointer:fine) and (min-width:651px)');

function cancelHover() {
  clearTimeout(hoverTimer);
  hoverCandidate = null;
}

function closePreview() {
  cancelHover();
  if (!preview) return;
  clearTimeout(dismissTimer);
  preview.tile.classList.remove('is-previewing');
  gameChoices.classList.remove('has-preview');
  preview = homes = null;
}

function previewLayout(width, height, tileWidth, titleHeight, selected, dockLogo) {
  if(width>height){
    const gap=Math.max(8,Math.min(20,height*.035));
    const top=Math.max(Math.ceil(height*.338)+30,74);
    const bottomClearance=Math.max(42,titleHeight+20);
    const mainSize=Math.min(tileWidth*1.66,height-top-bottomClearance,width*.43);
    const sideSize=Math.min(tileWidth*.84,(width-mainSize-4*gap)/2);
    const groupWidth=mainSize+sideSize*2+gap*2;
    let left=(width-groupWidth)/2;
    return Array.from({length:3},(_,index)=>{
      const size=index===selected?mainSize:sideSize;
      const slot={left,top:top+(mainSize-size)*.5,size};
      left+=size+gap;
      return slot;
    });
  }
  const narrow=width<651 && height>width;
  const gap=Math.max(9,Math.min(23,width*.018));
  const top=Math.ceil(height*(dockLogo?.188:.335))+(dockLogo?18:12);
  const bottomClearance=Math.max(48,titleHeight+24);
  const mainSize=Math.floor(Math.min(height-top-bottomClearance,width*(narrow?.63:.51),tileWidth*2.7));
  const sideSize=Math.floor(Math.min(tileWidth*.75,(width-mainSize-4*gap)/2));
  const sideTop=top+(mainSize-sideSize)*.49;
  if(selected===1){
    const left=(width-mainSize)/2;
    return [
      {left:(left-sideSize)/2,top:sideTop,size:sideSize},
      {left,top,size:mainSize},
      {left:width-(left+sideSize)/2,top:sideTop,size:sideSize}
    ];
  }
  const distribution=(width-mainSize-sideSize*2)/4;
  const leftSlots=[
    {left:distribution,top,size:mainSize},
    {left:distribution*2+mainSize,top:sideTop,size:sideSize},
    {left:distribution*3+mainSize+sideSize,top:sideTop,size:sideSize}
  ];
  return selected===0 ? leftSlots : leftSlots.reverse().map(slot=>({...slot,left:width-slot.left-slot.size}));
}

function showPreview(art) {
  if (preview?.art === art || !document.body.classList.contains('games-visible')) return;
  clearTimeout(dismissTimer);
  cancelHover();
  const tile = art.parentElement;
  const viewport = document.documentElement;
  const w = viewport.clientWidth;
  const h = viewport.clientHeight;
  homes ??= new Map(artwork.map(item=>{
    const tile=item.parentElement;
    return [item,{art:item.getBoundingClientRect(),tile:tile.getBoundingClientRect(),label:tile.querySelector('.game-label').getBoundingClientRect()}];
  }));
  const home = homes.get(art).art;
  if (!home.width || h<210) return;
  const titleHeight=Math.max(...[...homes.values()].map(rects=>rects.label.height));
  const landscape=w>h;
  const staysOnSide=desktop.matches||landscape;
  const dockLogo=staysOnSide;
  const visualOrder=[...artwork].sort((a,b)=>homes.get(a).art.left-homes.get(b).art.left);
  const selected=staysOnSide?visualOrder.indexOf(art):1;
  const slots=previewLayout(w,h,home.width,titleHeight,selected,dockLogo);
  const peers=visualOrder.filter(item=>item!==art);
  const order=staysOnSide?visualOrder:preview ? [...preview.slots.keys()] : [peers[0],art,peers[1]];
  const selectedSlot=order.indexOf(art);
  if(!staysOnSide)[order[1],order[selectedSlot]]=[order[selectedSlot],order[1]];
  const newSlots=new Map(order.map((item,index)=>[item,index]));
  preview?.tile.classList.remove('is-previewing');
  const areas=[];
  for(const [item,index] of newSlots){
    const itemTile=item.parentElement;
    const original=homes.get(item);
    const {left,top,size}=slots[index];
    const center=left+size/2;
    const labelCenter=original.label.left+original.label.width/2;
    itemTile.style.setProperty('--preview-x',(left-original.art.left)+'px');
    itemTile.style.setProperty('--preview-y',(top-original.art.top)+'px');
    itemTile.style.setProperty('--preview-scale',size/original.art.width);
    itemTile.style.setProperty('--label-x',(center-labelCenter)+'px');
    itemTile.style.setProperty('--label-y',(top+size+3-original.label.top)+'px');
    if(item===art){
      itemTile.style.setProperty('--open-x',(center-original.tile.left)+'px');
      itemTile.style.setProperty('--open-y',(top-original.tile.top-26)+'px');
    }
    areas.push({left,top,right:left+size,bottom:top+size+titleHeight+8});
  }
  preview = {art,tile,areas,slots:newSlots,started:performance.now(),home};
  tile.classList.add('is-previewing');
  gameChoices.classList.add('has-preview');
}

const inBox = (box,x,y,pad=0) => x>=box.left-pad && x<=box.right+pad && y>=box.top-pad && y<=box.bottom+pad;
document.addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse' || event.buttons) return;
  const candidate=event.target.closest('#gameChoices .choice-art');
  if (candidate && candidate!==preview?.art) {
    if (hoverCandidate!==candidate) {
      cancelHover();
      hoverCandidate=candidate;
      hoverTimer=setTimeout(()=>showPreview(candidate),72);
    }
  } else cancelHover();
  if (!preview) return;
  const {tile,areas,home,started}=preview;
  const {clientX:x,clientY:y}=event;
  const open=tile.querySelector('.choice-open');
  const near=areas.some(box=>inBox(box,x,y,16)) ||
    (performance.now()-started<330 && inBox(home,x,y,24)) ||
    (open && inBox(open.getBoundingClientRect(),x,y,16));
  clearTimeout(dismissTimer);
  if(!near)dismissTimer=setTimeout(closePreview,155);
}, {passive:true});
document.addEventListener('pointerleave', closePreview);
document.addEventListener('pointerdown', event=>{
  if(preview&&!preview.tile.contains(event.target)&&!event.target.closest('#gameChoices .choice-art'))closePreview();
});
document.addEventListener('keydown', event=>{if(event.key==='Escape')closePreview();});
window.addEventListener('resize',closePreview);

for (const art of artwork) {
  const frame = art.querySelector('iframe');
  const isBackgammon = art.parentElement.id === 'backgammonChoice';
  if (isBackgammon) continue; // The static tile opens the full preview board on one tap.
  let boardDice = null, rollPending = false, boardDocument = null;
  async function loadBoardDice() {
    const doc = frame?.contentDocument;
    if (!doc?.querySelector('main button.die') || boardDocument === doc) return;
    boardDocument = doc;
    boardDice?.dispose();
    boardDice = null;
    try {
      const {mountEmbeddedBoard} = await import('./backgammon-icon/menu-dice-roll.mjs?v=313-readable-landing');
      if(frame.contentDocument !== doc) return;
      boardDice = mountEmbeddedBoard(doc);
      if (rollPending) { rollPending = false; boardDice?.roll(); }
    } catch { boardDocument = null; }
  }
  if(isBackgammon){
    frame?.addEventListener('load',loadBoardDice);
    void loadBoardDice();
  }
  let lastTap = null;
  let press = null;
  let cardDrag = null;

  const point = event => {
    const rect = art.getBoundingClientRect();
    return {x: (event.clientX-rect.left)/rect.width, y: (event.clientY-rect.top)/rect.height};
  };

  function activate(at, checkersOnly = false) {
    if (!frame?.contentDocument) return;
    const doc = frame.contentDocument;
    const hit = doc.elementFromPoint(at.x*frame.clientWidth, at.y*frame.clientHeight);
    const control = hit?.closest(checkersOnly ? 'button.checker' : 'label, button');
    control?.click();
    return !!control;
  }

  function relayCard(event, type) {
    const at = point(event);
    const clientX = at.x*frame.clientWidth;
    const clientY = at.y*frame.clientHeight;
    const Pointer = frame.contentWindow.PointerEvent;
    cardDrag.target.dispatchEvent(new Pointer(type, {
      pointerId:event.pointerId, pointerType:event.pointerType, isPrimary:event.isPrimary,
      clientX, clientY, button:event.button, buttons:event.buttons
    }));
  }

  // Prevent Safari's document pan during a card drag, without cancelling simple taps.
  art.addEventListener('touchmove', event => {
    if (event.touches.length === 1 && event.cancelable) event.preventDefault();
  }, {passive:false});

  art.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return;
    press = {x:event.clientX, y:event.clientY};
    if (!frame?.hasAttribute('data-card-drag') || !frame.contentWindow?.PointerEvent) return;
    const at = point(event);
    const target = frame.contentDocument?.elementFromPoint(at.x*frame.clientWidth, at.y*frame.clientHeight)?.closest('.card');
    if (!target) return;
    cardDrag = {target, id:event.pointerId};
    relayCard(event,'pointerdown');
    art.setPointerCapture(event.pointerId);
  });
  art.addEventListener('pointermove', event => {
    if (press && Math.hypot(event.clientX-press.x,event.clientY-press.y)>9) press.dragged = true;
    if (cardDrag && cardDrag.id === event.pointerId) relayCard(event,'pointermove');
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    art.addEventListener(type, event => {
      if (cardDrag && cardDrag.id === event.pointerId) {
        relayCard(event, type);
        cardDrag = null;
      }
      if (type === 'pointercancel') press = lastTap = null;
    });
  }
  art.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const dragged = press?.dragged;
    press = null;
    if (dragged) { lastTap = null; return; }
    const wasOpen=preview?.art===art;
    const at=event.detail===0?{x:.5,y:.5}:point(event);
    const now=performance.now();
    showPreview(art);
    if (lastTap && now-lastTap.time<380 && (!lastTap.open || Math.hypot(at.x-lastTap.x,at.y-lastTap.y)<.16)) {
      location.assign(art.href);
      return;
    }
    lastTap = {...at,time:now,open:wasOpen};
    document.querySelector('#gameChoices .is-touched')?.classList.remove('is-touched');
    art.parentElement.classList.add('is-touched');
    if(isBackgammon){
      if(wasOpen && event.detail!==0 && activate(at,true))return;
      if(boardDice)boardDice.roll();
      else { rollPending = true; void loadBoardDice(); }
    } else if(wasOpen && event.detail!==0)activate(at);
  });
}
