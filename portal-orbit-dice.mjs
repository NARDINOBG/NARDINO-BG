import {mountMenuOrbit,orbitLogoEdge} from './menu-orbit-dice.mjs?v=history-edges-784';

// Find a clean rectangle without moving existing cards or shrinking the dice.
export function findDiceArena(view, boxes, edge, minimum=1.9, stretch=3.25){
 const {left,top,right,bottom}=view;
 const ob=boxes.map(b=>({left:Math.max(left,b.left-.5),right:Math.min(right,b.right+.5),
  top:Math.max(top,b.top-.5),bottom:Math.min(bottom,b.bottom+.5)}))
  .filter(b=>b.left<b.right&&b.top<b.bottom);
 const xs=[...new Set([left,right,...ob.flatMap(b=>[b.left,b.right])])].sort((a,b)=>a-b);
 let best=null;
 for(let i=0;i<xs.length;i++)for(let j=i+1;j<xs.length;j++){
  const a=xs[i],b=xs[j],w=b-a;
  if(w<edge*minimum)continue;
  let y=top;
  const strips=ob.filter(r=>r.left<b&&r.right>a).sort((a,b)=>a.top-b.top);
  for(const r of [...strips,{top:bottom,bottom}]){
   const h=r.top-y,score=w*h;
   if(h>=edge*minimum&&Math.max(w,h)>=edge*stretch&&(!best||score>best.score))best={left:a,top:y,width:w,height:h,score};
   y=Math.max(y,r.bottom);
  }
 }
 return best;
}

