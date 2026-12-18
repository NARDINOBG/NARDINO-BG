const INTERVAL=3000, WINDOW=15000;
// A single audible cadence even when several of the host's rooms get requests.
// Delayed polls never replay elapsed chimes; a newly observed request still alerts immediately.
export function createJoinAlert({now,play,setTimer,clearTimer}){
 let requests=[], timer=null, lastPlay=-Infinity, stopClip=null;
 const suppressed=new Set();
 function advance(){
  if(timer!==null){clearTimer(timer);timer=null;}
  const t=now();
  const eligible=requests.filter(r=>r.at<=t&&t<r.at+WINDOW&&!suppressed.has(r.key));
  if(!eligible.length){
   stopClip?.();stopClip=null;lastPlay=-Infinity;
  }else if(t-lastPlay>=INTERVAL){
   const stop=play();
   if(typeof stop==='function'){
    stopClip?.();stopClip=stop;lastPlay=t;
   }
  }
  const boundary=Math.min(...requests.filter(r=>!suppressed.has(r.key)&&r.at+WINDOW>t).map(r=>r.at>t?r.at:r.at+WINDOW),eligible.length&&lastPlay>t-INTERVAL?lastPlay+INTERVAL:Infinity);
  if(Number.isFinite(boundary))timer=setTimer(advance,Math.max(1,boundary-t));
 }
 return {
  update(list){requests=list;for(const key of suppressed)if(!list.some(r=>r.key===key))suppressed.delete(key);advance();},
  silence(key){suppressed.add(key);advance();},
  restore(key){suppressed.delete(key);advance();},
  advance,
 };
}
