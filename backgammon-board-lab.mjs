// Coordinates use the original 1846 × 852 artwork. The rails and center bar are untouched.
const W = 1846, H = 852, top = 93, bottom = 803;
const fields = [[229,871],[912,1554]];
const laneWidth = (fields[0][1] - fields[0][0]) / 6;
const diameter = laneWidth * .94;
const pointLength = (bottom - top) * .382;
const stackStep = 62;
// Anchor the circle's edge, not a fixed center offset, after vertical resizing.
function pointY(lower, rank) {
  const anchor = lower ? bottom - rank * stackStep : top + rank * stackStep;
  return `calc(${100 * anchor / H}% ${lower ? '-' : '+'} var(--checker-size) / 2)`;
}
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


const status = document.querySelector('#lab-status');
try {
  const root = '/NARDINO-BG/';
  const response = await fetch(root+'backgammon-board.html', {credentials:'omit'});
  if (!response.ok) throw new Error('Board source unavailable');
  // Import the real board's layout and styles without executing its portal/auth scripts.
  const source = document.createElement('template');
  source.innerHTML = await response.text();
  const templateBoard = source.content.querySelector('#board');
  const main = templateBoard?.closest('main');
  if (!main?.querySelector('#daily-level')) throw new Error('Board layout unavailable');
  const layout = document.querySelector('#lab-layout');
  const sheets = new Set(['board-rails.css','match-result.css','level-shield.css','checker-layout.css','backgammon-landscape.css','turn-cue.css']);
  for (const style of source.content.querySelectorAll('style,link[rel=stylesheet]')) {
    if(style.tagName==='STYLE' || sheets.has(new URL(style.getAttribute('href'),document.baseURI).pathname.split('/').pop())){
      layout.before(style.cloneNode(true));
    }
  }
  const boardPage = main.cloneNode(true);
  boardPage.querySelectorAll('script,[id^=daily-auth],#daily-sign-in').forEach(node=>node.remove());
  boardPage.querySelectorAll('[data-daily-level]').forEach(button=>button.disabled=false);
  const board = boardPage.querySelector('#board');
  board.dataset.profileName='Player';
  board.previewGeometry = Object.freeze({top,bottom,laneWidth,diameter,pointLength,stackStep,inset:diameter/2+3,pointY,
    centers:fields.flatMap(([left])=>Array.from({length:6},(_,i)=>left+(i+.5)*laneWidth))});
  board.style.setProperty('--checker-size', (diameter/W*100)+'cqw');
  board.prepend(drawField());
  const avatar=document.createElement('img');
  avatar.alt='';avatar.src=root+'backgammon-play/preview-player.svg?v=4';
  board.querySelector('#profile-left').append(avatar);
  const rotate=source.content.querySelector('.board-rotate-guide')?.cloneNode(true);
  if(rotate)document.body.prepend(rotate);
  document.querySelector('main').replaceWith(boardPage);
  await import(root+'backgammon-play/game-v16.js?v=board-preview6');
} catch (error) {
  status.textContent = 'The board could not load. Reload this page to try again.';
  if(!status.isConnected)document.querySelector('main')?.replaceChildren(status);
  console.error(error);
}
