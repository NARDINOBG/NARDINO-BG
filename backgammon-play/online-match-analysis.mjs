import {archivedAnalysisTurns} from './archived-analysis-turns.mjs?v=746-iranian-analysis';
const el=id=>document.getElementById(id);
const opposite=s=>s==='w'?'b':'w';
const rows=[[13,14,15,16,17,18,19,20,21,22,23,24],[12,11,10,9,8,7,6,5,4,3,2,1]];
const dots=[[],[5],[1,9],[1,5,9],[1,3,7,9],[1,3,5,7,9],[1,3,4,6,7,9]];
const pipMarkup=face=>(dots[face]||[]).map(cell=>'<i style="grid-area:'+Math.ceil(cell/3)+'/'+((cell-1)%3+1)+'"></i>').join('');

/** Match only reads authorized archived positions. The CPU gameplay controller is never loaded. */
export function mountArchivedAnalysis(surface,state,onClose){
 const preview=surface?.previewGeometry,boardWidth=preview?.width,xs=preview?.centers;
 const panel=el('match-inspect'),box=el('inspect-analysis'),board=el('inspect-board');
 if(!xs||!panel||!box||!board)return ()=>{};
 const view=state.role==='b'?'b':'w',fa=!!state.fa;
 function positionPieces(position){
  const pieces=[],at=(side,x,y,n='')=>pieces.push('<span class="checker '+side+'" style="left:'+x/boardWidth*100+'%;top:'+(typeof y==='string'?y:y/852*100+'%')+';width:'+preview.diameter*(preview.checkerVisualScale||1)/boardWidth*100+'%">'+n+'</span>');
  rows.forEach((row,half)=>row.forEach((visual,i)=>{
   const point=view==='w'?visual:25-visual,n=position.points[point-1];
   for(let j=0;j<Math.min(5,Math.abs(n));j++)at(n>0?'w':'b',xs[i],preview.pointY?.(half,j)??(half?preview.bottom-preview.inset-j*preview.stackStep:preview.top+preview.inset+j*preview.stackStep),j===4&&Math.abs(n)>5?Math.abs(n):'');
  }));
  for(const side of ['w','b']){
   const near=side===view,bar=position[side==='w'?'barW':'barB'],off=position[side==='w'?'offW':'offB'];
   const step='min(var(--checker-size), '+(250/Math.max(1,bar-1)/852*100)+'cqh)';
   for(let j=0;j<bar;j++)at(side,preview.barX,'calc('+((near?505:376)/852*100)+'% + '+(near?j:-j)+' * '+step+')');
   if(off)pieces.push('<div class="tray-stack tray-'+(near?'bottom':'top')+'" aria-hidden="true">'+('<span class="tray-checker '+side+'"></span>').repeat(off)+'</div>');
  }
  return {pieces:pieces.join('')};
 }
function drawPreviewReviewDice(board,frame){
 if(!board.querySelector('.lab-review-art')){
  const art=el('board').previewReviewBackdrop?.();if(art)board.prepend(art);
 }
 board.dataset.previewReview='true';
 let layer=board.querySelector('.lab-review-dice');
 if(!layer){layer=document.createElement('div');layer.className='lab-review-dice';layer.setAttribute('aria-hidden','true');board.append(layer);}
 const faces=(frame.dice||[]).filter(face=>Number.isInteger(face)&&face>=1&&face<=6).slice(0,2);
 layer.hidden=faces.length===0;
 const side=frame.phase==='roll'?opposite(frame.turn):frame.turn;
 const x=frame.phase==='opening'?'50%':el('board').style.getPropertyValue(side===view?'--lab-dice-right':'--lab-dice-left')||(side===view?'68%':'28%');
 layer.style.setProperty('--review-dice-center',x);
 layer.innerHTML=faces.map(face=>'<span class="lab-review-die">'+pipMarkup(face)+'</span>').join('');
}
let previewAnalysis=null;
function stopPreviewAnalysis(){previewAnalysis?.worker?.terminate();previewAnalysis=null;}
function selectPreviewAnalysisGame(job,hand){
 job.hand=hand;job.chosen=null;job.turns=job.byHand.get(hand)??[];
 job.results=job.cache.get(hand)??new Map();job.loading=job.turns.length>0&&!job.cache.has(hand)&&!!job.worker;
 job.seq++;
 if(job.loading){
  job.offset=0;
  requestPreviewAnalysisBatch(job);
 }
 paintPreviewAnalysis(job);
}
function requestPreviewAnalysisBatch(job){
 const current=job.turns.slice(job.offset,job.offset+32);
 job.worker.postMessage({id:job.seq,type:'preview-analysis',traditional:job.traditional,turns:current.map(({before,played})=>({before,played}))});
}
function drawAnalysisArrows(board,moves=[],suggested=false){
 const analysisHeight=boardWidth*2/3,yMap=y=>y*analysisHeight/852;
 let layer=board.querySelector('.lab-analysis-map');
 const ns='http://www.w3.org/2000/svg';
 if(!layer){layer=document.createElementNS(ns,'svg');layer.classList.add('lab-analysis-map');
  layer.setAttribute('viewBox','0 0 '+boardWidth+' '+analysisHeight);layer.setAttribute('aria-hidden','true');board.append(layer);}
 layer.replaceChildren();
 const item=(kind,attributes,parent=layer)=>{
  const node=document.createElementNS(ns,kind);for(const [k,v] of Object.entries(attributes))node.setAttribute(k,v);parent.append(node);return node;};
 const ink=suggested?'#6df7ab':'#ffad55';
 const isActive=new Set(moves.flatMap(([a,b])=>[a,b]));
 const group=item('g',{'font-family':'system-ui, sans-serif','font-weight':800,'font-size':41,'text-anchor':'middle','dominant-baseline':'central'});
 rows.forEach((row,half)=>row.forEach((point,i)=>{
  const number=view==='w'?point:25-point;
  const x=xs[i],y=yMap(half?837:-8),active=isActive.has(number);
  item('text',{x,y,fill:active?ink:'#fff1cf',stroke:'#0b1526','stroke-width':4,'stroke-linejoin':'round','paint-order':'stroke'},group).textContent=number;
 }));
 const defs=item('defs',{}),marker=item('marker',{id:'lab-analysis-move-tip',viewBox:'0 0 12 12',refX:10,refY:6,markerWidth:2.6,markerHeight:2.6,orient:'auto'},defs);
 item('path',{d:'M0 0 L12 6 L0 12 L2 6 Z',fill:ink,stroke:'#08111c','stroke-width':1},marker);
 const coordinate=(point,i)=>{
  if(point===0)return [preview.barX,yMap(430+i*15)];
  if(point===25)return [preview.width*0.892,yMap(640+i*15)];
  const visual=view==='w'?point:25-point, half=visual<=12?1:0;
  return [xs[rows[half].indexOf(visual)],yMap(half?645-i*23:250+i*23)];
 };
 for(const [i,[from,to]] of moves.entries()){
  if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||from>24||to<1||to>25)continue;
  const [x1,y1]=coordinate(from,i),[x2,y2]=coordinate(to,i),sameHalf=(from<=12)===(to<=12);
  const d=sameHalf&&from>0&&to<25
   ?'M'+x1+' '+y1+' Q'+(x1+x2)/2+' '+(y1+yMap(from<=12?-65:65))+' '+x2+' '+y2
   :'M'+x1+' '+y1+' C'+x1+' '+(y1+y2)/2+' '+x2+' '+(y1+y2)/2+' '+x2+' '+y2;
  item('path',{d,fill:'none',stroke:'#050b14','stroke-opacity':.9,'stroke-width':21,'stroke-linecap':'round'});
  item('path',{d,fill:'none',stroke:ink,'stroke-width':11,'stroke-linecap':'round','marker-end':'url(#lab-analysis-move-tip)'});
  item('circle',{cx:x1,cy:y1,r:10,fill:'#08111c',stroke:ink,'stroke-width':5});
 }
}
function paintPreviewAnalysis(job){
 const {fa,turns,results}=job,box=el('inspect-analysis'),board=el('inspect-board');
 board.parentElement.querySelector('.lab-analysis-views')?.remove();
 const {handIds}=job,handRows=[];
 turns.forEach((turn,index)=>{if(turn.before.handNumber===job.hand)handRows.push({turn,index,result:results.get(index)});});
 const graph=handRows.filter(x=>Number.isFinite(x.result?.playedWin));
 const top=handRows.filter(x=>x.turn.before.turn===view&&x.result?.suggested&&x.result.bestWin-x.result.playedWin>=.02)
  .sort((a,b)=>(b.result.bestWin-b.result.playedWin)-(a.result.bestWin-a.result.playedWin)).slice(0,10);
 const pick=top.find(x=>x.index===job.chosen)??top[0];
 const fallback=graph.at(-1);
 const chosen=pick??fallback;
 if(chosen){
  const turn=chosen.turn;
  el('inspect-pieces').innerHTML=positionPieces(turn.played).pieces;
  drawPreviewReviewDice(board,turn.before);
  drawAnalysisArrows(board,pick?turn.moves:[]);
 }else{el('inspect-pieces').replaceChildren();const layer=board.querySelector('.lab-review-dice');if(layer)layer.hidden=true;board.querySelector('.lab-analysis-map')?.remove();}
 const make=(tag,value,cls)=>{const e=document.createElement(tag);if(value!=null)e.textContent=value;if(cls)e.className=cls;return e;};
 const p=n=>new Intl.NumberFormat(fa?'fa':'en',{style:'percent',maximumFractionDigits:0}).format(n);
 const toolbar=make('div',null,'lab-analysis-toolbar'), title=make('strong',fa?'شانس تخمینی بردِ دست':'Estimated game win chance');
 toolbar.append(title);
 if(handIds.length>1){
  const select=make('select');select.setAttribute('aria-label',fa?'دست':'Game');
  for(const id of handIds){const option=make('option',(fa?'دست ':'Game ')+id);option.value=String(id);select.append(option);}
  select.value=String(job.hand);select.onchange=()=>selectPreviewAnalysisGame(job,Number(select.value));
  toolbar.append(select);
 }
 box.replaceChildren(toolbar);
 if(job.traditional)box.append(make('small',fa?'حرکت‌ها طبق قوانین ایرانی‌اند؛ درصدها تخمینِ موتور فعلی هستند و هنوز مخصوص این سبک آموزش ندیده‌اند.':'Moves follow Iranian rules; probabilities are approximate estimates from the existing engine, not a model trained specifically for Iranian play.'));
 if(job.loading){box.append(make('p',fa?'در حال تحلیل این دست…':'Analysing this game…'));return;}
 if(!graph.length&&job.error){box.append(make('p',fa?'آنالیز در دسترس نیست.':'Analysis is unavailable.'));return;}
 if(!graph.length){box.append(make('p',fa?'برای این دست تخمین قابل نمایش نیست.':'No estimate is available for this game.'));return;}
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 260 54');svg.setAttribute('role','img');
 svg.setAttribute('aria-label',fa?'روند شانس بردِ شما پس از نوبت‌ها':'Your estimated win chance after each turn');
 const ns=svg.namespaceURI;
 const svgItem=(kind,attrs)=>{const n=document.createElementNS(ns,kind);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);svg.append(n);return n;};
 const x=i=>8+244*i/Math.max(1,handRows.length-1), vy=n=>48-42*n;
 const y=r=>vy(r.turn.before.turn===view?r.result.playedWin:1-r.result.playedWin);
 svgItem('path',{d:'M8 27H252',stroke:'#8b99b1','stroke-dasharray':'3 3','stroke-width':'1'});
 let drawing='',previous=-2;
 handRows.forEach((row,i)=>{if(Number.isFinite(row.result?.playedWin)){drawing+=(i===previous+1?'L':'M')+x(i)+' '+y(row)+' ';previous=i;}});
 svgItem('path',{d:drawing,fill:'none',stroke:'#ffad55','stroke-width':'2'});
 let recommended='',greenPrev=false;
 handRows.forEach((row,i)=>{
  if(row.turn.before.turn!==view)return;
  const value=row.result?.bestWin;
  if(!Number.isFinite(value)){greenPrev=false;return;}
  recommended+=(greenPrev?'L':'M')+x(i)+' '+vy(value)+' ';greenPrev=true;
 });
 svgItem('path',{d:recommended,fill:'none',stroke:'#6df7ab','stroke-width':'1.7','stroke-dasharray':'3 3'});
 for(const r of top){
  const i=handRows.indexOf(r),xx=x(i),yy=y(r),green=vy(r.result.bestWin);
  svgItem('line',{x1:xx,y1:yy,x2:xx,y2:green,stroke:'#bccde1','stroke-opacity':.6,'stroke-width':1});
  for(const [cy,color] of [[yy,'#ffad55'],[green,'#6df7ab']]){
   const c=svgItem('circle',{cx:xx,cy,r:r.index===pick?.index?3.5:2.6,fill:color,stroke:'#111c2e','stroke-width':1});
   c.style.cursor='pointer';c.addEventListener('click',()=>{job.chosen=r.index;paintPreviewAnalysis(job);});
  }
 }
 if(graph.length===1){const r=graph[0];svgItem('circle',{cx:x(handRows.indexOf(r)),cy:y(r),r:2,fill:'#ffad55'});}
 const legend=make('div',null,'lab-analysis-legend');
 legend.append(make('span',fa?'حرکت‌های واقعی':'Played','lab-analysis-played'),make('span',fa?'پیشنهاد برای همان تاس':'Suggested on the same roll','lab-analysis-suggested'));
 box.append(svg,legend,make('small',fa?'پیشنهاد هر نوبت از موقعیت واقعی همان نوبت حساب شده، نه از یک بازی فرضی.':'Each suggestion starts from that turn’s actual position, not from a separate hypothetical game.'));
 if(!pick){box.append(make('p',fa?'حرکت پیشنهادی با اختلاف معنادار پیدا نشد.':'No clearly stronger alternative was found.'));return;}
 const tabs=make('div',null,'lab-analysis-tabs');
 top.forEach((r,i)=>{const b=make('button',(fa?'نکتهٔ ':'Moment ')+(i+1));b.type='button';b.setAttribute('aria-pressed',String(r===pick));b.onclick=()=>{job.chosen=r.index;paintPreviewAnalysis(job);};tabs.append(b);});
 box.append(tabs);
 const {turn,result}=pick,points=new Intl.NumberFormat(fa?'fa':'en',{maximumFractionDigits:1}).format(100*(result.bestWin-result.playedWin));
 const point=n=>n===0?(fa?'بار':'Bar'):n===25?(fa?'خارج':'Off'):String(n);
 const sequence=steps=>steps.map(([from,to])=>point(from)+' → '+point(to)).join(' · ');
 const played=make('p',(fa?'حرکت شما: ':'Played: ')+sequence(turn.moves)+' ('+p(result.playedWin)+')');
 const better=make('p',(fa?'پیشنهاد: ':'Suggested: ')+sequence(result.suggested)+' ('+p(result.bestWin)+')');
 const after=result.suggestedPosition, mine=turn.played, mineIsW=view==='w';
 const sign=mineIsW?1:-1,ownOff=mineIsW?'offW':'offB',oppBar=mineIsW?'barB':'barW';
 const myHome=arr=>arr.slice(mineIsW?0:18,mineIsW?6:24).filter(n=>n*sign>=2).length;
 const blots=arr=>arr.filter(n=>n===sign).length;
 let why='';
 if(after[oppBar]>mine[oppBar])why=fa?'این مسیر مهرهٔ حریف را روی بار می‌فرستد؛ حریف باید اول آن را وارد کند.':'This line puts an opposing checker on the bar; it must re-enter first.';
 else if(blots(after.points)<blots(mine.points))why=fa?'این مسیر مهره‌های تک کمتری جا می‌گذارد و هدف‌های کمتری برای زدن می‌دهد.':'This line leaves fewer single checkers exposed to a hit.';
 else if(myHome(after.points)>myHome(mine.points))why=fa?'این مسیر خانه‌های بیشتری در زمین خودت می‌بندد و ورود حریف را دشوارتر می‌کند.':'This line makes more home-board points, which can restrict an opponent’s entry.';
 else if(after[ownOff]>mine[ownOff])why=fa?'با این ترتیب مهرهٔ بیشتری از تخته خارج می‌کنی.':'This order bears off more checkers.';
 else why=fa?'موتور این چیدمان را برای برد همین دست بهتر ارزیابی می‌کند؛ اختلاف مربوط به همین تاس است.':'The engine prefers this resulting position for winning this game. Both lines use the same roll.';
 played.className='lab-analysis-played';better.className='lab-analysis-suggested';
 const views=make('div',null,'lab-analysis-views');
 views.setAttribute('role','group');
 views.setAttribute('aria-label',fa?'مقایسهٔ حرکت‌ها':'Compare moves');
 const actualButton=make('button',fa?'نمایش حرکت شما':'Show Played','lab-analysis-played');
 const suggestButton=make('button',fa?'نمایش پیشنهاد':'Show Suggested','lab-analysis-suggested');
 const update=suggested=>{
  el('inspect-pieces').innerHTML=positionPieces(suggested?after:mine).pieces;
  drawAnalysisArrows(board,suggested?result.suggested:turn.moves,suggested);
  actualButton.setAttribute('aria-pressed',String(!suggested));
  suggestButton.setAttribute('aria-pressed',String(suggested));
 };
 for(const [button,suggested] of [[actualButton,false],[suggestButton,true]]){
  button.type='button';button.onclick=()=>update(suggested);views.append(button);
 }
 actualButton.setAttribute('aria-pressed','true');suggestButton.setAttribute('aria-pressed','false');
 board.after(views);
 box.append(played,better,make('strong',fa?'اختلاف تخمینی: '+points+' واحد درصد':'Estimated difference: '+points+' percentage points'),make('p',why));
}


 const inspectPanel=panel.querySelector('.inspect-panel');
 const previous={position:el('inspect-position').textContent,close:el('inspect-close').onclick,back:el('inspect-result').onclick};
 panel.hidden=false;box.hidden=false;inspectPanel.classList.add('lab-analysis-open');
 const iphone=/iPhone|iPod/i.test(navigator.userAgent)||navigator.platform==='iPhone';
 const wide=matchMedia('(orientation:landscape)');let fitRaf=0,fitObserver;
 function fitIPhoneAnalysis(){
  fitRaf=0;if(!iphone||!wide.matches){panel.removeAttribute('data-iphone-analysis-fit');return;}
  const r=surface.getBoundingClientRect(),v=window.visualViewport;
  if(!r.height||!surface.offsetHeight)return;
  const scale=r.height/surface.offsetHeight;
  const visualTop=v&&Math.abs(v.scale-1)<.02?v.offsetTop:0;
  const visualHeight=v&&Math.abs(v.scale-1)<.02?Math.min(v.height,innerHeight):innerHeight;
  const top=Math.max(0,visualTop+8-r.top)/scale,bottom=Math.max(0,r.bottom-(visualTop+visualHeight-8))/scale;
  panel.setAttribute('data-iphone-analysis-fit','');
  panel.style.setProperty('--nd-analysis-fit-top',Math.ceil(top)+'px');panel.style.setProperty('--nd-analysis-fit-bottom',Math.ceil(bottom)+'px');
 }
 function queueFit(){if(!fitRaf)fitRaf=requestAnimationFrame(fitIPhoneAnalysis);}
 if(iphone){fitIPhoneAnalysis();queueFit();addEventListener('resize',queueFit);wide.addEventListener?.('change',queueFit);window.visualViewport?.addEventListener('resize',queueFit);if(typeof ResizeObserver==='function'){fitObserver=new ResizeObserver(queueFit);fitObserver.observe(surface);}}

 el('inspect-title').textContent=fa?'تحلیل بازی':'Analysis';
 el('inspect-position').textContent='';el('inspect-pieces').replaceChildren();
 const layer=board.querySelector('.lab-review-dice');if(layer)layer.hidden=true;board.querySelector('.lab-analysis-map')?.remove();
 board.style.setProperty('--checker-size',(preview.diameter/boardWidth*100)+'cqw');
 if(!board.querySelector('.lab-review-art')){const art=surface.previewReviewBackdrop?.();if(art)board.prepend(art);}
 el('inspect-close').onclick=el('inspect-result').onclick=onClose;
 const key=event=>{if(event.key==='Escape'&&!panel.hidden){event.preventDefault();onClose();}};
 document.addEventListener('keydown',key);
 el('inspect-close').focus({preventScroll:true});
 const clean=()=>{
  stopPreviewAnalysis();panel.hidden=true;inspectPanel.classList.remove('lab-analysis-open');
  if(iphone){cancelAnimationFrame(fitRaf);fitObserver?.disconnect();removeEventListener('resize',queueFit);wide.removeEventListener?.('change',queueFit);window.visualViewport?.removeEventListener('resize',queueFit);panel.removeAttribute('data-iphone-analysis-fit');panel.style.removeProperty('--nd-analysis-fit-top');panel.style.removeProperty('--nd-analysis-fit-bottom');}
  inspectPanel.querySelector('.lab-analysis-views')?.remove();
  document.removeEventListener('keydown',key);
  el('inspect-close').onclick=previous.close;el('inspect-result').onclick=previous.back;
  el('inspect-position').textContent=previous.position;
  el('inspect-pieces').replaceChildren();board.querySelector('.lab-analysis-map')?.remove();
  if(board.querySelector('.lab-review-dice'))board.querySelector('.lab-review-dice').hidden=true;
 };
 if(state.loading){box.textContent=fa?'در حال بارگذاری سابقهٔ بازی…':'Loading the match history…';return clean;}
 const {turns,handIds}=archivedAnalysisTurns(state.frames,{traditional:!!state.traditional});
 if(!turns.length){box.textContent=fa?'حرکت کامل و قابل‌تأیید برای تحلیل در سابقه نیست.':'No complete, verifiable turns are available to analyse in this replay.';return clean;}
 const byHand=new Map(handIds.map(id=>[id,[]]));
 for(const turn of turns)byHand.get(turn.before.handNumber)?.push(turn);
 const job={traditional:!!state.traditional,byHand,handIds,cache:new Map(),turns:[],results:new Map(),hand:null,chosen:null,worker:null,fa,seq:0,offset:0,loading:false,error:false};
 previewAnalysis=job;
 try{
  const worker=job.worker=new Worker(new URL('./master-worker.mjs?v=746-iranian-analysis',import.meta.url),{type:'module'});
  const fail=()=>{if(previewAnalysis===job){worker.terminate();job.worker=null;job.loading=false;job.error=true;paintPreviewAnalysis(job);}};
  worker.onerror=fail;
  worker.onmessage=({data})=>{
   if(previewAnalysis!==job)return;
   if(data.type==='error'||(data.id===job.seq&&data.error)){fail();return;}
   if(data.id!==job.seq)return;
   if(data.type==='preview-analysis-turn'){if(data.result)job.results.set(job.offset+data.index,data.result);return;}
   if(data.type==='preview-analysis-done'){
    job.offset+=32;
    if(job.offset<job.turns.length){requestPreviewAnalysisBatch(job);return;}
    job.loading=false;job.cache.set(job.hand,job.results);paintPreviewAnalysis(job);
   }
  };
 }catch{job.worker=null;job.error=true;}
 selectPreviewAnalysisGame(job,turns.at(-1).before.handNumber);
 return clean;
}
