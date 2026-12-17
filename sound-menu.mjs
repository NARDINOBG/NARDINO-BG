import {previewMoveSound,stopChessPreview} from './chess/sound.mjs?v=controls5';
import {SOUND_KEYS,volumePercent,saveVolume,previewSound,stopPreview} from './audio-settings.mjs?v=chess5';
const labels={
 intro:['Intro melody','ملودی ورود (Tap to Go)'],dice:['Dice roll','ریختن تاس'],checker:['Checker movement','حرکت مهره‌ها'],cards:['Dealing cards','ورق دادن و گرفتن'],
 cardPlay:['Playing a card','انداختن ورق روی میز'],cardCollect:['Collecting a trick','جمع‌کردن ورق‌های یک دور'],
 handScore:['Hand to the scoreboard','رفتن دست به امتیازشمار'],
 chipPlace:['Chips on the table','گذاشتن چیپ روی میز'],chipAllIn:['All-in chips','ریختن چیپ‌های آل‌این'],chipCollect:['Collecting chips','جمع‌کردن چیپ‌ها'],
 pokerCheck:['Poker check · two taps','چک پوکر · دو ضربهٔ انگشت'],pokerFold:['Poker fold · tossing cards','فولد پوکر · انداختن ورق‌ها'],
 chessMove:['Chess piece movement','حرکت مهره‌های شطرنج']
};
const drawer=document.getElementById('mainDrawer'),panel=document.getElementById('soundSettings'),groups=panel.querySelectorAll('[data-sound-group]');

const make=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||''});
const local=(en,fa)=>document.documentElement.lang.toLowerCase().startsWith('fa')?fa:en;
function cancel(){
 stopPreview();stopChessPreview();
}
function paint(){
 panel.querySelector('summary').textContent=local('Sounds','صداها');
 panel.querySelector('h3').textContent=local('Game sounds','صدای بازی‌ها');
 for(const k of SOUND_KEYS){
  const row=panel.querySelector('[data-key="'+k+'"]');
  row.querySelector('.sound-name').textContent=local(...labels[k]);
  row.querySelector('button').textContent=local('Play','پخش');
  row.querySelector('button').setAttribute('aria-label',local('Play sample: ','پخش نمونهٔ ')+local(...labels[k]));
 }
}
for(const k of SOUND_KEYS){
 const row=make('div');row.className='sound-row';row.dataset.key=k;
 const range=Object.assign(make('input'),{id:'sound-'+k,type:'range',min:'0',max:'100',step:'1',value:String(volumePercent(k))});
 const label=make('label');label.htmlFor=range.id;label.className='sound-name';
 const out=make('output',range.value+'%');out.setAttribute('for',range.id);
 const play=make('button');play.type='button';
 const audition=(restart)=>{
  if(k==='chessMove'){stopPreview();void previewMoveSound(restart);}
  else{stopChessPreview();void previewSound(k,range.value,restart);}
 };
 const change=()=>{
  saveVolume(k,range.value);out.value=range.value+'%';
  range.setAttribute('aria-valuetext',out.value);
 };
 range.addEventListener('input',()=>{
  change();audition(false);
 });
 range.addEventListener('change',()=>{
  change();audition(true);
 });
 play.addEventListener('click',()=>{audition(true);});
 row.append(label,out,range,play);groups[k==='intro'?0:1].append(row);change();
}
paint();
document.addEventListener('languagechange',paint);
panel.addEventListener('toggle',()=>{if(!panel.open)cancel();});
drawer.addEventListener('toggle',()=>{if(!drawer.open)cancel();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();});
