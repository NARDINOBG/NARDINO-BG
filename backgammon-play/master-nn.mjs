// NARDINO Master: 199-input neural evaluator and bounded expected-reply search.
const f32=b64=>{const s=typeof atob==='function'?atob(b64):Buffer.from(b64,'base64').toString('binary');const u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return new Float32Array(u.buffer)};
export function loadNet(j){
 if(j.format!=='nardino-master-net-v1'||j.inputs!==199||j.h1!==512||j.h2!==160)throw Error('Unexpected Master model');
 const net={d:j.inputs,h1:j.h1,h2:j.h2};
 for(const [key,length] of Object.entries({W1:net.d*net.h1,b1:net.h1,W2:net.h1*net.h2,b2:net.h2,W3:net.h2*5,b3:5})){
  const values=f32(j[key]);if(values.length!==length||!values.every(Number.isFinite))throw Error('Invalid Master weights: '+key);
  net[key]=values;
 }
 return net;
}
// Interleave doubles, large/small numbers and mixed rolls. Every unordered roll
// has its exact probability; a budget interrupt never gives candidates different rolls.
const ROLLS=[[1,6],[2,4],[3,3],[2,5],[1,3],[6,6],[4,5],[3,6],[2,2],[1,4],[3,5],[5,5],[2,6],[1,2],[4,4],[3,4],[5,6],[1,1],[1,5],[2,3],[4,6]].map(([a,b])=>a===b?{dice:[a,a,a,a],weight:1}:{dice:[a,b],weight:2});
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const other=side=>side==='w'?'b':'w';
const off=(p,s)=>s==='w'?p.offW:p.offB;
const sigmoid=s=>1/(1+Math.exp(-s));
const ttl=()=>performance.now();
export function makeMaster(net,deps){
 const {legalMoves,simulateDie,computerPositionKey}=deps;
 const {d,h1:H1,h2:H2,W1,b1,W2,b2,W3,b3}=net;
 // Wide accumulators avoid rounding on every addition in this hot loop.
 const x=new Float64Array(d),h1=new Float64Array(H1),h2=new Float64Array(H2);
 const a=new Int8Array(25),c=new Int8Array(25);
 const fill=(pos,side,arr)=>{
  for(let i=0;i<24;i++)arr[i]=Math.max(0,side==='w'?pos.points[i]:-pos.points[23-i]);
  arr[24]=side==='w'?pos.barW:pos.barB;
 };
 const feat=(arr,o)=>{
  let tot=arr[24],pip=25*arr[24];
  for(let i=0;i<24;i++){const n=arr[i];x[o+4*i]=n>=1?1:0;x[o+4*i+1]=n>=2?1:0;x[o+4*i+2]=n>=3?1:0;x[o+4*i+3]=n>3?(n-3)/2:0;tot+=n;pip+=n*(i+1);}
  x[o+96]=arr[24]/2;x[o+97]=(15-tot)/15;return pip/167;
 };
 const far=arr=>{if(arr[24]>0)return 25;for(let i=23;i>=0;i--)if(arr[i]>0)return i+1;return 0;};
 function probabilities(pos,roller){
  fill(pos,roller,a);fill(pos,other(roller),c);
  x[196]=feat(a,0);x[197]=feat(c,98);x[198]=far(a)+far(c)>25?1:0;
  h1.set(b1);
  for(let i=0;i<d;i++){const xi=x[i];if(!xi)continue;const base=i*H1;for(let j=0;j<H1;j++)h1[j]+=xi*W1[base+j];}
  h2.set(b2);
  for(let i=0;i<H1;i++){const v=h1[i];if(v<=0)continue;const base=i*H2;for(let j=0;j<H2;j++)h2[j]+=v*W2[base+j];}
  const o=Array.from(b3);
  for(let i=0;i<H2;i++){
   const v=h2[i],k=i*5;if(v<=0)continue;
   o[0]+=v*W3[k];o[1]+=v*W3[k+1];o[2]+=v*W3[k+2];o[3]+=v*W3[k+3];o[4]+=v*W3[k+4];
  }
  const win=sigmoid(o[0]),gw=off(pos,other(roller))?0:Math.min(win,sigmoid(o[1])),gl=off(pos,roller)?0:Math.min(1-win,sigmoid(o[3]));
  return [win,gw,Math.min(gw,sigmoid(o[2])),gl,Math.min(gl,sigmoid(o[4]))];
 }
 const terminal=(p,winner,gw)=>{
  if(off(p,other(winner)))return 1;
  const bg=winner==='w'?p.barB||p.points.slice(0,6).some(n=>n<0):p.barW||p.points.slice(18).some(n=>n>0);
  return 1+gw[winner]*(bg?2:1);
 };
 const boardKey=(p)=>[p.points.join(','),p.barW,p.barB,p.offW,p.offB].join('|');
 function finals(game,role,trad,deadline=Infinity){
  const out=new Map(),seen=new Set();let visits=0,aborted=false;
  (function explore(p,seq){
   if(aborted)return;
   if((++visits&31)===0&&ttl()>deadline){aborted=true;return;}
   const key=computerPositionKey(p);if(seen.has(key))return;seen.add(key);
   const moves=off(p,role)===15?[]:legalMoves(p,role,trad);
   if(!moves.length){const k=boardKey(p);if(!out.has(k))out.set(k,{pos:p,seq,key:k});return;}
   for(const m of moves)explore(simulateDie(p,m),seq.concat([m]));
  })(game,[]);
  return aborted?null:[...out.values()];
 }
 // Solve small, non-contact bear-offs exactly instead of extrapolating
 // the network. Both sides must already have a checker off: only single
 // wins are possible, so match score cannot change the best move here.
 const raceTransitions=new Map();
 const home=(pos,side)=>{
  let code=0,pips=0;
  for(let i=1;i<=6;i++){
   const n=side==='w'?Math.max(0,pos.points[i-1]):Math.max(0,-pos.points[24-i]);
   code+=n*16**(i-1);pips+=n*i;
  }
  return {code,pips};
 };
 function solveRace(position,role,candidates,deadline){
  if(position.barW||position.barB||!position.offW||!position.offB||
     position.points.some((n,i)=>n>0&&i>=6||n<0&&i<18))return null;
  const me=home(position,role),them=home(position,other(role));
  if(me.pips+them.pips>26)return null;
  const memo=new Map(),timeout={};
  let nodes=0;
  function transitions(code){
   if(raceTransitions.size>=6000)raceTransitions.clear();
   if(raceTransitions.has(code))return raceTransitions.get(code);
   const points=new Array(24).fill(0);let total=0;
   for(let i=0;i<6;i++){points[i]=(code>>>(4*i))&15;total+=points[i];}
   // The stationary dummy opponent never interacts with our home.
   points[23]=-1;
   const board={points,turn:'w',phase:'move',offW:15-total,offB:14,barW:0,barB:0};
   const moves=ROLLS.map(({dice})=>{
    if(ttl()>deadline)throw timeout;
    const out=finals({...board,remaining:dice},'w',false,deadline);
    if(!out)throw timeout;
    return [...new Set(out.map(x=>home(x.pos,'w').code))];
   });
   raceTransitions.set(code,moves);
   return moves;
  }
  function winBeforeRoll(ours,theirs){
   if((++nodes&63)===0&&ttl()>deadline)throw timeout;
   const key=ours*16777216+theirs;
   if(memo.has(key))return memo.get(key);
   let sum=0;
   for(const [i,choices] of transitions(ours).entries()){
    let best=0;
    for(const after of choices){
     if(after===0){best=1;break;}
     best=Math.max(best,1-winBeforeRoll(theirs,after));
     if(best>=1)break;
    }
    sum+=best*ROLLS[i].weight;
   }
   const value=clamp(sum/36);
   memo.set(key,value);return value;
  }
  try{
   let best=null,value=-1;
   for(const c of candidates){
    const win=1-winBeforeRoll(them.code,home(c.pos,role).code);
    if(win>value+1e-12){value=win;best=c;}
   }
   return best&&{seq:best.seq,winProbability:value,nodes};
  }catch(error){if(error===timeout)return null;throw error;}
 }
 function plan(game,role,trad,opts={}){
  const start=ttl(),deadline=start+(opts.timeMs??950);
  const gw=opts.gammon?{w:opts.gammon.w??1,b:opts.gammon.b??1}:{w:1,b:1};
  const opp=other(role),cache=[new Map(),new Map()];
  let evaluations=0;
  function equity(pos,roller,key=boardKey(pos)){
   const byTurn=cache[roller===role?0:1];
   if(byTurn.has(key))return byTurn.get(key);
   const [w,g,b,lg,lb]=probabilities(pos,roller);
   const v=2*w-1+gw[roller]*(g+b)-gw[other(roller)]*(lg+lb);
   byTurn.set(key,v);evaluations++;return v;
  }
  function result(seq,rolls=0,width=0){return {seq,rolls,width,evaluations,ms:Math.round(ttl()-start)};}
  // Preserve markers only for the active turn (including mid-turn resume).
  const cand=finals({...game,turn:role},role,trad);
  if(!cand.length)return result([]);
  const wins=cand.filter(c=>off(c.pos,role)===15);
  if(wins.length){wins.sort((a,b)=>terminal(b.pos,role,gw)-terminal(a.pos,role,gw));return result(wins[0].seq);}
  if(opts.exactRace!==false&&cand.length>1){
   const exact=solveRace(game,role,cand,Math.min(deadline,start+220));
   if(exact)return {...result(exact.seq,21,cand.length),method:'exact-bear-off',raceWin:exact.winProbability,raceNodes:exact.nodes};
  }
  for(const c of cand){c.prior=-equity(c.pos,opp,c.key);c.sum=0;}
  cand.sort((a,b)=>b.prior-a.prior);
  const top=cand.filter((c,i)=>i<(opts.topK??9)&&cand[0].prior-c.prior<=(opts.margin??.17));
  if(top.length<=1)return result(cand[0].seq);
  let mass=0,count=0;
  for(const {dice,weight} of ROLLS){
   if(ttl()>deadline)break;
   const values=[];
   for(const c of top){
    if(ttl()>deadline)break;
    const reply={...c.pos,turn:opp,phase:'move',remaining:dice,traditionalHitPoint:0,traditionalHitPoints:[]};
    const endings=finals(reply,opp,trad,deadline);
    if(!endings)break;
    let worst=Infinity;
    for(const f of endings){
     if(ttl()>deadline)break;
     const value=off(f.pos,opp)===15?-terminal(f.pos,opp,gw):equity(f.pos,role,f.key);
     worst=Math.min(worst,value);
    }
    if(ttl()>deadline)break;
    values.push(worst);
   }
   if(values.length!==top.length)break;
   mass+=weight;count++;
   top.forEach((c,i)=>{c.sum+=weight*values[i];});
  }
  if(!mass)return result(top[0].seq,0,top.length);
  const score=c=>(c.sum+(36-mass)*c.prior)/36;
  top.sort((a,b)=>score(b)-score(a));
  return result(top[0].seq,count,top.length);
 }
 // Post-game only, for the uncubed international practice board. Rank legal
 // complete turns by the same neural estimate, never by the next recorded roll.
 function analyseTurn(before,played,role,maxMs=350,traditional=false){
  const deadline=ttl()+maxMs,roller=other(role);
  const gameWin=pos=>off(pos,role)===15?1:off(pos,roller)===15?0:1-probabilities(pos,roller)[0];
  const playedWin=gameWin(played);
  const candidates=finals(before,role,traditional,deadline);
  if(!candidates)return {playedWin};
  // A truncated/reloaded recording must not be represented as a complete turn.
  if(!candidates.some(c=>c.key===boardKey(played)))return null;
  let best=null,bestWin=playedWin;
  for(const candidate of candidates){
   if(ttl()>deadline)return {playedWin};
   const win=gameWin(candidate.pos);
   if(win>bestWin+1e-7){bestWin=win;best=candidate;}
  }
  return {playedWin,bestWin,alternatives:candidates.length,
   suggested:best?.seq??null,suggestedPosition:best?.pos??null};
 }
 return {plan,probabilities,analyseTurn};
}

