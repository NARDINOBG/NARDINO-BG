import {mountMenuOrbit,orbitLogoEdge} from './menu-orbit-dice.mjs?v=reading-calm-774';

// Find a clean rectangle without moving existing cards or shrinking the dice.
export function findDiceArena(view, boxes, edge){
 const {left,top,right,bottom}=view;
 const ob=boxes.map(b=>({left:Math.max(left,b.left-.5),right:Math.min(right,b.right+.5),
  top:Math.max(top,b.top-.5),bottom:Math.min(bottom,b.bottom+.5)}))
  .filter(b=>b.left<b.right&&b.top<b.bottom);
 const xs=[...new Set([left,right,...ob.flatMap(b=>[b.left,b.right])])].sort((a,b)=>a-b);
 let best=null;
 for(let i=0;i<xs.length;i++)for(let j=i+1;j<xs.length;j++){
  const a=xs[i],b=xs[j],w=b-a;
  if(w<edge*1.9)continue;
  let y=top;
  const strips=ob.filter(r=>r.left<b&&r.right>a).sort((a,b)=>a.top-b.top);
  for(const r of [...strips,{top:bottom,bottom}]){
   const h=r.top-y,score=w*h;
   if(h>=edge*1.9&&Math.max(w,h)>=edge*3.25&&(!best||score>best.score))best={left:a,top:y,width:w,height:h,score};
   y=Math.max(y,r.bottom);
  }
 }
 return best;
}

