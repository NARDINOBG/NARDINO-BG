function calendarDate(year,month,day){
 return [String(year).padStart(4,'0'),String(month).padStart(2,'0'),String(day).padStart(2,'0')].join('-');
}

export function birthDateLimits(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-AU',{
  timeZone:'Australia/Melbourne',year:'numeric',month:'numeric',day:'numeric'
 }).formatToParts(now);
 const {year,month,day}=Object.fromEntries(parts.map(({type,value})=>[type,Number(value)]));
 const adultYear=year-18;
 const lastDay=new Date(Date.UTC(adultYear,month,0)).getUTCDate();
 return {today:calendarDate(year,month,day),latestAdultDate:calendarDate(adultYear,month,Math.min(day,lastDay))};
}

export function checkBirthDate(value,now=new Date()){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith('0000-'))return 'invalid';
 const date=new Date(value+'T00:00:00Z');
 if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value)return 'invalid';
 const {today,latestAdultDate}=birthDateLimits(now);
 if(value>today)return 'future';
 if(value>latestAdultDate)return 'underage';
 return null;
}
