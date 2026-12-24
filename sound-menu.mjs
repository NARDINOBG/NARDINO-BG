import {createJoinMediaAlarm} from './backgammon-online/join-media-alarm.mjs?v=1';
import {previewMoveSound,stopChessPreview} from './chess/sound.mjs?v=volume20';
import {volumePercent,saveVolume,previewSound,stopPreview,installGameAudio} from './audio-settings.mjs?v=audio-repair1';
installGameAudio();

const sections=[
 {title:['Backgammon','تخته‌نرد'],sounds:{
  matchRequest:['Game request','درخواست بازی','When someone asks to join your online room.','وقتی کسی درخواست ورود به اتاق آنلاین تو می‌دهد.'],
  dice:['Dice roll','ریختن تاس'],checker:['Checker movement','حرکت مهره'],
  checkerHit:['Hitting a checker','زدن مهره','When an opposing checker is sent to the bar.','وقتی مهرهٔ حریف زده می‌شود و به وسط تخته می‌رود.'],
  checkerBearOff:['Bearing off','جمع‌کردن مهره','When a checker drops into the tray.','وقتی مهره از تخته خارج می‌شود و توی سینی می‌افتد.']
 }},
 {title:['Chess','شطرنج'],sounds:{
  chessMove:['Piece movement','حرکت مهره'],chessCheck:['Check','کیش'],chessMate:['Checkmate','کیش‌ومات']
 }},
 {title:['Card Games','بازی‌های کارتی'],sounds:{
  cards:['Dealing cards','ورق دادن و گرفتن'],
  cardPlay:['Playing a card','انداختن ورق روی میز','Hokm and Shlem','حکم و شلم'],
  cardCollect:['Collecting a trick','جمع‌کردن ورق‌های یک دور','Hokm and Shlem','حکم و شلم'],
  handScore:['Tricks to the scoreboard','انتقال دست به امتیازشمار'],
  chipPlace:['Chips on the table','گذاشتن چیپ روی میز','Poker and Blackjack','پوکر و بیست‌ویک'],
  chipAllIn:['All-in chips','ریختن چیپ‌های آل‌این','Poker','پوکر'],
  chipCollect:['Collecting chips','جمع‌کردن چیپ‌ها'],
  pokerCheck:['Check · two taps','چک · دو ضربهٔ انگشت','Poker','پوکر'],
  pokerFold:['Fold · tossing cards','فولد · انداختن ورق‌ها','Poker','پوکر']
 }}
];
const drawer=document.getElementById('mainDrawer'),panel=document.getElementById('soundSettings');
const body=panel.querySelector('.sound-body');
const make=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||''});
const local=(en,fa)=>document.documentElement.lang.toLowerCase().startsWith('fa')?fa:en;
const translated=[];
const requestSound=createJoinMediaAlarm(()=>volumePercent('matchRequest'));
let requestPreview=0;
function cancel(){++requestPreview;requestSound?.stopPreview();stopPreview();stopChessPreview();}
function bind(element,words){translated.push(()=>{element.textContent=local(...words)});return element;}
function add(parent,k,words){
 const row=make('div');row.className='sound-row';row.dataset.key=k;
 const range=Object.assign(make('input'),{id:'sound-'+k,type:'range',min:'0',max:'100',step:'1',value:String(volumePercent(k))});
 const label=bind(make('label'),words);label.htmlFor=range.id;label.className='sound-name';
 const out=make('output',range.value+'%');out.setAttribute('for',range.id);
 const play=bind(make('button'),['Play','پخش']);play.type='button';
 translated.push(()=>play.setAttribute('aria-label',local('Play sample: ','پخش نمونهٔ ')+local(...words)));
 const audition=(restart)=>{
  if(k==='matchRequest'&&requestSound){
   const revision=++requestPreview;
   stopPreview();stopChessPreview();
   if(!Number(range.value)){requestSound.stopPreview();return;}
   void requestSound.preview().then(played=>{
    if(!played&&requestPreview===revision)void previewSound(k,range.value,restart);
   });
  }
  else if(k==='chessMove'){++requestPreview;requestSound?.stopPreview();stopPreview();void previewMoveSound(restart);}
  else{++requestPreview;requestSound?.stopPreview();stopChessPreview();void previewSound(k,range.value,restart);}
 };
 const change=(persist=false)=>{
  if(persist)saveVolume(k,range.value);
  out.value=range.value+'%';range.setAttribute('aria-valuetext',out.value);
 };
 range.addEventListener('input',()=>{change(true);audition(false);});
 range.addEventListener('change',()=>{change(true);audition(true);});
 play.addEventListener('click',()=>{audition(true);});
 row.append(label,out);
 if(words.length>2){const hint=bind(make('small'),words.slice(2));hint.className='sound-hint';hint.id=range.id+'-hint';range.setAttribute('aria-describedby',hint.id);row.append(hint);}
 row.append(range,play);parent.append(row);change();
}
bind(panel.querySelector('summary'),['Sounds','صداها']);
add(body,'intro',['Intro melody','ملودی ورود (Tap to Go)']);
for(const {title,sounds} of sections){
 const group=make('details');group.className='sound-group';
 group.append(bind(make('summary'),title));
 const rows=make('div');rows.className='sound-group-rows';group.append(rows);
 for(const [k,words] of Object.entries(sounds))add(rows,k,words);
 group.addEventListener('toggle',()=>{if(!group.open)cancel();});
 body.append(group);
}
function paint(){for(const refresh of translated)refresh();}
paint();
document.addEventListener('languagechange',paint);
panel.addEventListener('toggle',()=>{if(!panel.open)cancel();});
drawer.addEventListener('toggle',()=>{if(!drawer.open)cancel();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();});
