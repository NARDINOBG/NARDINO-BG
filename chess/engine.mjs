const engineURL=new URL('./vendor/stockfish-19-lite-single.js',import.meta.url);
export const ratings={
 easy:{skill:0,time:140,depth:3},
 medium:{skill:6,time:280,depth:7},
 hard:{skill:13,time:700,depth:13},
 expert:{skill:20,time:2400,depth:20}
};
export function bestMove(fen,level){
 const {skill,time,depth}=ratings[level];
 return new Promise((resolve,reject)=>{
  const worker=new Worker(engineURL);
  const watchdog=setTimeout(()=>finish(new Error('Engine did not respond')),14000);
  function finish(error,value){clearTimeout(watchdog);worker.terminate();if(error)reject(error);else resolve(value);}
  worker.onerror=()=>finish(new Error('Stockfish could not load'));
  worker.onmessage=({data})=>{
   const msg=String(data);
   if(msg.trim()==='uciok'){
    worker.postMessage('setoption name Skill Level value '+skill);
    worker.postMessage('isready');
   }else if(msg.trim()==='readyok'){
    worker.postMessage('position fen '+fen);
    worker.postMessage('go depth '+depth+' movetime '+time);
   }else if(msg.startsWith('bestmove ')){
    const move=msg.split(/\s+/)[1];
    finish(null,move);
   }
  };
  worker.postMessage('uci');
 });
}
