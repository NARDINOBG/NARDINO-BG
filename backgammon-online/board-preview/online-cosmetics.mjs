// Opt-in local look for the approved online renderer. No game model dependencies.
const boardLooks={
 original:{en:'Felt',fa:'جیر',family:'modern',colors:['#0a1b39','#05132e','#091934','#b3935b','#a58149','#650e17','#41040b','#641a20','#460911','#603121','#e0ab62','#82482b','#101b31']},
 leather:{en:'Leather',fa:'چرم',family:'modern',colors:['#614834','#3c2b20','#503a2a','#ead6ac','#c1a47a','#8a6343','#573d29','#6a4b34','#2d2118','#533925','#d3b185','#98704b','#493426']},
 stone:{en:'Black Stone',fa:'سنگ مشکی',family:'modern',colors:['#34373a','#222427','#2d3033','#d3d6d8','#a6aaad','#676b6e','#434649','#505457','#212325','#414447','#c4c7ca','#767b7f','#303336']},
 walnut:{en:'Walnut',fa:'گردو',family:'iranian',colors:['#614735','#3f271c','#503728','#dfbb83','#bd8e54','#874c33','#582a1d','#7a4831','#3c2017','#57331f','#c49051','#6a4428','#2c201c']},
 beech:{en:'Beech',fa:'راش',family:'iranian',colors:['#c69766','#93714c','#bc905d','#efd6aa','#d4af78','#886346','#573b30','#a17145','#654025','#745132','#e1ae70','#8d5a33','#473124']},
 inlay:{en:'Inlaid Wood',fa:'چوب معرق',family:'iranian',colors:['#624339','#432820','#573730','#edce93','#bb9862','#574669','#302440','#704538','#382019','#513021','#c59b5a','#6b432b','#292034']}
};
Object.assign(boardLooks.walnut,{colors:['#a67542','#6c462b','#8a5c37','#f3cd8c','#ce9e60','#8d5b33','#6c462a','#936033','#51301d','#794925','#b57d46','#6e4224','#684529']});
Object.assign(boardLooks.beech,{colors:['#885435','#492a1c','#70432a','#ddb07b','#b58050','#74482f','#50301f','#79462a','#44261a','#663b24','#ab7249','#74472f','#613d2a']});
Object.assign(boardLooks.inlay,{colors:['#524235','#2d231c','#413327','#e7bc78','#b98d50','#70573f','#423226','#594737','#281c15','#4c3629','#916849','#694b37','#3c2e23']});

