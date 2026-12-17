import {languages,academyUI} from './academy-locales.mjs';
const english={
 "ناردینو ": " میز تمرین حکم|NARDINO · Hokm",
 "میز تمرین حکم": "Hokm",
 "رنگ زمینه": "Table color",
 "سبز زمردی": "Emerald",
 "آبی کلاسیک": "Classic blue",
 "ذغالی تیره": "Charcoal",
 "طرح پشت ورق": "Card back",
 "زرشکی": "Burgundy",
 "فیروزه‌ای": "Turquoise",
 "سرمه‌ای": "Navy",
 "برای زمینهٔ آبی، پشت‌ورق زرشکی یا سرمه‌ای انتخاب کن.": "Choose burgundy or navy for the blue table.",
 "طرح روی ورق": "Card face",
 "ناردینو": "NARDINO",
 "ساده": "Simple",
 "بستن": "Close",
 "انتخاب این طرح": "Select this design",
 "نوع بازی": "Game mode",
 "حکم معمولی": "Classic Hokm",
 "سرس (سراس)": "Sars",
 "نرس": "Nars",
 "آس‌نرس": "Ace Nars",
 "زمان بازی": "Turn timer",
 "بازی خودکار بعد از ۱۰ ثانیه": "Auto-play after 10 seconds",
 "بانک زمان هر بازیکن برای کل ست دو دقیقه است": "Each player has a two-minute time bank per set.",
 "ورود به میز": "Enter table",
 "تنظیم میز": "Settings",
 "توقف": "Pause",
 "پیام": "Chat",
 "برای ضبط نگه دار": "Hold to record",
 "میکروفن، برای ضبط نگه دار": "Microphone, hold to record",
 "باکس پیام": "Chat panel",
 "محل رها کردن ورق": "Card drop area",
 "صدای بازی": "Game sound",
 "ورق‌های شما": "Your hand",
 "شبیه‌سازی قطع اتصال": "Simulate disconnection",
 "مهرداد": "Mehrdad",
 "جلال": "Jalal",
 "فرهاد": "Farhad",
 "رضا": "Reza",
 "پیک": "Spades",
 "دل": "Hearts",
 "خاج": "Clubs",
 "خشت": "Diamonds",
 "زمان اتصال تمام شد": "Reconnection time expired",
 "در حال اتصال دوباره · ": "Reconnecting · ",
 "، ": ", ",
 "توقف موقت · ": "Paused · ",
 "ادامه": "Resume",
 "اتصال ": "Reconnect ",
 "توقف ": "Pause ",
 "بانک زمان ": "Time bank ",
 "بانک زمان تمام شد": "Time bank expired",
 "دست بعد": "Next hand",
 "شروع دست": "First hand",
 "جلال و رضا": "Jalal & Reza",
 "مهرداد و فرهاد": "Mehrdad & Farhad",
 "حاکم": "Hakem",
 " ورق": " cards",
 "حکم": "Trump",
 "خالِ بازی": "Led suit",
 "در حال بر زدن ورق‌ها": "Shuffling cards",
 "قرعهٔ حاکم · ": "Hakem draw · ",
 "از روی پنج ورق، حکم را انتخاب کن": "Choose trump from your five cards",
 "حاکم در حال انتخاب حکم است": "The Hakem is choosing trump",
 "تیم قرمز": "Red team",
 "تیم آبی": "Blue team",
 " امتیاز": " points",
 "برندهٔ دور · ": "Trick winner · ",
 " · ست را بردی": " · You won the set",
 " · برندهٔ ست": " · Set winner",
 "مسابقهٔ تازه": "New match",
 "ورق مجاز را بکش و روی میز رها کن": "Drag a legal card onto the table",
 "نوبت ": "Turn · ",
 "نمایش ورق‌ها": "View cards",
 "حاکم یک خال انتخاب می‌کند. آس بالاترین ورق است.": "The Hakem chooses trump. Aces are high.",
 "بدون خال حکم. آس بالاترین و ۲ پایین‌ترین است.": "No trump. Aces are high and twos are low.",
 "بدون خال حکم. ۲ بالاترین و آس پایین‌ترین است.": "No trump. Twos are high and aces are low.",
 "بدون خال حکم. آس بالاترین است، بعد ۲، ۳ تا شاه.": "No trump. Ace is highest, followed by two through king.",
 "قطع ": "Disconnect ",
 "وصل ": "Reconnect ",
 "خوب بازی کردی": "Well played",
 "برش خوبی بود": "Nice trump",
 "دمت گرم یار": "Thanks, partner",
 "چه دستی!": "What a hand!",
 "موفق باشی": "Good luck",
 "خنده": "Laugh",
 "گریه": "Cry",
 "عصبانیت": "Anger",
 "تعجب": "Surprise",
 "لایک": "Like",
 "قلب": "Heart",
 "برای ضبط نگه دار · حداکثر پنج ثانیه": "Hold to record, up to five seconds",
 "پخش آزمایشی روی این دستگاه": "Playing back on this device",
 "برای شنیدن ضبط، دکمهٔ پخش را بزن.": "Press Play to hear your recording.",
 "در حال ضبط · برای پایان رها کن": "Recording · Release to stop",
 "میکروفن در دسترس نیست. دسترسی مرورگر را بررسی کن.": "Microphone unavailable. Check browser permissions.",
 "پخش": "Play",
 "پخش صدا در دسترس نیست.": "Audio playback unavailable.",
 "روشن کردن صدای بازی": "Unmute game sound",
 "قطع صدای بازی": "Mute game sound"
};
const menuLabels={
 ar:['الحساب','جهات الاتصال','اتصل بنا','الملاحظات','المكتبة','الإدارة','مشاركة','اللغة','الطاولة','ألعاب الورق'],
 tr:['Hesap','Kişiler','Bize ulaşın','Geri bildirim','Kütüphane','Yönetim','Paylaş','Dil','Tavla','Kart oyunları'],
 de:['Konto','Kontakte','Kontakt','Feedback','Bibliothek','Verwaltung','Teilen','Sprache','Backgammon','Kartenspiele'],
 fr:['Compte','Contacts','Nous contacter','Avis','Bibliothèque','Administration','Partager','Langue','Backgammon','Jeux de cartes'],
 es:['Cuenta','Contactos','Contáctanos','Comentarios','Biblioteca','Administración','Compartir','Idioma','Backgammon','Juegos de cartas'],
 it:['Account','Contatti','Contattaci','Feedback','Biblioteca','Amministrazione','Condividi','Lingua','Backgammon','Giochi di carte'],
 ru:['Аккаунт','Контакты','Связаться с нами','Отзывы','Библиотека','Управление','Поделиться','Язык','Нарды','Карточные игры'],
 zh:['账户','联系人','联系我们','反馈','资料库','管理','分享','语言','西洋双陆棋','纸牌游戏'],
 pt:['Conta','Contactos','Fale connosco','Comentários','Biblioteca','Administração','Partilhar','Idioma','Gamão','Jogos de cartas'],
 fa:['حساب کاربری','فهرست دوستان','تماس با ما','بازخورد','کتابخانه','مدیریت','اشتراک‌گذاری','زبان','تخته‌نرد','بازی‌های کارتی']
};
menuLabels.fa[10]='اخبار و اعلانات';
let language='en';
try{const saved=localStorage.getItem('nardino-language');if(Object.hasOwn(languages,saved))language=saved;}catch{}
const routeLanguage=new URLSearchParams(location.search).get('lang');
if(Object.hasOwn(languages,routeLanguage)&&!localStorage.getItem('nardino-language'))language=routeLanguage;
export const t=text=>language==='fa'?text:(english[text]??text);
export const bilingual=(en,fa)=>language==='fa'?fa:en;
const originals=new WeakMap();
const menuOriginals=new WeakMap();
function apply(){
 for(const select of document.querySelectorAll('select.language')){if(!select.closest('.menu-language-row')){const control=select.closest('label')||select;control.hidden=true;control.style.setProperty('display','none','important');}}
 document.documentElement.lang=language;
 document.documentElement.dir='ltr';
 document.documentElement.style.direction='ltr';
 for(const node of document.querySelectorAll('[data-fa],[data-fa-aria-label],[data-fa-title]')){
  if(!originals.has(node))originals.set(node,{text:node.textContent,label:node.getAttribute('aria-label'),title:node.title});
  const original=originals.get(node);
  if(node.dataset.fa!==undefined)node.textContent=bilingual(original.text,node.dataset.fa);
  if(node.dataset.faAriaLabel)node.setAttribute('aria-label',bilingual(original.label,node.dataset.faAriaLabel));
  if(node.dataset.faTitle)node.title=bilingual(original.title,node.dataset.faTitle);
 }
 for(const node of document.querySelectorAll('[data-menu-label]')){
  if(!menuOriginals.has(node))menuOriginals.set(node,node.textContent);
  node.textContent=menuLabels[language]?.[Number(node.dataset.menuLabel)]??menuOriginals.get(node);
 }
 document.querySelectorAll('[data-academy-ui]').forEach(node=>{
  if(language==='fa'&&node.dataset.fa)return;
  const label=(academyUI[language]??academyUI.en)[Number(node.dataset.academyUi)];
  node.textContent=node.dataset.academyGame ? node.dataset.academyGame+' · '+label : label;
 });
 document.querySelectorAll('select.language').forEach(node=>node.value=language);
}
for(const node of document.querySelectorAll('[data-menu-label]'))menuOriginals.set(node,node.textContent);
apply();
for(const node of document.querySelectorAll('.language')){
 node.onchange=()=>{
  language=node.value;
  const url=new URL(location.href);
  if(url.searchParams.has('lang')){
   url.searchParams.set('lang',language);
   history.replaceState(history.state,'',url);
  }
  try{localStorage.setItem('nardino-language',language);localStorage.setItem('nardino_lang',language);}catch{}
  apply();
  document.dispatchEvent(new Event('languagechange'));
 };
}
