export function supportPage(path, search='') {
 const p=path.toLowerCase().replace(/^\/nardino-bg(?=\/|$)/,'');
 const q=new URLSearchParams(search);
 if(p.startsWith('/chess/')) return {game:'chess',view:p.includes('tournaments')?'tournament':p.includes('history')?'history':p.includes('guide')?'rules':q.has('invite')?'invitation':q.get('view')==='play'?'daily':q.get('view')==='rooms'?'lobby':'menu'};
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
  return l('This device reports a network connection. That doesn’t confirm the game server is reachable. If the board is frozen, return to the same match and report what you saw if it stays frozen.','دستگاه به شبکه وصل است، ولی این به‌تنهایی دسترسی به سرور بازی را تأیید نمی‌کند. اگر تخته گیر کرده، به همان بازی برگرد و اگر درست نشد گزارش بده.');
 }
 if(kind==='rooms'&&context.game==='chess')return l('In My Rooms → Expired, Edit lets you change settings. Re-list uses the same settings. An expired private room needs a new date and time and gets a fresh opponent link.','در My Rooms → Expired با Edit تنظیمات را عوض کن یا با Re-list همان تنظیمات را دوباره ثبت کن. برای اتاق خصوصی زمان تازه انتخاب می‌کنی و لینک دعوت تازه ساخته می‌شود.');
 if(kind==='rooms'&&context.game==='backgammon')return l('A public room waits 5 minutes. Expired public rooms still use a slot. Open My Rooms → Expired to Edit, Re-list, or Delete. A pending join request has its own 15-second window.','اتاق عمومی ۵ دقیقه باز می‌ماند. اتاق منقضی‌شده هنوز یک جا از سهمیه می‌گیرد. در My Rooms → Expired گزینه‌های Edit، Re-list و Delete هست. درخواست Join جداگانه ۱۵ ثانیه فرصت دارد.');
 return l('Tell us what you expected to happen and what actually happened. Don’t include passwords, payment data, or private invite links.','بنویس انتظار داشتی چه اتفاقی بیفتد و چه چیزی دیدی. رمز، اطلاعات پرداخت یا لینک دعوت خصوصی را وارد نکن.');
}
