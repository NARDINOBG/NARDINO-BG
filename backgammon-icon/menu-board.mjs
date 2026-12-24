// This presentation upgrade is only mounted by the main menu's Backgammon tile.
// Coordinates are in tabletop perspective; nothing here touches a real match.
const layout = [
 [19.2284,17.5,5.1,4.4,"gold"],
 [18.5805,20.9,5.1,4.4,"gold"],
 [17.9326,24.3,5.1,4.4,"gold"],
 [17.2847,27.7,5.1,4.4,"gold"],
 [16.6369,31.1,5.1,4.4,"gold"],
 [38.0753,17.6,5.1,4.4,"black"],
 [37.8986,21.0,5.1,4.4,"black"],
 [37.7167,24.5,5.1,4.4,"black"],
 [52.4132,17.5,5.1,4.4,"black"],
 [52.5682,20.9,5.1,4.4,"black"],
 [52.7232,24.3,5.1,4.4,"black"],
 [52.8782,27.7,5.1,4.4,"black"],
 [53.0332,31.1,5.1,4.4,"black"],
 [75.3404,17.5,5.1,4.4,"gold"],
 [76.0233,21.0,5.1,4.4,"gold"],
 [13.9549,43.3,5.7,5.0,"black"],
 [13.2499,47.0,5.7,5.0,"black"],
 [12.5448,50.7,5.7,5.0,"black"],
 [11.8398,54.4,5.7,5.0,"black"],
 [11.1347,58.1,5.7,5.0,"black"],
 [36.0395,50.7,5.7,5.0,"gold"],
 [35.8472,54.4,5.7,5.0,"gold"],
 [35.6549,58.1,5.7,5.0,"gold"],
 [53.303,43.3,5.7,5.0,"gold"],
 [53.4717,47.0,5.7,5.0,"gold"],
 [53.6404,50.7,5.7,5.0,"gold"],
 [53.809,54.4,5.7,5.0,"gold"],
 [53.9777,58.1,5.7,5.0,"gold"],
 [82.2986,54.4,5.7,5.0,"black"],
 [83.0206,58.1,5.7,5.0,"black"]
];
const art = Object.fromEntries(['surface','checker-gold','checker-black'].map(
 key=>[key,new URL('menu-'+key+'.svg?v=board-polish-313',import.meta.url).href]
));
async function decoded(doc,src){
 const image=doc.createElement('img');
 image.alt='';image.draggable=false;image.src=src;
 if(typeof image.decode==='function')await image.decode();
 else if(!image.complete)await new Promise((yes,no)=>{image.onload=yes;image.onerror=no;});
 if(!image.naturalWidth)throw Error('Board art did not load');
 return image;
}
export async function polishMenuBoard(doc, originalBoard){
 const main=originalBoard?.closest('main');
 const pieces=main?[...main.querySelectorAll('button.checker')]:[];
 if(!main || pieces.length!==layout.length || main.classList.contains('menu-board-polished'))return false;
 const [surface]=await Promise.all(Object.values(art).map(src=>decoded(doc,src)));
 if(!originalBoard.isConnected)return false;
 surface.className='menu-board-surface';
 surface.setAttribute('aria-hidden','true');
 surface.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;';
 const style=doc.createElement('style');
 style.textContent=`
   .menu-board-polished .checker-repair,.menu-board-polished .repair{display:none!important}
   .menu-board-polished .checker img{opacity:1}
   .menu-board-polished .checker:focus-visible{outline-offset:1px}
 `;
 doc.head.append(style);
 originalBoard.after(surface);
 pieces.forEach((piece,i)=>{
   const [l,t,w,h,color]=layout[i];
   Object.assign(piece.style,{left:l+'%',top:t+'%',width:w+'%',height:h+'%'});
   piece.dataset.checkerColor=color;
   piece.classList.add('relocated');
   piece.querySelector('img').src=art['checker-'+color];
 });
 main.classList.add('menu-board-polished');
 return true;
}
