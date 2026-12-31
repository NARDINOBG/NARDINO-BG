/* Realtime is the fast path; authenticated database reads reconcile missed events.
 * Never trust a socket merely because it says SUBSCRIBED: require an actual
 * complete, authorized row, then keep a bounded reconciliation interval. */
(function(root){
  'use strict';
  const liveProofMs=60000, recentSyncMs=2800;
  const finitePositive=n=>Number.isFinite(n)&&n>=0;
  function completeRow(row,roomId){
    const version=Number(row?.version),state=row?.state;
    return row?.room_id===roomId&&row.version!==null&&row.version!==undefined&&String(row.version).trim()!==''&&Number.isSafeInteger(version)&&version>=0&&
      !!state&&Array.isArray(state.points)&&state.points.length===24&&state.points.every(Number.isInteger)&&
      ['opening','roll','move','ready_end','finished'].includes(state.phase)&&
      (['w','b'].includes(state.turn)||state.phase==='opening'&&state.turn==null);
  }
  function healthy({subscribed,proofAt,now}){
    return !!subscribed&&Number.isFinite(proofAt)&&proofAt>0&&now>=proofAt&&now-proofAt<=liveProofMs;
  }
  function delay(s,random=Math.random()){
    const jitter=Math.min(1,Math.max(0,Number(random)||0));
    if(s.hidden)return 6000+Math.floor(jitter*1500);
    if(s.failures>0){
      const base=Math.min(30000,3000*Math.pow(2,s.failures));
      return Math.max(1500,Math.floor(base*(.5+jitter)));
    }
    let ms=s.urgent?900+Math.floor(jitter*250):healthy(s)?4200+Math.floor(jitter*1000):
      (s.opponentTurn?1200+Math.floor(jitter*450):2800+Math.floor(jitter*1000));
    if(finitePositive(s.untilDeadlineMs)&&s.untilDeadlineMs>0)ms=Math.min(ms,Math.max(250,Math.ceil(s.untilDeadlineMs)+50));
    return ms;
  }
  function shouldRead(s){
    if(s.hidden||s.departing||s.offline||s.finished)return false;
    if(s.urgent||s.failures>0||!healthy(s))return true;
    return !Number.isFinite(s.lastServerSuccessAt)||s.now-s.lastServerSuccessAt>=recentSyncMs;
  }
  const policy=Object.freeze({completeRow,healthy,delay,shouldRead,liveProofMs,recentSyncMs});
  if(typeof module==='object'&&module.exports)module.exports=policy;
  else root.NardinoMatchSyncPolicy=policy;
})(globalThis);
