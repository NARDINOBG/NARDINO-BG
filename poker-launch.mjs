import {l,element,row,action} from './practice-ui.mjs';

const url=new URL(location.href);
const board=document.getElementById('pokerGame');
const mode=url.searchParams.get('mode');
const nine=url.searchParams.get('seats')==='9';
const title=document.getElementById('modeTitle');
if(nine)document.getElementById('pokerModeEmblem').src='./poker-nine-seat-emblem.webp';
function link(label,mode){
 const item=element('a',label,'poker-mode-link');
 const destination=new URL(url);
 destination.searchParams.set('mode',mode);
 item.href=destination.href;
 return item;
}
function render(){
 title.textContent=nine?l('Texas Hold’em · Nine seats','تگزاس هولدم · میز ۹ صندلی'):l('Texas Hold’em · Heads-up','تگزاس هولدم · هدزآپ');
 const system=link(l('Play with the system','بازی با سیستم'),'system');
 const choices=[system,link(l('Private room','اتاق خصوصی'),'private'),link(l('Public rooms','اتاق‌های عمومی'),'public')];
 if(mode==='system'&&nine){
  board.replaceChildren(row('poker-launch-system',
   element('h2',l('Play with the system','بازی با سیستم')),
   element('p',l('Choose the total number of players, including you.','تعداد کل بازیکن‌ها، با احتساب خودت، را انتخاب کن.')),
   row('poker-launch-options',...Array.from({length:8},(_,index)=>{
    const players=index+2;
    const choice=link(l(players+' players',players+' بازیکن'),'play');
    const destination=new URL(choice.href);destination.searchParams.set('count',players);
    choice.href=destination.href;return choice;
   }))));
 }else board.replaceChildren(row('poker-launch-options',...choices));
}
if(mode==='play'||mode==='system'&&!nine){
 document.getElementById('tableSound').hidden=false;
 document.querySelector('.poker-page').classList.add('poker-live');
 await import('./poker-table.mjs?v=individual-audio');
}else if(url.searchParams.has('room')||['private','public'].includes(mode)){
 render();
 await import('./private-table.mjs?v=individual-audio');
}else{
 render();
 document.addEventListener('languagechange',render);
}
