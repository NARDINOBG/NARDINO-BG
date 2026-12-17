const day=86400;
function addMonthsUTC(ms,count){
 const base=new Date(ms), date=base.getUTCDate();
 base.setUTCDate(1);base.setUTCMonth(base.getUTCMonth()+count);
 const end=new Date(base);end.setUTCMonth(end.getUTCMonth()+1,0);
 base.setUTCDate(Math.min(date,end.getUTCDate()));return +base;
}
// UTC calendar years/months (Feb and leap years included), followed by exact
// remaining day/hour/minute/second units. Clock and deadlines use server time.
export function spectatorCountdown(startsAt,now){
 if(!Number.isFinite(startsAt)||!Number.isFinite(now))return null;
 const left=startsAt-now;
 if(left<=0)return {stage:'holding',units:[0,0,0,0,0,0]};
 const end=new Date(startsAt),start=new Date(now);
 let months=Math.max(0,(end.getUTCFullYear()-start.getUTCFullYear())*12+end.getUTCMonth()-start.getUTCMonth());
 let anchor=addMonthsUTC(now,months);
 if(anchor>startsAt&&months>0){months--;anchor=addMonthsUTC(now,months);}
 const seconds=Math.max(0,Math.ceil((startsAt-anchor)/1000));
 return {stage:left<=300000?'final':left<=600000?'ready':'scheduled',
  units:[Math.floor(months/12),months%12,Math.floor(seconds/day),Math.floor(seconds%day/3600),Math.floor(seconds%3600/60),seconds%60]};
}
