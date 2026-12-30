export function supportPage(path, search='') {
 const p=path.toLowerCase().replace(/^\/nardino-bg(?=\/|$)/,'');
 const q=new URLSearchParams(search);
 if(p.includes('shop'))return {game:'nardino',view:'shop'};
 if(p.includes('history'))return {game:p.includes('backgammon')?'backgammon':'nardino',view:'history'};
 if(p.startsWith('/chess/')) return {game:'chess',view:p.includes('tournaments')?'tournament':p.includes('history')?'history':p.includes('guide')?'rules':(q.has('invite')||q.get('view')==='invite')?'invitation':q.has('room')||q.get('view')==='match'?'match':q.get('view')==='play'?'daily':q.get('view')==='rooms'?'lobby':'menu'};
 if(p.startsWith('/backgammon-online/')) return {game:'backgammon',view:p.includes('watch')?'spectator':p.includes('tournament')?'tournament':p.includes('match')?'match':p.includes('join-pending')?'request':p.includes('invitations')||p.includes('friendly-room')?'invitation':'lobby'};
 if(p.includes('backgammon'))return {game:'backgammon',view:p.includes('board')?'daily':p.includes('history')?'history':'menu'};
 if(p.includes('blackjack'))return {game:'blackjack',view:'cards'};
 if(p.includes('poker'))return {game:'poker',view:p.includes('table')?'match':p.includes('rules')?'rules':'cards'};
 if(p.includes('hokm'))return {game:'hokm',view:'cards'};
 if(p.includes('shalam'))return {game:'shalam',view:'cards'};
 if(p.includes('card-games'))return {game:'card-games',view:'menu'};
 return {game:'nardino',view:p.includes('account')?'account':p.includes('legal')?'rules':p.includes('tournaments')?'tournament':'menu'};
}
export function quickAnswer(kind,context,fa) {
 const l=(en,f)=>fa?f:en;
 if(kind==='connection'){
  if(context.online===false)return l('This device reports that it’s offline. Reconnect to Wi-Fi or mobile data and return to the game. Don’t start another match.','این دستگاه خودش را آفلاین گزارش می‌کند. اینترنت را دوباره وصل کن و به همان بازی برگرد. بازی تازه‌ای شروع نکن.');
  if(['cards','daily','menu','rules','history','account','tournament'].includes(context.view))return l('This device reports that it is online. That does not confirm the game service is reachable. Try the checks for this page, or report the problem without closing your game.','دستگاه خودش رو آنلاین گزارش می‌کنه، ولی این دسترسی به سرور بازی رو تأیید نمی‌کنه. گزینه‌های همین صفحه رو امتحان کن یا بدون بستن بازی، مشکل رو گزارش کن.');
  return l('This device reports a network connection. That doesn’t confirm the game server is reachable. If the board is frozen, return to the same match and report what you saw if it stays frozen.','دستگاه به شبکه وصل است، ولی این به‌تنهایی دسترسی به سرور بازی را تأیید نمی‌کند. اگر تخته گیر کرده، به همان بازی برگرد و اگر درست نشد گزارش بده.');
 }
 if(kind==='rooms'&&context.game==='chess')return l('In My Rooms → Expired, Edit lets you change settings. Re-list uses the same settings. An expired private room needs a new date and time and gets a fresh opponent link.','در My Rooms → Expired با Edit تنظیمات را عوض کن یا با Re-list همان تنظیمات را دوباره ثبت کن. برای اتاق خصوصی زمان تازه انتخاب می‌کنی و لینک دعوت تازه ساخته می‌شود.');
 if(kind==='rooms'&&context.game==='backgammon')return l('A public room waits 5 minutes. Expired public rooms still use a slot. Open My Rooms → Expired to Edit, Re-list, or Delete. A pending join request has its own 15-second window.','اتاق عمومی ۵ دقیقه باز می‌ماند. اتاق منقضی‌شده هنوز یک جا از سهمیه می‌گیرد. در My Rooms → Expired گزینه‌های Edit، Re-list و Delete هست. درخواست Join جداگانه ۱۵ ثانیه فرصت دارد.');
 return l('Tell us what you expected to happen and what actually happened. Don’t include passwords, payment data, or private invite links.','بنویس انتظار داشتی چه اتفاقی بیفتد و چه چیزی دیدی. رمز، اطلاعات پرداخت یا لینک دعوت خصوصی را وارد نکن.');
}

