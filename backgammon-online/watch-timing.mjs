export const TURN_ALLOWANCE_MS=12000;
export const RECONNECT_WINDOW_MS=180000;
const side=x=>x==='w'||x==='b'?x:null;
const time=x=>typeof x==='number'&&Number.isFinite(x)?x:typeof x==='string'?Date.parse(x):NaN;
const seconds=x=>x==null?null:Number.isFinite(Number(x))?Math.max(0,Number(x)):null;
export function watchTiming(data){
 const t=data?.watch_timing,g=data?.game;
 if(!t||!g)return null;
 const now=time(data.server_now), start=time(t.turn_started_at), disconnected=time(t.disconnected_at), pausedAt=time(t.paused_at);
 return {now,start,disconnected,disconnectDeadline:time(t.disconnect_deadline),pausedAt,disconnectedSide:side(t.disconnected_side),
  version:Number(data.version),gameNumber:Number(g.gameNumber),turn:side(g.turn),opening:g.phase==='opening',finished:g.matchFinished===true||g.phase==='finished',
  bank:{w:seconds(t.bank_w),b:seconds(t.bank_b)},
  connection:{w:t.connection_w,b:t.connection_b}};
}
export function rememberTurn(last,previous,next){
 if(!previous||!next||!Number.isFinite(next.gameNumber)||previous.gameNumber!==next.gameNumber)return {w:null,b:null};
 if(previous.turn&&next.turn&&previous.turn!==next.turn&&next.version===previous.version+1&&
    !previous.opening&&!previous.finished&&!next.opening&&!next.finished&&
    !Number.isFinite(previous.disconnected)&&!Number.isFinite(previous.pausedAt)&&
    Number.isFinite(previous.start)&&Number.isFinite(next.start)&&next.start>previous.start)
  return {...last,[previous.turn]:(next.start-previous.start)/1000};
 return last;
}
export function spectatorClock(s,serverNow,last={}){
 if(!s)return null;
 const known=Number.isFinite(serverNow), pause=[s.disconnected,s.pausedAt].filter(Number.isFinite);
 const live=known&&Number.isFinite(s.start)&&!s.finished&&!s.opening&&s.turn;
 const used=live?Math.max(0,((pause.length?Math.min(serverNow,...pause):serverNow)-s.start)/1000):null;
 const reconnect=known&&!s.finished&&Number.isFinite(s.disconnected)?Math.max(0,((Number.isFinite(s.disconnectDeadline)?s.disconnectDeadline:s.disconnected+RECONNECT_WINDOW_MS)-serverNow)/1000):null;
 return {turn:live?s.turn:null,used,paused:!s.finished&&pause.length>0,disconnectedSide:s.disconnectedSide,
  reconnect,turnLeft:used===null?null:Math.max(0,TURN_ALLOWANCE_MS/1000-used),
  players:Object.fromEntries(['w','b'].map(id=>[id,{
   bank:s.bank[id]===null?null:Math.max(0,s.bank[id]-(s.turn===id&&used!==null?Math.max(0,used-TURN_ALLOWANCE_MS/1000):0)),
   last:last[id]??null,
   connected:s.finished?null:s.disconnectedSide===id&&reconnect!==null?false:
    s.connection[id]==='connected'?true:s.connection[id]==='disconnected'?false:null,
  }]))};
}