const root=document.documentElement,body=document.body,main=body?.querySelector(':scope > main');
const reading=true; // Every portal uses the same document-anchored decoration.
const historyPage=!!main?.querySelector('#historyTitle');
const adminPage=body?.classList.contains('nd-admin');
const friendsLane=main?.querySelector('.nd-friends-orbit-lane');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
if(main&&(body.classList.contains('nd-board-page')||adminPage)&&(friendsLane||window.top===window.self)){
 const slot=document.createElement('span'), gauge=document.createElement('span');
 slot.hidden=true;
 slot.setAttribute('aria-hidden','true');
 const fixed='position:fixed;visibility:hidden;pointer-events:none;';
 gauge.style.cssText=fixed+'inset:0;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);';
 body.append(gauge,slot);
 let raf=0,mounted=false,key='',boxKey='',readingHeight=0,readingViewport='',readingBoxes=[],readingSeed=null;
 const hide=()=>{if(!slot.hidden){slot.hidden=true;if(mounted)document.dispatchEvent(new Event('nardino-orbit-obstacles'));}};
 const visible=el=>{
  const r=el.getBoundingClientRect(),s=getComputedStyle(el);
  return r.width>1&&r.height>1&&s.visibility==='visible'?r:null;
 };
 const measure=()=>{
  raf=0;
  const viewport=window.visualViewport, x=viewport?.offsetLeft||0,y=viewport?.offsetTop||0;
  const brand=main.querySelector('nardino-logo')||body.querySelector(':scope > nardino-logo.nd-portal-logo'), b=brand&&visible(brand);
  const denied=root.matches('[data-access="pending"],[data-access="error"]')||
   (main.matches('.portal-page')&&root.dataset.nardinoAccess&&root.dataset.nardinoAccess!=='granted');
  const blocked=body.matches('[data-account-loading]')||denied||!b||b.width<2||reduce.matches||
   (historyPage&&main.querySelector('#bgAccountProgress')?.dataset.historyReady!=='true')||
   (adminPage&&(!main.querySelector('.admin-tabs-host .admin-actions')||!main.querySelector('.admin-panel-host')?.firstElementChild))||
   !!document.querySelector('dialog[open],[aria-modal="true"]:not([hidden])');
  if(blocked){hide();return;}
  const size=orbitLogoEdge(undefined,b.width,b.height),die=brand.shadowRoot?.querySelector('.brand .dice')?.getBoundingClientRect();
  const edge=die?.width>size*.65&&die.width<size*1.35?die.width:size;
  if(edge<12){hide();return;}
  const pad=getComputedStyle(gauge),inset=k=>(parseFloat(pad[k])||0)+.5;
  const view={left:x+inset('paddingLeft'),top:y+inset('paddingTop'),
    right:x+(viewport?.width??innerWidth)-inset('paddingRight'),bottom:y+(viewport?.height??innerHeight)-inset('paddingBottom')};
  const inner=[...main.children].flatMap(el=>el.matches('nav,.portal-top,[data-game-header],.nd-friends-orbit-lane,.nd-friend-visually-hidden')?[]:
   el.matches(reading?'#account,#portalPage,#newsPage,#legal':'#account,#portalPage')&&el.children.length?[...el.children]:[el]);
  const historyRects=el=>{
   const r=visible(el);if(!r)return [];
   // A transparent toolbar/row is not a wall. Only its actual controls are.
   if(el.matches('.nardino-toolbar,.portal-nav-controls'))return [...el.querySelectorAll('button,a,select')].flatMap(historyRects);
   if(!el.matches('h1,h2,h3,h4,p,li,summary,th,td,a:not(.bg-button)'))return [r];
   // Use the actual text runs, including the blue archive links, rather than
   // the containing list item or a wide inline-block anchor's invisible box.
   const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),rects=[];let textNode;
   while((textNode=walker.nextNode())){
    if(!textNode.textContent.trim()||!visible(textNode.parentElement))continue;
    const range=document.createRange();range.selectNodeContents(textNode);
    for(const q of range.getClientRects())if(q.width>1&&q.height>1)rects.push({left:q.left-2,right:q.right+2,top:q.top-2,bottom:q.bottom+2});
   }
   return rects;
  };
  const readingRect=el=>{
   const r=visible(el);if(!reading||!r||!el.matches('h1,h2,h3,p')||el.children.length)return r;
   const range=document.createRange();range.selectNodeContents(el);const text=range.getBoundingClientRect();return text.width>1&&text.height>1?text:r;
  };
  const friendPanels=friendsLane?[...main.querySelectorAll('.nd-friend-nav,.nd-friend-lookup,.nd-friend-heading,.nd-friend-scroll,.nd-friend-requests,.nd-friend-search-result')]:inner.flatMap(el=>el.id==='bgAccountProgress'?[...el.querySelectorAll('p,h2,h3,h4,summary,li,th,td,button,a')]:[el]);
  const rawBoxes=[...friendPanels,...document.querySelectorAll('.nardino-toolbar,.nardino-toolbar-button,.portal-nav-controls,.site-back-button,.site-notification-bell')].flatMap(el=>historyPage?historyRects(el):[readingRect(el)]).filter(Boolean);
  const unique=new Map(rawBoxes.map(r=>[[r.left,r.top,r.right,r.bottom].map(v=>v.toFixed(2)).join(':'),r]));
  const boxes=[b,...unique.values()];
  let a;
  if(friendsLane&&!reading){
   const lane=friendsLane.getBoundingClientRect();
   const left=Math.max(view.left,lane.left),right=Math.min(view.right,lane.right);
   const top=Math.max(view.top,lane.top,b.bottom+2),bottom=Math.min(view.bottom,lane.bottom);
   // The Friends lane is reserved in the document: no form, tabs or list can use it.
   if(right-left>=edge*2.6&&bottom-top>=edge*1.55)a={left,top,width:right-left,height:bottom-top};
  }else if(reading){
   // The decorative field belongs to the document's opening image, just like
   // its logo. Scroll the field offscreen; do not keep selecting viewport lanes.
   const vp=Math.round(view.right-view.left)+':'+(innerWidth>innerHeight?'landscape':'portrait');
   if(readingViewport!==vp||!readingHeight){readingViewport=vp;readingHeight=view.bottom-view.top;}
   const top=view.top-(window.scrollY||0);
   // Administration's decorative field ends above the normal-flow menu host.
   // The sticky tabs can scroll independently but never extend the dice field.
   const adminTop=adminPage?main.querySelector('#portalPage')?.getBoundingClientRect().top:undefined;
   const world={left:view.left,top,right:view.right,bottom:Math.min(top+readingHeight,Number.isFinite(adminTop)?adminTop-2:Infinity)};
   readingBoxes=boxes.slice(1).filter(r=>r.right>world.left&&r.left<world.right&&r.bottom>world.top&&r.top<world.bottom);
   readingSeed=findDiceArena(world,boxes,edge);
   if(adminPage){
    const divider=(world.left+world.right)/2;
    const left=findDiceArena({...world,right:divider},boxes,edge,1.65,1.65),right=findDiceArena({...world,left:divider},boxes,edge,1.65,1.65);
    if(left&&right)readingSeed={positions:[{x:left.left+left.width/2,y:left.top+left.height/2},{x:right.left+right.width/2,y:right.top+right.height/2}]};
   }
   if(!readingSeed){
    const one=findDiceArena(world,boxes,edge,1.65,1.65);
    if(one){const x=one.left+one.width/2,y=one.top+one.height/2,margin=edge*.92;
     const other=findDiceArena(world,[...boxes,{left:x-margin,right:x+margin,top:y-margin,bottom:y+margin}],edge,1.65,1.65);
     if(other)readingSeed={positions:[{x,y},{x:other.left+other.width/2,y:other.top+other.height/2}]};
    }
   }
   if(!readingSeed||world.bottom<=view.top){hide();return;}
   a={left:world.left,top:world.top,width:world.right-world.left,height:world.bottom-world.top};
  }else a=findDiceArena(view,boxes,edge);
  if(!a){hide();return;}
  const next=[a.left,a.top,a.width,a.height].map(v=>v.toFixed(2)).join(':');
  const moved=next!==key;if(moved){key=next;slot.style.cssText=fixed+'left:'+a.left+'px;top:'+a.top+'px;width:'+a.width+'px;height:'+a.height+'px';}
  const nextBoxes=readingBoxes.map(r=>[r.left,r.top,r.right,r.bottom].map(v=>Math.round(v*2)/2).join(':')).join('|');const changedBoxes=nextBoxes!==boxKey;boxKey=nextBoxes;
  const wasHidden=slot.hidden;slot.hidden=false;
  if(!mounted){mounted=true;mountMenuOrbit([{slot,section:main,isMain:false}],{bounded:true,calm:reading,documentAnchored:reading,portalObstacles:reading?()=>readingBoxes:null,portalSeed:reading?()=>readingSeed:null,strictPortalText:historyPage});}else if(moved||wasHidden||changedBoxes)document.dispatchEvent(new Event("nardino-orbit-obstacles"));
 };
 const queue=()=>{if(!raf)raf=requestAnimationFrame(measure);};
 const watch=new MutationObserver(queue);
 document.addEventListener('close',queue,true);
 const dialogWatch=new MutationObserver(changes=>{if(changes.some(({target})=>target.matches?.('dialog,[aria-modal]')))queue();});
 dialogWatch.observe(body,{subtree:true,attributes:true,attributeFilter:['open','aria-modal']});
 watch.observe(main,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','class','style','open','aria-expanded','data-history-ready']});
 watch.observe(root,{attributes:true,attributeFilter:['data-access','data-nardino-access']});
 watch.observe(body,{childList:true,attributes:true,attributeFilter:['data-account-loading']});
 const observer=new ResizeObserver(queue);observer.observe(main);
 for(const e of ['resize','scroll','pageshow','focusin','focusout'])window.addEventListener(e,queue,{passive:true,capture:true});
 window.visualViewport?.addEventListener('resize',queue,{passive:true});
 reduce.addEventListener?.('change',queue); queue();
}