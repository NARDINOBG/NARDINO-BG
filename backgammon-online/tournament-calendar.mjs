import {local} from '/NARDINO-BG/backgammon-shell.mjs?v=support-categories-2';

export const formatName=kind=>({
 league:local('Round robin','لیگ دوره‌ای'),
 double_elimination:local('Double elimination','دوحذفی'),
 single_elimination:local('Single elimination','تک‌حذفی')
})[kind]||'';
export const matchName=target=>target===1?local('Single game','تک‌دست'):
 target===5?local('5-point match (5:9)','مسابقهٔ ۵ امتیازی (۵:۹)'):
 target?local(target+'-point match','مسابقهٔ '+target+' امتیازی'):'';
export function tournamentTime(value,timeZone){
 if(!Number.isFinite(Date.parse(value)))return '—';
 return new Intl.DateTimeFormat(document.documentElement.lang,{
  year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone,timeZoneName:'short'
 }).format(new Date(value));
}