const diceLooks={
 classic:{en:'Ivory White',fa:'سفید استخوانی',colors:['#f9f0dc','#bcae92','#242320'],one:'#a81727'},
 green:{en:'Emerald Glass',fa:'شیشهٔ زمردی',material:'emerald',colors:['#10c784','#05291d','#f1fff6']},
 gold:{en:'Nardino Gold',fa:'طلایی ناردینو',colors:['#ffe094','#a26b28','#24160a']},
 purple:{en:'Amethyst Glass',fa:'شیشهٔ بنفش',material:'amethyst',colors:['#8650df','#220c55','#fbf4ff']},
 red:{en:'Ruby Glass',fa:'شیشهٔ یاقوتی',material:'ruby',colors:['#cf123b','#390711','#fff8ed'],one:'#161414'},
 onyx:{en:'Black',fa:'مشکی',colors:['#454858','#14151a','#fff'],one:'#ed4350'}
};
function flatAchaemenidLotus(x,y,scale,color){
 const rosette=Array.from({length:8},(_,i)=>'<g transform="rotate('+(i*45)+')">'+
  '<path d="M0 -11.7C1.02 -9.85 2.22 -9 2.68 -7.67Q1.25 -7.22 0 -5.96Q-1.25 -7.22-2.68 -7.67C-2.22 -9-1.02 -9.85 0 -11.7Z"/>'+
  '<path transform="rotate(22.5)" d="M0 -6.35C.58 -5.13 1.18 -4.88 1.18 -4.08Q1.18 -3.02 0 -3.02Q-1.18 -3.02-1.18 -4.08C-1.18 -4.88-.58 -5.13 0 -6.35Z"/></g>').join('');
 return '<g class="lab-flat-achaemenid-lotus" transform="translate('+x+' '+y+') scale('+scale+')" fill="'+color+'">'+'<circle r="2.44"/>'+rosette+'</g>';
}
function flatInlayMedallion(x,y,scale,color){
 const center='<circle r="4.55" fill="none" stroke="'+color+'" stroke-width=".39"/><circle r="3.89" fill="none" stroke="'+color+'" stroke-width=".36" stroke-dasharray=".26 .38"/>'+
 '<path d="M-2.57 0Q0 -2.6 2.57 0Q0 2.6-2.57 0Z M-.58 0L0 -.55.58 0 0 .55Z" fill="none" stroke="'+color+'" stroke-width=".31"/>';
 const arm='<path d="M0 -4.9C-.2 -6.45-3.55 -6.4-2.8 -8.36C-2.28 -9.64-.78 -8.69-1.35 -7.85C-1.55 -7.57-2.1 -7.6-2.04 -8.1M0 -4.9C.2 -6.45 3.55 -6.4 2.8 -8.36C2.28 -9.64 .78 -8.69 1.35 -7.85C1.55 -7.57 2.1 -7.6 2.04 -8.1M0 -6.35Q-1.76 -8.73 0 -10.5Q1.76 -8.73 0 -6.35M-3.02 -6.87Q-4.47 -7.87-3.56 -9.07M3.02 -6.87Q4.47 -7.87 3.56 -9.07" fill="none" stroke="'+color+'" stroke-width=".46" stroke-linecap="round" stroke-linejoin="round"/>'+
 '<path d="M-.75 -9.44Q0 -12.12.75 -9.44Q0 -10.12-.75 -9.44Z" fill="'+color+'"/>';
 return '<g class="lab-flat-inlay-medallion" transform="translate('+x+' '+y+') scale('+scale+')">'+center+Array.from({length:8},(_,i)=>'<g transform="rotate('+(i*45)+')">'+arm+'</g>').join('')+'</g>';
}
const pointCenters=[285,391.5,498,604,710.5,817,967,1073.5,1180,1286,1392.5,1499];
const modern=new Set(['original','leather','stone']);
const aliases={wood:'green',steel:'purple',cream:'purple'};
const svgNS='http://www.w3.org/2000/svg';

export function localLook(storage,quick){
 let board,dice;
 try {
  board=storage.getItem('nardino-preview-look:board');
  if(quick && !modern.has(board)) board=storage.getItem('nardino-preview-board:modern');
  dice=storage.getItem('nardino-preview-look:dice');
 }catch{return {dice:'classic'}}
 return {
  board:Object.hasOwn(boardLooks,board) && (!quick || modern.has(board)) ? board : null,
  dice:Object.hasOwn(aliases,dice) ? aliases[dice] : Object.hasOwn(diceLooks,dice) ? dice : 'classic'
 };
}

