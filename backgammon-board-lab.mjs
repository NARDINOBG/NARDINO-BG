// Coordinates use the original 1846 × 852 artwork. The rails and center bar are untouched.
const W = 1846, H = 852, top = 93, bottom = 803;
const fields = [[229,871],[912,1554]];
const laneWidth = (fields[0][1] - fields[0][0]) / 6;
const diameter = laneWidth * .94;
const ns = 'http://www.w3.org/2000/svg';

function drawField() {
  const svg = document.createElementNS(ns, 'svg');
  svg.classList.add('lab-field');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  // Palette sampled from Nardino's own felt and points; texture has no stitched edges.
  const defs = `<defs>
    <linearGradient id="lab-felt" x1="0%" y1="0%" x2="0%" y2="100%" gradientUnits="objectBoundingBox"><stop stop-color="#0a1b39"/><stop offset=".5" stop-color="#05132e"/><stop offset="1" stop-color="#091934"/></linearGradient>
    <linearGradient id="lab-gold" x2="0%" y2="100%"><stop stop-color="#b3935b"/><stop offset="1" stop-color="#a58149"/></linearGradient>
    <linearGradient id="lab-red" x2="0%" y2="100%"><stop stop-color="#650e17"/><stop offset="1" stop-color="#41040b"/></linearGradient>
    <filter id="lab-nap" x="0%" y="0%" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="3" seed="14" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
  </defs>`;
  const pointLength = (bottom - top) * .382;
  svg.innerHTML = defs + fields.map(([left,right]) => {
    let shapes = `<rect x="${left}" y="${top}" width="${right-left}" height="${bottom-top}" fill="url(#lab-felt)"/>`;
    for (let i=0;i<6;i++) {
      const a=left+i*laneWidth,b=a+laneWidth,m=(a+b)/2;
      const up=i%2 ? 'lab-red' : 'lab-gold', down=i%2 ? 'lab-gold' : 'lab-red';
      shapes += `<polygon points="${a},${top} ${b},${top} ${m},${top+pointLength}" fill="url(#${up})"/>`;
      shapes += `<polygon points="${a},${bottom} ${b},${bottom} ${m},${bottom-pointLength}" fill="url(#${down})"/>`;
    }
    return shapes + `<rect x="${left}" y="${top}" width="${right-left}" height="${bottom-top}" filter="url(#lab-nap)" opacity=".19" style="mix-blend-mode:soft-light"/>`;
  }).join('');
  return svg;
}

function fitCheckers(pieces) {
  // Keep the original starting position; align centers to the new equal-width lanes.
  const count = new Map();
  for (const piece of pieces.querySelectorAll('.checker')) {
    const oldX = parseFloat(piece.style.left) * W / 100;
    const side = parseFloat(piece.style.top) < 53 ? 'top' : 'bottom';
    const left = fields[oldX < W/2 ? 0 : 1][0];
    const column = Math.max(0,Math.min(5,Math.floor((oldX-left)/laneWidth)));
    const x = left + (column+.5)*laneWidth;
    const key = x + ':' + side;
    const rank = count.get(key) || 0;
    count.set(key, rank+1);
    const inset = diameter/2 + 3 + rank*58;
    const y = side === 'top' ? top+inset : bottom-inset;
    Object.assign(piece.style, {left:`${100*x/W}%`,top:`${100*y/H}%`,width:`${100*diameter/W}%`});
  }
}

const status = document.querySelector('#lab-status');
try {
  const response = await fetch('/NARDINO-BG/backgammon-board.html', {credentials:'omit'});
  if (!response.ok) throw new Error('Board source unavailable');

  // Read the production artwork and initial layout, never execute its game scripts.
  const source = document.createElement('template');
  source.innerHTML = await response.text();
  const templateBoard = source.content.querySelector('#board');
  const artStyles = [...source.content.querySelectorAll('style')].filter(
    node => node.textContent.includes('--board-art:url(') || node.textContent.includes('--board-key-burgundy:')
  );
  if (!artStyles.length || !templateBoard?.querySelector('.checker')) throw new Error('Board layout unavailable');

  const board = document.createElement('div');
  board.id = 'board';
  board.setAttribute('role', 'img');
  board.setAttribute('aria-label', 'Nardino backgammon board with the starting checker positions');
  board.append(drawField());
  const show = '.board-rails,#pieces,.lotus,.rail-well,.tray-well';
  for (const child of templateBoard.children) {
    if (!child.matches(show)) continue;
    const copy = child.cloneNode(true);
    copy.setAttribute('aria-hidden', 'true');
    if (copy.id === 'pieces') fitCheckers(copy);
    board.append(copy);
  }
  const layout = document.querySelector('#lab-layout');
  for (const {textContent} of artStyles) {
    const style = document.createElement('style');
    style.textContent = textContent;
    layout.before(style);
  }
  status.replaceWith(board);
} catch (error) {
  status.textContent = 'The board could not load. Reload this page to try again.';
  console.error(error);
}
