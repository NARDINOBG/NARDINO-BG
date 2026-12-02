export const TURN_MS=10000, BANK_MS=120000, CONNECTION_MS=180000, BREAK_MS=120000;
export const remaining=(until,now=Date.now())=>Math.max(0,until-now);
export function connectionBudget(){
 const budgets=Array(4).fill(CONNECTION_MS), disconnected=new Map();
 return {
  disconnected,
  leave(seat,now=Date.now()){
   if(!disconnected.has(seat))disconnected.set(seat,now+budgets[seat]);
  },
  return(seat,now=Date.now()){
   if(!disconnected.has(seat))return;
   budgets[seat]=remaining(disconnected.get(seat),now);
   disconnected.delete(seat);
  },
  expired(now=Date.now()){
   return [...disconnected].filter(([,until])=>until<=now).sort((a,b)=>a[1]-b[1])[0]?.[0];
  }
 };
}