export function boardSkin(key){
 const look=boardLooks[key],m=look.family==='iranian';
 const [surface,shadow,mid,light,lightEnd,dark,darkEnd,rail,railEnd,,edge]=look.colors;
 const grad=(id,a,b)=>`<linearGradient id="online-${id}" x1="0" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
 const rect=(x,y,w,h,r,fill,stroke='none')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`;
 const points=pointCenters.map((x,i)=>[false,true].map(bottom=>{
  const fi=(i+Number(bottom))%2?'point-dark':'point-light';
  const base=bottom?791:112,tip=bottom?487:365;
  const sweep=bottom?0:1;
  const mouth=m?`M${x-52} ${base}L${x-40} ${base+(bottom?-12:12)}A40 40 0 0 ${sweep} ${x+40} ${base+(bottom?-12:12)}L${x+52} ${base}`:`M${x-52.75} ${base}H${x+52.75}`;
  return `<path d="${mouth}L${x} ${tip}Z" fill="url(#online-${fi})" stroke="${m?edge:shadow}" stroke-opacity="${m?.45:.26}"/>`;
 }).join('')).join('');
 const texture=Array.from({length:36},(_,i)=>{
  const y=106+i*20;
  return m?`<path d="M218 ${y}Q508 ${y+22-i%11} 886 ${y-8}T1554 ${y+3}" stroke-width="${i%3===0?3:1}"/>`:'';
 }).join('');
 const hinges=m?[117,786].map(y=>rect(871,y-12,42,24,4,edge,'#503521')+rect(888,y-14,8,28,2,'#e6bd7a','#503521')).join(''):'';
 const motif=key==='walnut' ? [551,1233].map(x=>flatAchaemenidLotus(x,452,3.4,edge)).join('')
    : key==='inlay' ? [551,1233].map(x=>flatInlayMedallion(x,452,4.5,edge)).join('')
  : key==='beech' ? [551,1233].map(x=>`<image x="${x-75}" y="411" width="150" height="79" opacity=".77" href="/NARDINO-BG/board-preview-art/faravahar-wood.webp?v=156"/>`).join('') : '';
 return '<defs>'+grad('field',surface,shadow)+grad('point-light',light,lightEnd)+grad('point-dark',dark,darkEnd)+grad('frame',rail,railEnd)+
 '<pattern id="online-grain" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 1h1M2 3h1" stroke="white" stroke-opacity=".055"/></pattern></defs>'+
 rect(225,92,1334,719,14,'url(#online-frame)',edge)+rect(232,109,639,684,4,'url(#online-field)',mid)+rect(913,109,639,684,4,'url(#online-field)',mid)+
 '<g fill="none" stroke="'+edge+'" opacity=".135">'+texture+'</g>'+points+
 rect(232,109,639,684,4,'url(#online-grain)')+rect(913,109,639,684,4,'url(#online-grain)')+
 rect(879,96,26,711,4,'url(#online-frame)',railEnd)+hinges+'<g opacity=".64">'+motif+'</g>';
}

export function applyLocalLook(doc,board,prefs){
 board.querySelector('[data-online-local-skin]')?.remove();
 delete board.dataset.onlineBoard;
 if(prefs.board && prefs.board!=='original'){
  const skin=doc.createElementNS(svgNS,'svg');
  skin.setAttribute('data-online-local-skin','');
  skin.setAttribute('viewBox','0 0 1846 852');
  skin.setAttribute('preserveAspectRatio','none');
  skin.setAttribute('aria-hidden','true');
  skin.setAttribute('focusable','false');
  skin.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:0';
  skin.innerHTML=boardSkin(prefs.board);
  board.prepend(skin);
  board.dataset.onlineBoard=prefs.board;
 }
 if(prefs.dice){
  const look=diceLooks[prefs.dice];
  const [bright,deep,pip]=look.colors;
  for(const [k,v] of Object.entries({bright,deep,pip,one:look.one||pip})) board.style.setProperty('--online-dice-'+k,v);
  board.dataset.onlineDice=prefs.dice;
  if(look.material)board.dataset.onlineGlass='true';else delete board.dataset.onlineGlass;
 }
}


