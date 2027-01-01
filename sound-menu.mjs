import {entryLanguage,entryText,entryCount} from './entry-ui-locales.mjs?v=765';
import {createMacSoundPreview} from './sound-preview-mac.mjs?v=734';
import {createJoinMediaAlarm} from './backgammon-online/join-media-alarm.mjs?v=534';
import {volumePercent,saveVolume,previewSound,stopPreview,installGameAudio} from './audio-settings.mjs?v=749';
installGameAudio();

const sounds={
  matchRequest:['Game request','درخواست بازی','When someone asks to join your online room.','وقتی کسی درخواست ورود به اتاق آنلاین تو می‌دهد.'],
  dice:['Dice roll','ریختن تاس'],checker:['Checker movement','حرکت مهره'],
  checkerHit:['Hitting a checker','زدن مهره','When an opposing checker is sent to the bar.','وقتی مهرهٔ حریف زده می‌شود و به وسط تخته می‌رود.'],
  checkerBearOff:['Bearing off','جمع‌کردن مهره','When a checker drops into the tray.','وقتی مهره از تخته خارج می‌شود و توی سینی می‌افتد.'],
  victory:['Winning sound','صدای برد'],defeat:['Losing sound','صدای باخت'],timerWarning:['Timer warning','هشدار زمان']
};
const drawer=document.getElementById('mainDrawer'),panel=document.getElementById('soundSettings');
const body=panel.querySelector('.sound-body');
const make=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||''});
const local=(en,fa)=>entryText(entryLanguage(),en,fa);
const translated=[];
const platform=navigator.userAgentData?.platform||navigator.platform||'';
const desktopMac=/Mac/.test(platform+' '+navigator.userAgent)&&(navigator.maxTouchPoints||0)<2;
const macPreview=desktopMac?createMacSoundPreview():null;
const requestSound=macPreview?null:createJoinMediaAlarm(()=>volumePercent('matchRequest'));
let requestPreview=0;
function cancel(){++requestPreview;macPreview?.stop();requestSound?.stopPreview();stopPreview();}
function bind(element,words){translated.push(()=>{element.textContent=local(...words)});return element;}
function add(parent,k,words){
 const row=make('div');row.className='sound-row';row.dataset.key=k;
 const range=Object.assign(make('input'),{id:'sound-'+k,type:'range',min:'0',max:'100',step:'1',value:String(volumePercent(k))});
 const label=bind(make('label'),words);label.htmlFor=range.id;label.className='sound-name';
 const out=make('output',range.value+'%');out.setAttribute('for',range.id);
 const audition=(restart)=>{
  const value=Number(range.value);
  if(macPreview){
   if(!value){cancel();return;}
   const revision=++requestPreview;
   macPreview.play(k,value,()=>{
    if(requestPreview===revision)void previewSound(k,value,false);
   });
   return;
  }
  if(k==='matchRequest'&&requestSound){
   const revision=++requestPreview;
   stopPreview();
   if(!Number(range.value)){requestSound.stopPreview();return;}
   void requestSound.preview().then(played=>{
    if(!played&&requestPreview===revision)void previewSound(k,range.value,restart);
   });
  }
  else{++requestPreview;requestSound?.stopPreview();void previewSound(k,range.value,restart);}
 };
 const change=(persist=false)=>{
  if(persist)saveVolume(k,range.value);
  out.value=range.value+'%';range.setAttribute('aria-valuetext',out.value);range.style.setProperty('--sound-fill',out.value);
 };
 range.addEventListener('input',()=>{change(true);audition(false);});
 range.addEventListener('change',()=>{change(true);audition(true);});
 row.append(label,out);
 if(words.length>2){const hint=bind(make('small'),words.slice(2));hint.className='sound-hint';hint.id=range.id+'-hint';range.setAttribute('aria-describedby',hint.id);row.append(hint);}
 row.append(range);parent.append(row);change();
}
bind(panel.querySelector('summary'),['Sounds','صداها']);
add(body,'intro',['Intro melody','ملودی ورود (Tap to Go)']);
for(const [key,words] of Object.entries(sounds))add(body,key,words);
function paint(){for(const refresh of translated)refresh();}
paint();
document.addEventListener('languagechange',paint);
panel.addEventListener('toggle',()=>{if(!panel.open)cancel();});
drawer?.addEventListener('toggle',()=>{if(!drawer.open)cancel();});
const entryTools=panel.closest('#lab-entry-tools-menu');
if(entryTools)new MutationObserver(()=>{if(entryTools.inert)cancel();}).observe(entryTools,{attributeFilter:['inert']});
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();});