// Reading pages use one fixed arena across document scroll. A changing card may
// temporarily cover that arena; never jump the pair to a far-away rectangle.
export function readingDiceArena(view,boxes,edge,prior){
 if(!prior)return findDiceArena(view,boxes,edge);
 const bounds={left:Math.max(view.left,prior.left),top:Math.max(view.top,prior.top),right:Math.min(view.right,prior.left+prior.width),bottom:Math.min(view.bottom,prior.top+prior.height)};
 if(bounds.right-bounds.left<prior.width-.5||bounds.bottom-bounds.top<prior.height-.5)return null;
 const overlaps=boxes.some(b=>b.left-.5<bounds.right&&b.right+.5>bounds.left&&b.top-.5<bounds.bottom&&b.bottom+.5>bounds.top);
 return overlaps?null:prior;
}
const root=document.documentElement,body=document.body,main=body?.querySelector(':scope > main');
const reading=root.classList.contains('nd-reading-page');
const friendsLane=main?.querySelector('.nd-friends-orbit-lane');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
if(main&&body.classList.contains('nd-board-page')&&(friendsLane||window.top===window.self)){
 const slot=document.createElement('span'), gauge=document.createElement('span');
 slot.hidden=true;
 slot.setAttribute('aria-hidden','true');
 const fixed='position:fixed;visibility:hidden;pointer-events:none;';
 gauge.style.cssText=fixed+'inset:0;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);';
 body.append(gauge,slot);
 let raf=0,mounted=false,key='',readingArena=null,readingViewport='';
 const hide=()=>{if(!slot.hidden){slot.hidden=true;if(mounted)document.dispatchEvent(new Event('nardino-orbit-obstacles'));}};
 const visible=el=>{
  const r=el.getBoundingClientRect(),s=getComputedStyle(el);
  return r.width>1&&r.height>1&&s.visibility==='visible'?r:null;
 };
 const measure=()=>{
  raf=0;
  const viewport=window.visualViewport, x=viewport?.offsetLeft||0,y=viewport?.offsetTop||0;
  const brand=main.querySelector('nardino-logo'), b=brand&&(friendsLane?brand.getBoundingClientRect():visible(brand));
  const denied=root.matches('[data-access="pending"],[data-access="error"]')||
   (main.matches('.portal-page')&&root.dataset.nardinoAccess&&root.dataset.nardinoAccess!=='granted');
  const blocked=body.matches('[data-account-loading]')||denied||!b||b.width<2||reduce.matches||
   !!document.querySelector('dialog[open],[aria-modal="true"]:not([hidden])')||
   !!document.activeElement?.matches('input,select,textarea,[contenteditable="true"]');
  if(blocked){hide();return;}
  const size=orbitLogoEdge(undefined,b.width,b.height),die=brand.shadowRoot?.querySelector('.brand .dice')?.getBoundingClientRect();
  const edge=die?.width>size*.65&&die.width<size*1.35?die.width:size;
  if(edge<12){hide();return;}
  const pad=getComputedStyle(gauge),inset=k=>(parseFloat(pad[k])||0)+.5;
  const view={left:x+inset('paddingLeft'),top:y+inset('paddingTop'),
    right:x+(viewport?.width??innerWidth)-inset('paddingRight'),bottom:y+(viewport?.height??innerHeight)-inset('paddingBottom')};
  const inner=[...main.children].flatMap(el=>el.matches('nav,.portal-top,[data-game-header]')?[]:
   el.matches('#account,#portalPage')&&el.children.length?[...el.children]:[el]);
  const boxes=[b,...[...inner,...document.querySelectorAll('.nardino-toolbar,.nardino-toolbar-button,.portal-nav-controls,.site-back-button,.site-notification-bell')]
   .map(visible).filter(Boolean)];
  let a;
  if(friendsLane){
   const lane=friendsLane.getBoundingClientRect();
   const left=Math.max(view.left,lane.left),right=Math.min(view.right,lane.right);
   const top=Math.max(view.top,lane.top,b.bottom+2),bottom=Math.min(view.bottom,lane.bottom);
   // The Friends lane is reserved in the document: no form, tabs or list can use it.
   if(right-left>=edge*2.6&&bottom-top>=edge*1.55)a={left,top,width:right-left,height:bottom-top};
  }else if(reading){
   const vp=Math.round(view.right-view.left)+':'+(innerWidth>innerHeight?'landscape':'portrait');
   if(readingViewport!==vp){readingViewport=vp;readingArena=null;}
   a=readingDiceArena(view,boxes,edge,readingArena);if(a&&!readingArena)readingArena=a;
  }else a=findDiceArena(view,boxes,edge);
  if(!a){hide();return;}
  const next=[a.left,a.top,a.width,a.height].map(v=>v.toFixed(2)).join(':');
  const moved=next!==key;if(moved){key=next;slot.style.cssText=fixed+'left:'+a.left+'px;top:'+a.top+'px;width:'+a.width+'px;height:'+a.height+'px';}
  const wasHidden=slot.hidden;slot.hidden=false;
  if(!mounted){mounted=true;mountMenuOrbit([{slot,section:main,isMain:false}],{bounded:true,calm:reading});}else if(moved||wasHidden)document.dispatchEvent(new Event("nardino-orbit-obstacles"));
 };
 const queue=()=>{if(!raf)raf=requestAnimationFrame(measure);};
 const watch=new MutationObserver(queue);
 document.addEventListener('close',queue,true);
 const dialogWatch=new MutationObserver(changes=>{if(changes.some(({target})=>target.matches?.('dialog,[aria-modal]')))queue();});
 dialogWatch.observe(body,{subtree:true,attributes:true,attributeFilter:['open','aria-modal']});
 watch.observe(main,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','class','style','open','aria-expanded']});
 watch.observe(root,{attributes:true,attributeFilter:['data-access','data-nardino-access']});
 watch.observe(body,{childList:true,attributes:true,attributeFilter:['data-account-loading']});
 const observer=new ResizeObserver(queue);observer.observe(main);
 for(const e of ['resize','scroll','pageshow','focusin','focusout'])window.addEventListener(e,queue,{passive:true,capture:true});
 window.visualViewport?.addEventListener('resize',queue,{passive:true});
 reduce.addEventListener?.('change',queue); queue();
}