function installAppearanceMenu(doc,board,storage,quick,fa){
 if(typeof HTMLDialogElement==='undefined'||typeof HTMLDialogElement.prototype.showModal!=='function')return;
 const l=(en,local)=>fa?local:en;
 const button=(label,cls)=>{const b=doc.createElement('button');b.type='button';b.className=cls;b.textContent=label;return b;};
 const css=doc.createElement('style');
 css.textContent=`
 #online-look-menu{position:absolute;z-index:12;left:max(4px,env(safe-area-inset-left));top:16%;width:44px;height:44px;font-size:21px}
 .online-look-panel{box-sizing:border-box;width:min(680px,calc(100vw - 24px));max-height:calc(100dvh - 16px);padding:12px;margin:auto;border:1px solid #ae8753;border-radius:12px;background:#261322;color:#fff0ca;text-align:center}
 .online-look-panel::backdrop{background:#12091650}
 .online-look-panel h2{margin:0 0 8px;font:750 18px system-ui}
 .online-look-panel fieldset{min-width:0;margin:0 0 10px;padding:5px 4px;border:0}
 .online-look-panel legend{font:700 13px system-ui}
 .online-look-options{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
 .online-look-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
 .online-look-button{min-height:42px;padding:3px 5px;border:1px solid #ae8753;border-radius:8px;background:#552636;color:#fff0ca;font:700 13px system-ui}
 .online-look-button[aria-pressed=true]{outline:2px solid #ffe6a4;outline-offset:-2px;color:#fff6d3}
 .online-look-swatch{display:block;margin:0 auto 3px;width:32px;height:16px;border:1px solid currentColor;border-radius:3px}
 @media(max-width:520px){.online-look-grid{grid-template-columns:1fr}}
 `;
 doc.head.append(css);
 const menu=button('☰','online-look-button');menu.id='online-look-menu';menu.setAttribute('aria-label',l('Game Settings','تنظیمات بازی'));
 const dialog=doc.createElement('dialog');dialog.className='online-look-panel';
 const title=doc.createElement('h2');title.id='online-look-title';
 dialog.setAttribute('aria-labelledby',title.id);
 let prefs=localLook(storage,quick);
 const content=doc.createElement('div');
 const returnButton=button(l('Return','بازگشت'),'online-look-button');
 function showSettings(){
  title.textContent=l('Game Settings','تنظیمات بازی');content.className='';
  const appearance=button(l('Board & Dice','تخته و تاس'),'online-look-button');
  appearance.onclick=()=>{showAppearance();content.querySelector('button')?.focus();};
  content.replaceChildren(appearance);returnButton.onclick=()=>dialog.close();
 }
 function showAppearance(){
  title.textContent=l('Board & Dice','تخته و تاس');content.className='online-look-grid';content.replaceChildren();
  for(const [kind,looks,en,local] of [['board',boardLooks,'Boards','تخته‌ها'],['dice',diceLooks,'Dice','تاس‌ها']]){
   const group=doc.createElement('fieldset'),legend=doc.createElement('legend'),row=doc.createElement('div');
   legend.textContent=l(en,local);row.className='online-look-options';
   for(const [id,look] of Object.entries(looks)){
    if(kind==='board'&&quick&&look.family!=='modern')continue;
    const b=button(l(look.en,look.fa),'online-look-button');b.dataset.look=id;
    const tile=doc.createElement('span');tile.className='online-look-swatch';tile.setAttribute('aria-hidden','true');
    const colors=look.colors;tile.style.background='linear-gradient(145deg,'+colors[0]+','+colors[kind==='board'?5:1]+')';b.prepend(tile);
    b.setAttribute('aria-pressed',String((prefs[kind]??'original')===id));
    b.onclick=()=>{
     prefs={...prefs,[kind]:id};applyLocalLook(doc,board,prefs);
     try{storage.setItem('nardino-preview-look:'+kind,id);if(kind==='board')storage.setItem('nardino-preview-board:'+look.family,id);}catch{}
     for(const option of row.children)option.setAttribute('aria-pressed',String(option.dataset.look===id));
    };row.append(b);
   }
   group.append(legend,row);content.append(group);
  }
  returnButton.onclick=()=>{showSettings();content.querySelector('button')?.focus();};
 }
 dialog.append(title,content,returnButton);doc.body.append(dialog);board.append(menu);
 menu.onclick=()=>{showSettings();dialog.showModal();content.querySelector('button')?.focus();};
 dialog.addEventListener('close',()=>menu.focus());
}

const query=typeof location==='undefined'?null:new URLSearchParams(location.search);
if(query?.get('online')==='1' && query.get('appearance')==='1'){
 try{
  const board=document.getElementById('board');
  if(board){const quick=query.get('quick')==='1';applyLocalLook(document,board,localLook(window.localStorage,quick));
   installAppearanceMenu(document,board,window.localStorage,quick,query.get('lang')==='fa');}
 }catch{/* The game still loads if client storage or optional art is unavailable. */}
}
