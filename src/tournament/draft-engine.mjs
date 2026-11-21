/**
 * NARDINO tournament draft engine.
 * Pure functions: no database, network, authentication or production writes.
 * All participant identifiers are opaque. This is NOT a live tournament service.
 */
export const DEFAULT_TOURNAMENT = Object.freeze({
  name: 'NARDINO Championship',
  format: 'single',
  capacity: 32,
  matchPoints: 5,
  rules: 'international',
  automation: true,
});
const allowedPoints = new Set([1,3,5,9,11]);
export function validateConfig(c) {
  if (!c || typeof c.name !== 'string' || !c.name.trim() || c.name.length > 100) throw new Error('Invalid name');
  if (c.format !== 'single') throw new Error('Only single elimination supported');
  if (!Number.isInteger(c.capacity) || c.capacity < 2 || c.capacity > 128 || (c.capacity & (c.capacity-1))) throw new Error('Capacity must be power of two (2..128)');
  if (!allowedPoints.has(c.matchPoints)) throw new Error('Unsupported match length');
  if (!['international','traditional'].includes(c.rules)) throw new Error('Unsupported rules');
  if (c.automation !== true) throw new Error('This draft requires automatic progression');
  return Object.freeze({...c,name:c.name.trim()});
}
export function register(state, playerId) {
  if (state.status !== 'registration') throw new Error('Registration closed');
  if (typeof playerId !== 'string' || !playerId.trim()) throw new Error('Invalid player ID');
  if (state.players.includes(playerId)) throw new Error('Already registered');
  if (state.players.length >= state.config.capacity) throw new Error('Tournament full');
  return {...state,players:[...state.players,playerId]};
}
export function createDraft(config=DEFAULT_TOURNAMENT) {
  return {config:validateConfig(config),status:'registration',players:[],rounds:[],champion:null};
}
// Inject a cryptographically secure random integer source at call site.
// No Math.random fallback: production draw must be server-side and auditable.
export function draw(state, randomInt) {
  if (state.status !== 'registration' || state.players.length !== state.config.capacity) throw new Error('Full registration required');
  if (typeof randomInt !== 'function') throw new Error('Secure RNG required');
  const players=[...state.players];
  for(let i=players.length-1;i>0;i--){
    const j=randomInt(i+1);
    if(!Number.isInteger(j)||j<0||j>i)throw new Error('Invalid RNG output');
    [players[i],players[j]]=[players[j],players[i]];
  }
  const rounds=[];
  for(let r=0,count=players.length/2;count>=1;r++,count/=2){
    rounds.push(Array.from({length:count},(_,i)=>({
      id:`r${r+1}-m${i+1}`,round:r+1,slot:i+1,
      players:r===0?[players[2*i],players[2*i+1]]:[null,null],
      winner:null,status:r===0?'ready':'waiting',
    })));
  }
  return {...state,status:'active',rounds,drawOrder:players};
}
export function recordResult(state, matchId, winnerId) {
  if(state.status!=='active')throw new Error('Tournament not active');
  const rounds=state.rounds.map(round=>round.map(match=>({...match,players:[...match.players]})));
  let match,ri,mi;
  for(let r=0;r<rounds.length;r++)for(let m=0;m<rounds[r].length;m++)if(rounds[r][m].id===matchId){match=rounds[r][m];ri=r;mi=m;}
  if(!match || match.status!=='ready')throw new Error('Match not ready or already finished');
  if(!match.players.includes(winnerId))throw new Error('Winner is not a participant');
  match.winner=winnerId;match.status='finished';
  if(ri===rounds.length-1)return {...state,rounds,status:'finished',champion:winnerId};
  const next=rounds[ri+1][Math.floor(mi/2)];
  const slot=mi%2;
  if(next.players[slot]!==null)throw new Error('Advancement slot already filled');
  next.players[slot]=winnerId;
  if(next.players.every(Boolean))next.status='ready';
  return {...state,rounds};
}