const topics={
 start:['How do I start a game?','چطور بازی را شروع کنم؟','Choose Play Now for a practice game, Play Online for online play, or Private Match for a friend.','Play Now را برای تمرین، Play Online برای بازی آنلاین یا Private Match برای دعوت دوست انتخاب کن.'],
 dice:['Why can’t I roll the dice?','چرا نمی‌توانم تاس بریزم؟','Check that it is your turn and all required moves from the previous roll are complete.','بررسی کن نوبت توست و حرکت‌های تاس قبلی تمام شده‌اند.'],
 settings:['How do I change game settings?','چطور تنظیمات بازی را عوض کنم؟','Open the game settings before starting a new match.','قبل از شروع مسابقه جدید تنظیمات بازی را باز کن.'],
 score:['How does the score work?','امتیاز بازی چطور حساب می‌شود؟','Open Nardino Rules for the scoring rules for the selected game.','قوانین ناردینو را برای امتیازدهی همین بازی باز کن.'],
 history:['Where is my match history?','تاریخچه بازی‌ها کجاست؟','Open your account and match history. Finished eligible matches have review options.','از بخش حساب و تاریخچه مسابقات، بازی‌های پایان‌یافته را ببین.'],
 report:['How do I report a problem?','چطور مشکل را گزارش کنم؟','Use Contact Support. Describe the issue and attach a screenshot if available.','Contact Support را باز کن، مشکل را توضیح بده و اگر داری اسکرین‌شات ضمیمه کن.'],
 shop:['How do I browse the shop?','چطور فروشگاه را ببینم؟','Choose a product category to browse physical items.','برای دیدن محصولات فیزیکی، دسته مورد نظر را انتخاب کن.'],

 startHokm:['The game won’t start','بازی شروع نمی‌شه','For a practice game, tap Play the system on the table. If you’re in a private room, check whether the other seats are filled and the host has started the game.','برای تمرین، روی میز «بازی با سیستم» رو بزن. اگر توی اتاق خصوصی هستی، ببین صندلی‌های لازم پر شده و میزبان بازی رو شروع کرده یا نه.'],
 playHokm:['I can’t play a card','نمی‌تونم ورق بندازم','First check whose turn it is and whether trump has been chosen. If you have a card of the suit that was led, you have to follow that suit. If a legal card still won’t play on your turn, report it.','اول ببین نوبت کیه و حکم انتخاب شده یا نه. اگه از خالِ شروع‌شده کارت داری، باید همون خال رو بازی کنی. اگه نوبت توئه و کارت مجاز هم بازی نمی‌شه، گزارشش کن.'],
 trump:['I can’t choose trump','نمی‌تونم حکم رو انتخاب کنم','Only the Hakem chooses trump. If you’re the Hakem, wait for the initial cards to be dealt and the suit picker to appear.','فقط حاکم خال حکم رو انتخاب می‌کنه. اگه حاکمی، صبر کن کارت‌های اول پخش بشن و گزینهٔ انتخاب خال بیاد.'],
 bid:['I can’t bid','نمی‌تونم پیشنهاد بدم','Check that the game is still in bidding and that it’s your turn. If it is your turn, an accepted bid normally has to beat the current one; otherwise you can pass.','ببین بازی هنوز تو مرحلهٔ حراج هست و نوبت توئه یا نه. اگه نوبت توئه، پیشنهاد جدید باید از پیشنهاد فعلی بالاتر باشه؛ وگرنه می‌تونی پاس بدی.'],
 playShelem:['I can’t play a card','نمی‌تونم ورق بندازم','Check if bidding and setup are finished and it’s your turn. If you have a card of the suit led, follow that suit. Report it if the game still blocks a legal card.','ببین حراج و آماده‌سازی تموم شده و نوبت توئه یا نه. اگه از خال شروع‌شده کارت داری، همون خال رو بنداز. اگه کارت مجاز قبول نمی‌شه، گزارش بده.'],
 blackjackDeal:['The cards aren’t dealt','ورق‌ها پخش نمی‌شن','In Blackjack Training, select chips before dealing. After a hand ends, start the next deal instead of tapping Hit. If Deal still doesn’t work, note what the table shows.','توی تمرین ۲۱، قبل از پخش ورق ژتون انتخاب کن. بعد از پایان دست هم باید دست بعدی رو شروع کنی، نه اینکه Hit بزنی. اگه Deal کار نکرد، بنویس روی میز چی نشون می‌ده.'],
 blackjackTurn:['Hit or Stand is disabled','Hit یا Stand خاموشه','These actions are only available for your active hand. If the hand is over or the dealer is playing, wait for the next deal.','این دکمه‌ها فقط وقتی دستِ فعالت در حال بازیه روشنن. اگه دستت تموم شده یا دیلر داره بازی می‌کنه، صبر کن تا نوبت دست بعدی برسه.'],
 pokerTurn:['I can’t act at the table','نمی‌تونم توی میز بازی کنم','Check the player whose turn is highlighted. The buttons depend on the current bet and your stack; for example, Check is unavailable when you still owe a call.','ببین نوبت کدوم بازیکن مشخص شده. دکمه‌ها به شرط فعلی و ژتون‌هات بستگی دارن؛ مثلاً وقتی هنوز باید Call کنی، Check در دسترس نیست.'],
 join:['Join isn’t working','دکمهٔ Join کار نمی‌کنه','Check whether a join request is already pending. If you’ve sent one, wait for its result or cancel it before sending a new request. An expired room can no longer accept a join.','ببین درخواستی در حالت Pending هست یا نه. اگه خودت درخواست فرستادی، قبل از درخواست تازه منتظر جواب بمون یا لغوش کن. به اتاق منقضی‌شده هم دیگه نمی‌شه وارد شد.'],
 invite:['The invite won’t open','لینک دعوت باز نمی‌شه','Sign in on the device that opened the invitation. Use the newest opponent link: a cancelled, expired, or already claimed link won’t give another person the seat. Don’t paste the link in this chat.','روی همون دستگاهی که دعوت رو باز کردی وارد حساب شو. از آخرین لینک حریف استفاده کن؛ لینک لغوشده، منقضی‌شده یا قبلاً پذیرفته‌شده صندلی رو به نفر دیگه نمی‌ده. لینک رو توی این گفتگو نفرست.'],
 timer:['The countdown looks wrong','شمارش معکوس درست نیست','The countdown follows the scheduled start, not the moment someone accepts the invitation. If the board doesn’t open at the expected time, report what both players saw.','شمارش معکوس تا ساعت تعیین‌شده‌ست، نه از لحظه‌ای که کسی دعوت رو قبول می‌کنه. اگه تخته سر وقت باز نشد، گزارش بده هر دو بازیکن چی دیدن.'],
 chessMove:['I can’t move a piece','مهره‌م حرکت نمی‌کنه','Check whose turn it is. A move is not legal if it leaves your own king in check. If your side is to move and a legal move still fails, report what you saw.','اول نوبت رو نگاه کن. حرکتی که شاه خودت رو توی کیش بذاره مجاز نیست. اگه نوبت توئه و حرکت مجاز انجام نمی‌شه، گزارشش کن.'],
 boardSize:['Make the chessboard larger','تختهٔ شطرنج رو بزرگ‌تر کن','Tap the four-arrow button beside the top controls. Tap it again to restore the normal board size.','روی دکمهٔ چهارفلش کنار دکمه‌های بالا بزن. با زدن دوباره، تخته به اندازهٔ معمول برمی‌گرده.'],
 checker:['I can’t move a checker','مهرهٔ تخته‌نرد حرکت نمی‌کنه','Check it’s your turn and the dice are shown. If one of your checkers is on the bar, you have to bring it back before moving other checkers.','ببین نوبت توئه و تاس‌ها مشخصن. اگر مهره‌ات روی بار هست، اول باید همون رو وارد کنی، بعد می‌تونی مهره‌های دیگه رو حرکت بدی.'],
 reconnect:['I lost my online match screen','از صفحهٔ بازی آنلاین خارج شدم','If the match is still running, use the active-match or resume option rather than creating a new room. Stay signed in to the same account. The reconnect timer doesn’t reset every time.','اگه بازی هنوز در جریانه، به‌جای ساخت اتاق تازه با گزینهٔ ادامه به همون بازی برگرد. با همون حساب وارد شو. مهلت اتصال دوباره هر بار از اول شروع نمی‌شه.'],
 watch:['I can’t watch the game','نمی‌تونم بازی رو تماشا کنم','In Backgammon, View is for spectators, not the players. If View shows Full, another viewer needs to leave before a place opens. A private viewing link follows its own invitation rules.','در تخته‌نرد، View برای تماشاگره نه خود بازیکن‌ها. اگه Full زده، باید یه نفر از تماشاگرها خارج بشه تا جا باز شه. لینک تماشای خصوصی قوانین دعوت خودش رو داره.'],
 tournament:['Why won’t the tournament list open?','چرا فهرست تورنمنت باز نمی‌شه؟','If a bracket or category shows 0, there are no tournaments in that section to open. Check another category or check again later.','اگه کنار بخش عدد صفره، فعلاً تورنمنتی برای باز کردن نداره. یه دستهٔ دیگه رو ببین یا بعداً دوباره چک کن.'],
 account:['I can’t sign in','نمی‌تونم وارد حساب شم','Check the email address and use Forgot Password if needed. If the email hasn’t arrived, check spam and give it time before requesting another link. Don’t send your password or reset link here.','آدرس ایمیل رو چک کن و در صورت نیاز Forgot Password رو بزن. اگه ایمیل نرسید، اسپم رو نگاه کن و قبل از درخواست دوباره کمی صبر کن. رمز یا لینک بازیابی رو اینجا نفرست.'],
 connection:['The page froze or disconnected','صفحه گیر کرده یا قطع شده'],
 rooms:['I can’t create another room','اتاق جدید ساخته نمی‌شه'],
 myRooms:['Check my public rooms','اتاق‌های عمومی من رو چک کن'],
 rules:['Where are the rules?','قوانین کجاست؟','You can open the Nardino rules below without leaving this tab.','می‌تونی قوانین ناردینو رو با دکمهٔ پایین توی یه تب جدا باز کنی.']
};
export function helpOptions({game,view}) {
 const options=
  view==='shop'?['shop','account','connection','report','rules']:
  view==='history'?['history','score','account','connection','report']:
  view==='account'?['account','history','connection','report','rules']:
  view==='tournament'?['tournament','account','connection']:
  view==='invitation'?['invite','timer','connection']:
  view==='spectator'?['watch','connection','rules']:
  view==='lobby'||view==='request'?['join','rooms','myRooms','invite']:
  game==='hokm'?['startHokm','playHokm','trump','connection']:
  game==='shalam'?['bid','playShelem','connection','rules']:
  game==='blackjack'?['blackjackDeal','blackjackTurn','connection','rules']:
  game==='poker'?['pokerTurn','connection','rules']:
  game==='chess'&&view==='daily'?['chessMove','boardSize','connection','rules']:
  game==='chess'&&view==='match'?['chessMove','reconnect','connection']:
  game==='backgammon'&&view==='daily'?['checker','dice','settings','score','connection']:
  game==='backgammon'&&view==='match'?['checker','dice','reconnect','score','connection']:
  view==='rules'?['rules','connection','account']:
  game==='chess'||game==='backgammon'?['start','invite','settings','connection','rules']:
  ['account','connection','rules'];
 return [...new Set([...options,'report','connection','rules','account','settings','score','start'])].slice(0,5);
}
export function topicTitle(kind,fa){return topics[kind]?.[fa?1:0]??'';}
export function topicAnswer(kind,context,fa){return topics[kind]?.[fa?3:2]??quickAnswer(kind,context,fa);}
export function matchQuickTopic(text,context){
 const x=text.toLowerCase().normalize('NFKC').replace(/[\u200c\u200d]/g,' ').replace(/[كي]/g,c=>c==='ك'?'ک':'ی');
 const phrases={
  start:/start (a )?game|شروع بازی/,
  dice:/\broll\b|تاس.*(نمی|نمیشه)/,
  settings:/settings|تنظیمات/,
  score:/scor(e|ing)|امتیاز/,
  history:/history|تاریخچه/,
  report:/report (a )?(problem|bug)|گزارش (مشکل|ایراد)/,
  shop:/shop|فروشگاه/,
  startHokm:/won.t start|play the system|شروع نم|شروع نشد/,
  playHokm:/play (a |my )?card|ورق (نمی|نمیر)|کارت (نمی|نمیر)/,
  trump:/choose trump|select trump|انتخاب حکم|حکم رو انتخاب/,
  bid:/can.t bid|حراج|پیشنهاد (نمی|نمیشه)/,
  playShelem:/play (a |my )?card|ورق نمی|کارت نمی/,
  blackjackDeal:/deal (won.t|not)|cards aren.t dealt|پخش نم|ورق نمی/,
  blackjackTurn:/\bhit\b|\bstand\b|استند|هیت/,
  pokerTurn:/can.t (check|raise|call|act)|کال نمی|چک نمی|نوبت من/,
  join:/join (isn.t|won.t|not)|پندینگ|جوین.*(نمی|کار)/,
  invite:/invite (link|won.t)|دعوت.*(باز|کار نمی)|لینک.*(قبول|باز نمی)/,
  timer:/countdown|شمارش معکوس/,
  chessMove:/can.t move|مهره.*(حرکت نمی|تکون نمی)/,
  boardSize:/larger chess|board larger|تخته.*بزرگ/,
  checker:/can.t move|مهره.*(حرکت نمی|تکون نمی)/,
  reconnect:/return to (the |my )?(game|match)|ادامه بازی|برگرد.*بازی/,
  watch:/can.t watch|view (button|full)|تماشا.*(نمیشه|نمی|پر)/,
  tournament:/list open|فهرست تورنمنت|تورنمنت باز/,
  account:/forgot password|can.t sign in|رمز.*(یادم|فراموش)|وارد حساب نم/,
  connection:/\b(disconnect|disconnected|offline|frozen|froze)\b|قفل ک|قطع شد|گیر کرد|اینترنت قطع/,
  rooms:/\bexpired\b|\bre-list\b|اکسپایر|اتاق.*منقضی/,
  rules:/where (are|is) the rules|قوانین کجا/
 };
 return helpOptions(context).find(key=>phrases[key]?.test(x))??null;
}
