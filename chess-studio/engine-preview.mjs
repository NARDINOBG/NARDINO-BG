/* One worker per preview tab. chess.js remains the rules authority. */
const workerURL = new URL('../chess/vendor/stockfish-19-lite-single.js', import.meta.url);
const levels = {easy:[0,3,180],medium:[6,7,350],hard:[13,13,800],expert:[20,20,2400]};
const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const aborted = () => new DOMException('Analysis canceled', 'AbortError');
let slot;
function destroy(s, error) {
  if (slot === s) slot=undefined;
  clearTimeout(s.initTimer);
  s.worker.terminate();
  if (!s.ready) s.reject(error);
  if (s.job) s.job.finish(error);
}
function ready() {
  if(slot) return slot;
  const s={worker:new Worker(workerURL),ready:false,job:null};
  slot=s;
  s.promise=new Promise((resolve,reject)=>{s.resolve=resolve;s.reject=reject;});
  s.initTimer=setTimeout(()=>destroy(s,Error('Stockfish initialization timeout')),12000);
  s.worker.addEventListener('error',()=>destroy(s,Error('Stockfish could not load')));
  s.worker.addEventListener('message',({data})=>{
    if(slot!==s)return;
    for(const line of String(data).trim().split(/\r?\n/)){
      if(line==='uciok')s.worker.postMessage('isready');
      else if(line==='readyok'&&!s.ready){s.ready=true;clearTimeout(s.initTimer);s.resolve();}
      else if(line.startsWith('bestmove ')&&s.job){
        const match=/^bestmove ([a-h][1-8])([a-h][1-8])([qrbn])?(?:\s|$)/.exec(line);
        if(!match)s.job.finish(Error('Stockfish returned no legal move'));
        else {
          const legalMove=s.job.legal.find(m=>m.from===match[1]&&m.to===match[2]&&m.promotion===match[3]);
          if(!legalMove)s.job.finish(Error('Stockfish returned an illegal move'));
          else s.job.finish(null,{from:match[1],to:match[2],...(match[3]?{promotion:match[3]}:{})});
        }
      }
    }
  });
  s.worker.postMessage('uci');
  return s;
}
export async function warmEngine(){await ready().promise;}
export async function requestMove(game,level='medium',{signal}={}){
  if(signal?.aborted)throw aborted();
  const list=game.history({verbose:true});
  const orig=list[0]?.before??game.fen();
  const history=list.map(m=>m.from+m.to+(m.promotion||'')).join(' ');
  const legal=game.moves({verbose:true});
  if(!legal.length)throw Error('No legal move');
  const [skill,depth,time]=levels[level]||levels.medium;
  const s=ready();
  await s.promise;
  if(signal?.aborted)throw aborted();
  if(s!==slot||s.job)throw Error('Stockfish is busy');
  return new Promise((resolve,reject)=>{
    const stop=()=>destroy(s,aborted());
    const timer=setTimeout(()=>destroy(s,Error('Stockfish did not respond')),Math.max(9000,time*3));
    s.job={legal,finish(error,move){
      clearTimeout(timer);signal?.removeEventListener('abort',stop);s.job=null;
      if(error)reject(error);else resolve(move);
    }};
    signal?.addEventListener('abort',stop,{once:true});
    s.worker.postMessage('setoption name Skill Level value '+skill);
    s.worker.postMessage('position '+(orig===start?'startpos':'fen '+orig)+(history?' moves '+history:''));
    s.worker.postMessage('go depth '+depth+' movetime '+time);
  });
}
