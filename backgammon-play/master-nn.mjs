// NARDINO Master: neural-network position evaluator + 1-ply expectimax search.
// Network: 199 inputs -> ReLU -> ReLU -> 5 sigmoid outputs (win, win-gammon, win-backgammon, lose-gammon, lose-backgammon).
// The net always evaluates a position from the viewpoint of the player ON ROLL.
const f32=b64=>{const s=typeof atob==='function'?atob(b64):Buffer.from(b64,'base64').toString('binary');const u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return new Float32Array(u.buffer)};
export function loadNet(j){return{d:j.inputs,h1:j.h1,h2:j.h2,W1:f32(j.W1),b1:f32(j.b1),W2:f32(j.W2),b2:f32(j.b2),W3:f32(j.W3),b3:f32(j.b3)}}
const ROLLS=[];for(let a=1;a<=6;a++)for(let b=a;b<=6;b++)ROLLS.push({dice:a===b?[a,a,a,a]:[a,b],p:a===b?1/36:2/36});
export function makeMaster(net,deps){
  const {legalMoves,simulateDie,computerPositionKey}=deps;
  let GW={w:1,b:1};
  const x=new Float32Array(net.d),h1=new Float32Array(net.h1),h2=new Float32Array(net.h2);
  const a=new Int8Array(25),c=new Int8Array(25);
  const fill=(pos,side,arr)=>{for(let n=1;n<=24;n++){const v=side==='w'?pos.points[n-1]:-pos.points[24-n];arr[n-1]=v>0?v:0}arr[24]=side==='w'?pos.barW:pos.barB};
  const feat=(arr,o)=>{let tot=arr[24],pip=25*arr[24];for(let i=0;i<24;i++){const n=arr[i];x[o+4*i]=n>=1?1:0;x[o+4*i+1]=n>=2?1:0;x[o+4*i+2]=n>=3?1:0;x[o+4*i+3]=n>3?(n-3)/2:0;tot+=n;pip+=n*(i+1)}x[o+96]=arr[24]/2;x[o+97]=(15-tot)/15;return pip/167};
  const far=arr=>{if(arr[24]>0)return 25;for(let i=23;i>=0;i--)if(arr[i]>0)return i+1;return 0};
  // equity (cubeless, money) for the player ON ROLL; `roller` is that player's colour
  function rollerEquity(pos,roller){
    const other=roller==='w'?'b':'w';fill(pos,roller,a);fill(pos,other,c);
    const pr=feat(a,0),pm=feat(c,98);x[196]=pr;x[197]=pm;x[198]=(far(a)+far(c))>25?1:0;
    const{d,W1,b1,W2,b2,W3,b3}=net,H1=net.h1,H2=net.h2;
    for(let j=0;j<H1;j++)h1[j]=b1[j];
    for(let i=0;i<d;i++){const xi=x[i];if(xi===0)continue;const base=i*H1;for(let j=0;j<H1;j++)h1[j]+=xi*W1[base+j]}
    for(let j=0;j<H2;j++)h2[j]=b2[j];
    for(let i=0;i<H1;i++){const v=h1[i];if(v<=0)continue;const base=i*H2;for(let j=0;j<H2;j++)h2[j]+=v*W2[base+j]}
    const o=[0,0,0,0,0];for(let k=0;k<5;k++){let s=b3[k];for(let j=0;j<H2;j++){const v=h2[j];if(v>0)s+=v*W3[j*5+k]}o[k]=1/(1+Math.exp(-s))}
    return 2*o[0]-1+GW[roller]*(o[1]+o[2])-GW[other]*(o[3]+o[4]);
  }
  const off=(p,s)=>(s==='w'?p.offW:p.offB)===15;
  // value of `pos` for `mover` (who just moved; opponent is on roll)
  function moverValue(pos,mover){if(off(pos,mover))return 1.0;const other=mover==='w'?'b':'w';if(off(pos,other))return -1.0;return -rollerEquity(pos,other)}
  function finals(game,role,trad){
    const out=new Map(),seen=new Set();
    (function ex(p,seq){const k=computerPositionKey(p);if(seen.has(k))return;seen.add(k);
      const done=off(p,role);const mv=done?[]:legalMoves(p,role,trad);
      if(!mv.length){const kk=computerPositionKey({...p,remaining:[],traditionalHitPoint:0});if(!out.has(kk))out.set(kk,{pos:p,seq});return}
      for(const m of mv){const n=simulateDie(p,m);n.turn=role;ex(n,seq.concat([m]))}})(game,[]);
    return [...out.values()];
  }
  function plan(game,role,trad,opts={}){
    const K=opts.topK??6,margin=opts.margin??0.12,limit=opts.timeMs??2500,t0=Date.now();
    GW=opts.gammon?{w:opts.gammon.w??1,b:opts.gammon.b??1}:{w:1,b:1};
    const base={...game,turn:role,traditionalHitPoint:0};
    const cand=finals(base,role,trad);if(!cand.length)return [];
    for(const c of cand)c.v0=moverValue(c.pos,role);
    cand.sort((p,q)=>q.v0-p.v0);
    if(cand.length===1||cand[0].v0>=0.999)return cand[0].seq;
    const opp=role==='w'?'b':'w';const top=cand.filter((c,i)=>i<K&&cand[0].v0-c.v0<=margin);
    if(top.length<2)return cand[0].seq;
    for(const c of top){
      if(Date.now()-t0>limit){c.v1=null;continue}
      if(off(c.pos,role)){c.v1=1;continue}
      let v=0;
      for(const r of ROLLS){
        const g={...c.pos,turn:opp,phase:'move',remaining:r.dice.slice(),traditionalHitPoint:0};
        const fo=finals(g,opp,trad);
        if(!fo.length){v+=r.p*moverValue(g,role);continue}   // opponent cannot move
        let worst=2;for(const f of fo){const w=off(f.pos,opp)?-1:(off(f.pos,role)?1:rollerEquity(f.pos,role));if(w<worst)worst=w;if(worst<=-1)break}
        v+=r.p*worst;
      }
      c.v1=v;
    }
    const scored=top.filter(c=>c.v1!=null);if(!scored.length)return cand[0].seq;
    scored.sort((p,q)=>q.v1-p.v1);return scored[0].seq;
  }
  return {plan,rollerEquity,moverValue};
}
