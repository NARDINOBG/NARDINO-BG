export const minute=60000;
export const computerNames=['Nardino Training','Nardino Training','Nardino Master'];
export function roomWait(createdAt,now=Date.now()){
 const start=Date.parse(createdAt);
 if(!Number.isFinite(start))return null;
 const elapsed=Math.max(0,now-start);
 return {elapsed,offer:Math.min(3,Math.floor(elapsed/minute)),closedToJoins:elapsed>=3*minute,finalExpired:elapsed>=3*minute+20000};
}
export function waitLabel(elapsed){
 const seconds=Math.min(180,Math.floor(elapsed/1000));
 return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}
