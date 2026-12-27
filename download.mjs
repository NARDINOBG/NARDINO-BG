// Only verified, officially published store listing URLs belong here.
const stores=Object.freeze({ios:null,android:null});
const params=new URLSearchParams(location.search);
let language=params.get('lang');if(!language)try{language=localStorage.getItem('nardino-language');}catch{}
const fa=language==='fa', l=(en,per)=>fa?per:en;
document.documentElement.lang=fa?'fa':'en';document.documentElement.dir=fa?'rtl':'ltr';
document.querySelector('h1').textContent=l('Download App','دانلود اپ');
document.title=l('NARDINO · Download App','ناردینو · دانلود اپ');
document.getElementById('intro').textContent=l('Get NARDINO on your device or play on the web.','ناردینو رو روی دستگاهت داشته باش یا توی مرورگر بازی کن.');
const ua=navigator.userAgent;
const platform=/Android/i.test(ua)?'android':/iPhone|iPad|iPod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)?'ios':'desktop';
const app=document.getElementById('app'), play=document.getElementById('play'), notice=document.getElementById('install-note');
play.textContent=l('Play on the web','بازی در مرورگر');
if(fa){const url=new URL(play.href);url.searchParams.set('lang','fa');play.href=url.href;}
app.textContent=l('App','اپ');app.hidden=false;
let installer;
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installer=event;});
app.addEventListener('click',async()=>{
 const listing=stores[platform];
 if(listing){location.assign(listing);return;}
 if(installer){
  const prompt=installer;installer=null;
  try{await prompt.prompt();return;}catch{}
 }
 notice.textContent=platform==='ios'
  ?l('Until the App Store release, open NARDINO in Safari and choose Share → Add to Home Screen.','تا انتشار در اپ‌استور، ناردینو رو در سافاری باز کن و از Share، گزینهٔ Add to Home Screen رو بزن.')
  :platform==='android'
   ?l('Until the Google Play release, open NARDINO in Chrome and choose Install app or Add to Home screen.','تا انتشار در گوگل‌پلی، ناردینو رو در کروم باز کن و Install app یا Add to Home screen رو بزن.')
   :l('Play NARDINO on the web. On Mac, Safari can add it to the Dock from the File menu.','فعلاً ناردینو رو توی مرورگر بازی کن. توی مک، از منوی File سافاری می‌تونی Add to Dock رو بزنی.');
});
