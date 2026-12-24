
(() => {
if (new URLSearchParams(location.search).get("embed") === "1") document.documentElement.classList.add("embedded");

const stage=document.querySelector('main');
const status = document.querySelector('#motion-status');
const animationStyles = document.createElement('style');
document.head.appendChild(animationStyles);
let sequence = 0;

// Use CSS keyframes so playback also works where Web Animations is unavailable.
function animate(element, frames, options) {
  const name = 'nardino-motion-' + ++sequence;
  const keyframes = frames.map((frame, index) => {
    const percent = 100 * (frame.offset ?? index / (frames.length - 1));
    const rules = [`transform:${frame.transform ?? 'none'}`];
    if (frame.opacity !== undefined) rules.push(`opacity:${frame.opacity}`);
    if (frame.easing) rules.push(`animation-timing-function:${frame.easing}`);
    return `${percent}%{${rules.join(';')}}`;
  }).join('');
  const rule = document.createTextNode(`@keyframes ${name}{${keyframes}}`);
  animationStyles.appendChild(rule);
  const {duration, delay = 0, fill = 'none'} = options;
  let resolve;
  const finished = new Promise(done => { resolve = done; });
  const result = {finished, onfinish: null, oncancel: null, cancel};
  function cancel() {
    clearTimeout(timeout);
    if (element.style.animationName === name) element.style.animation = '';
    rule.remove();
    resolve();
    result.oncancel?.();
  }
  element.style.animation = `${name} ${duration}ms linear ${delay}ms 1 normal ${fill}`;
  const timeout = setTimeout(() => {
    resolve();
    result.onfinish?.();
    if (fill === 'none') cancel();
  }, duration + delay);
  return result;
}
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const audio=document.querySelector('#melody');
const music=document.querySelector('#sound');
audio.volume=.32;
music.addEventListener('click',async()=>{
 if(audio.paused){try{await audio.play();}catch{return;}}else audio.pause();
 music.setAttribute('aria-pressed',String(!audio.paused));
 music.textContent=audio.paused?'♪ پخش ملودی تار':'Ⅱ توقف ملودی';
});
for (const piece of document.querySelectorAll('.checker')) {
  piece.addEventListener('click', () => {
    if (piece.classList.contains('jumping')) return;
    const repair = piece.matches('.relocated') ? null : piece.previousElementSibling;
    const direction = parseFloat(piece.style.left) < 50 ? 1 : -1;
    piece.classList.add('jumping');
    if (repair?.classList.contains('checker-repair')) repair.classList.add('active');
    const poses = reduced.matches ? [
      { transform: 'none' }, { transform: 'translateY(-45%)' }, { transform: 'none' }
    ] : [
      { transform: 'none', offset: 0, easing: 'cubic-bezier(.16,.65,.31,1)' },
      { transform: `translate(16%,-209%) perspective(540px) rotateX(42deg) rotate(${26*direction}deg) scale(1.13)`, offset: .31, easing: 'ease-in-out' },
      { transform: `translate(3%,-235%) perspective(540px) rotateX(149deg) rotate(${124*direction}deg) scale(1.17)`, offset: .47, easing: 'ease-in' },
      { transform: `translate(-6%,-78%) perspective(540px) rotateX(309deg) rotate(${304*direction}deg)`, offset: .65, easing: 'ease-in' },
      { transform: `translateY(0) rotateX(360deg) rotate(${360*direction}deg)`, offset: .76, easing: 'ease-out' },
      { transform: `translateY(-24%) rotateX(376deg) rotate(${368*direction}deg)`, offset: .86, easing: 'ease-in' },
      { transform: `translateY(0) rotateX(360deg) rotate(${360*direction}deg)`, offset: 1 }
    ];
    const jump = animate(piece, poses, {duration: reduced.matches ? 220 : 990});
    const restore = () => {
      piece.classList.remove('jumping');
      repair?.classList.remove('active');
    };
    jump.onfinish = restore;
    jump.oncancel = restore;
  });
}


const sharedBrandDie = '../brand-laurel/die-spin.webp';
function mountMenuDie(button, cube) {
  if (!document.documentElement.classList.contains('embedded')) return;
  const art = new Image();
  art.alt = '';
  art.draggable = false;
  const still = document.createElement('canvas');
  still.setAttribute('aria-hidden', 'true');
  still.width = still.height = 160;
  [art, still].forEach(layer => Object.assign(layer.style, {
    position:'absolute', left:'50%', top:'50%', width:'calc(var(--die-size) * 1.6)',
    height:'calc(var(--die-size) * 1.6)', transform:'translate(-50%, -50%)',
    objectFit:'contain', pointerEvents:'none', opacity:'1', display:'none'
  }));
  button.append(art, still);
  const sync = () => {
    let frozen = false;
    if (reduced.matches) {
      const ctx = still.getContext('2d');
      if (ctx && art.naturalWidth && art.naturalHeight) {
        const scale = Math.min(160/art.naturalWidth, 160/art.naturalHeight);
        const w = art.naturalWidth*scale, h = art.naturalHeight*scale;
        ctx.clearRect(0,0,160,160);
        ctx.drawImage(art,(160-w)/2,(160-h)/2,w,h);
        frozen = true;
      }
    }
    art.style.display = reduced.matches ? 'none' : 'block';
    still.style.display = frozen ? 'block' : 'none';
    cube.style.visibility = (!reduced.matches || frozen) ? 'hidden' : '';
  };
  art.addEventListener('load', () => {
    button.dataset.brandDie = 'ready';
    sync();
    if (reduced.addEventListener) reduced.addEventListener('change', sync);
    else reduced.addListener?.(sync);
  }, {once:true});
  art.src = sharedBrandDie;
}

const buttons = [...document.querySelectorAll('.die')];
const sides = ['rotateY(0deg)','rotateY(180deg)','rotateY(90deg)','rotateY(-90deg)','rotateX(90deg)','rotateX(-90deg)'];
const faces = [1,6,2,5,3,4];
const pips = [[],[5],[1,9],[1,5,9],[1,3,7,9],[1,3,5,7,9],[1,3,4,6,7,9]];
const topFaces = ['', 'rotateX(90deg)', 'rotateZ(-90deg)', 'rotateX(0deg)', 'rotateX(180deg)', 'rotateZ(90deg)', 'rotateX(-90deg)'];
const transform = (x, y, scale = 1) => {
  const unit = stage.clientWidth / 100;
  return `translate(${x * unit}px,${y * unit}px) scale(${scale})`;
};
const yawPose = (value, yaw) => `rotateX(-37deg) rotateY(${yaw}deg) ${topFaces[value]}`;
const dice = buttons.map((button, index) => {
  const cube = button.querySelector('.cube');
  faces.forEach((value, faceIndex) => {
    const face = document.createElement('span');
    face.className = 'face';
    face.style.transform = `${sides[faceIndex]} translateZ(var(--depth))`;
    pips[value].forEach(position => {
      const pip = document.createElement('i');
      pip.className = 'pip';
      pip.style.gridArea = `${Math.ceil(position / 3)} / ${(position-1)%3+1}`;
      face.append(pip);
    });
    cube.append(face);
  });
  const shadow = button.previousElementSibling;
  shadow.classList.add('awake');
  shadow.previousElementSibling.classList.add('awake');
  const value = index ? 6 : 1;
  cube.style.transform = yawPose(value, index ? 19 : -22);
  mountMenuDie(button, cube);
  return {button,cube,shadow,x:0,y:0};
});

let left = false;
let rolling = false;
let queued = false;
async function roll(cross) {
  if (rolling) {
    if (cross) queued = true;
    return;
  }
  rolling = true;
  if (cross) left = !left;
  const duration = cross ? 2160 : 850;
  try {
    await Promise.all(dice.map(async (die, i) => {
      const direction = i ? 1 : -1;
      const {button,cube,shadow,x,y} = die;
      const nx = cross ? (left ? -31 : 0) + Math.random()*1.6-.8 : x;
      const ny = cross ? (left ? (i ? -2.1 : 1.9) : 0) + Math.random()*1.2-.6 : y;
      const value = 1 + Math.floor(Math.random()*6);
      const dest = yawPose(value, direction*(12+Math.random()*22));
      const ox = x+(nx-x)*.32+direction*4.1;
      const oy = y-23+direction*1.5;
      const flight = (offset, tx, ty, scale, easing) => ({offset, transform:transform(tx,ty,scale),easing});
      const poses = cross ? [
        flight(0,x,y,1,'cubic-bezier(.16,.72,.28,1)'),
        flight(.34,ox,oy,2.72,'ease-out'),
        flight(.46,ox-.5,oy-.8,2.95,'ease-in-out'),
        flight(.54,ox-1,oy-.8,2.95,'cubic-bezier(.56,0,.9,.63)'),
        flight(.78,nx,ny,1,'ease-out'),
        flight(.85,nx+direction*.6,ny-1.55,1.04,'ease-in'),
        flight(.93,nx+direction*.15,ny,1,'ease-out'),
        flight(1,nx,ny,1)
      ] : [
        flight(0,x,y,1,'ease-out'),flight(.36,x,y-1.4,1.025,'ease-in'),flight(.72,nx,ny,1,'ease-out'),flight(1,nx,ny,1)
      ];
      const spin = cross ? [
        {offset:0,transform:cube.style.transform},
        {offset:.32,transform:`rotateX(${224*direction}deg) rotateY(${194*direction}deg) rotateZ(46deg)`,easing:'ease-out'},
        {offset:.54,transform:`rotateX(${286*direction}deg) rotateY(${256*direction}deg) rotateZ(60deg)`,easing:'ease-in'},
        {offset:.79,transform:`rotateX(-59deg) rotateY(${54*direction}deg) ${topFaces[value]}`},
        {offset:1,transform:dest}
      ] : [
        {offset:0,transform:cube.style.transform},
        {offset:.40,transform:`rotateX(${129*direction}deg) rotateY(${94*direction}deg) rotateZ(63deg)`},
        {offset:.79,transform:`rotateX(-46deg) rotateY(${37*direction}deg) ${topFaces[value]}`},
        {offset:1,transform:dest}
      ];
      const timing = {duration, delay:i*47, fill:'both'};
      button.classList.remove('original');
      shadow.classList.remove('original');
      shadow.previousElementSibling.classList.remove('original');
      const move = animate(button, poses,timing);
      const turn = animate(cube, spin,timing);
      const shade = animate(shadow, [
        {transform:transform(x,y),opacity:.65},
        {offset:.49,transform:transform((x+nx)/2,(y+ny)/2,1.42),opacity:cross?.12:.4},
        {offset:.78,transform:transform(nx,ny),opacity:.8},
        {transform:transform(nx,ny),opacity:.65}
      ],timing);
      await move.finished;
      Object.assign(die,{x:nx,y:ny});
      button.style.transform = shadow.style.transform = transform(nx,ny);
      cube.style.transform = dest;
      button.setAttribute('aria-label', button.dataset.brandDie === 'ready' ? `پرتاب تاس ${i+1}` : `تاس ${i+1}، عدد ${value}، پرتاب`);
      for (const animation of [move,turn,shade]) animation.cancel();
    }));
  } finally {
    rolling = false;
    if (queued) {
      queued = false;
      void roll(true);
    }
  }
}
for (const button of buttons) button.addEventListener('click',()=>void roll(true));
document.querySelector('.dice-demo').addEventListener('click',()=>void roll(true));
function sizeDice() {
  const width = stage.clientWidth;
  stage.style.setProperty('--die-depth', `${width*.024}px`);
  stage.style.setProperty('--die-size', `${width*.048}px`);
  if (!rolling) for (const die of dice) {
    die.button.style.transform = die.shadow.style.transform = transform(die.x,die.y);
  }
}
sizeDice();
addEventListener('resize',sizeDice);
setTimeout(()=>{if (!document.hidden && !reduced.matches && !rolling && !left) void roll(false);},2400);
status.hidden = true;
setInterval(()=>{if (!document.hidden && !reduced.matches) void roll(false);},6500);

})();
