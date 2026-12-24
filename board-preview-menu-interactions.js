(() => {
  // Native links own clicks/taps. The previews only animate artwork inside their fixed frames.
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const visible = frame => !document.hidden && !reduced.matches &&
    frame.parentElement.classList.contains('menu-frame-ready') &&
    frame.getBoundingClientRect().width > 0;
  const interval = () => 5000 + Math.random() * 1000;
  function repeat(frame, callback, delay) {
    function tick() {
      try {
        if (visible(frame)) callback();
      } finally { setTimeout(tick, interval()); }
    }
    setTimeout(tick, delay);
  }

  const cardsFrame = document.querySelector('#cardsChoice iframe');
  function curlCards() {
    const win = cardsFrame.contentWindow;
    const cards = cardsFrame.contentDocument.querySelectorAll('.card');
    if (cards.length !== 4 || !win.PointerEvent || !win.DOMMatrixReadOnly) return;
    const count = 1 + Math.floor(Math.random() * 4);
    // The existing card renderer passes pressure to each card in front of the one we bend.
    const card = cards[cards.length - count];
    const matrix = new win.DOMMatrixReadOnly(win.getComputedStyle(card).transform);
    const r = card.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight;
    if (!w || !h) return;
    const corners = [[0,0],[w,0],[w,h],[0,h]].map(([x,y]) => matrix.transformPoint({x,y}));
    const originX = r.left - Math.min(...corners.map(p => p.x));
    const originY = r.top - Math.min(...corners.map(p => p.y));
    const grip = .25 + Math.random() * .50;
    const depth = .32 + Math.random() * .11;
    const press = (type, amount) => {
      const pos = matrix.transformPoint({x:w*(grip+.08*amount),y:h*(.10+depth*amount)});
      card.dispatchEvent(new win.PointerEvent(type,{
        pointerId:451, pointerType:'touch', isPrimary:true, button:0,
        buttons:type==='pointerup'?0:1, clientX:originX+pos.x, clientY:originY+pos.y
      }));
    };
    press('pointerdown',0);
    let start;
    function pulse(now) {
      start ??= now;
      if (!visible(cardsFrame) || now-start >= 770) { press('pointerup',0); return; }
      press('pointermove',Math.sin(Math.PI*(now-start)/770)**1.15);
      requestAnimationFrame(pulse);
    }
    requestAnimationFrame(pulse);
  }
  repeat(cardsFrame,curlCards,interval());

  const chessFrame = document.querySelector('#chessChoice iframe');
  chessFrame.addEventListener('load', () => {
    const doc = chessFrame.contentDocument;
    const pawn = doc?.querySelector('.piece8');
    const first = doc?.getElementById('a5'), second = doc?.getElementById('b5');
    if (!pawn || !first || !second) return;
    const nudgeKnight = event => {
      if (event.animationName !== 'autoPawn' || !visible(chessFrame)) return;
      // Follow the front pawn at the start of its existing movement cycle.
      (first.checked ? second : first).checked = true;
    };
    pawn.addEventListener('animationiteration', nudgeKnight);
  });

  const diceFrame = document.querySelector('#backgammonChoice iframe');
  let dice;
  diceFrame.addEventListener('load', async () => {
    const doc = diceFrame.contentDocument;
    if (!doc?.querySelector('main button.die')) return;
    dice?.dispose();
    dice = null;
    try {
      const {mountEmbeddedBoard} = await import('./backgammon-icon/menu-dice-roll.mjs?v=313-readable-landing');
      if (diceFrame.contentDocument === doc) dice = mountEmbeddedBoard(doc);
    } catch {
      // Keep the native cross-board throw available if the canvas renderer cannot load.
    }
  });
  repeat(diceFrame,() => {
    if (dice) dice.roll();
    else diceFrame.contentDocument?.querySelector('.dice-demo')?.click();
  },5500);
})();