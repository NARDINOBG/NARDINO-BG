const thresholds = [0, 100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200];
const levelStep = 1000;
export function levelFor(xp) {
 if (xp >= thresholds.at(-1)) return thresholds.length + Math.floor((xp - thresholds.at(-1)) / levelStep);
 return thresholds.findIndex(threshold => threshold > xp);
}
export function progressSummary(root, data, fa) {
 const text = (en, persian) => fa ? persian : en;
 const info = document.createElement('p');
 info.textContent = data ? text(
  'Level ' + levelFor(data.xp) + ' · ' + data.xp + ' XP · IRN rating ' + data.irn + ' · WBG rating ' + data.wbg,
  'سطح ' + levelFor(data.xp) + ' · تجربه ' + data.xp + ' · رتبهٔ IRN ' + data.irn + ' · رتبهٔ WBG ' + data.wbg
 ) : text('Progress is temporarily unavailable.', 'پیشرفت حساب موقتاً در دسترس نیست.');
 const detail = document.createElement('details');
 const summary = document.createElement('summary');
 summary.textContent = text('How Level and Rating work', 'روش محاسبهٔ سطح و رتبه');
 const explanation = document.createElement('p');
 explanation.textContent = text(
  'Each completed backgammon match earns 30 XP for a win or 15 XP for a loss, including computer matches. Club, Expert and Master control computer difficulty.',
  'هر مسابقهٔ تکمیل‌شدهٔ تخت‌نرد، از جمله مقابل کامپیوتر، برای برد ۳۰ و برای باخت ۱۵ امتیاز تجربه دارد. Club، Expert و Master سختی تصمیم‌گیری کامپیوتر را تعیین می‌کنند.'
 );
 const table = document.createElement('table');
 const head = table.createTHead().insertRow();
 for (const label of [text('Level', 'سطح'), text('Minimum XP', 'حداقل تجربه')]) {
  const cell = document.createElement('th'); cell.scope = 'col'; cell.textContent = label; head.append(cell);
 }
 const rows = table.createTBody();
 for (const [index, xp] of thresholds.entries()) {
  const row = rows.insertRow();
  row.insertCell().textContent = index + 1;
  row.insertCell().textContent = xp;
 }
 const additional = document.createElement('p');
 additional.textContent = text('After level 10, each extra 1,000 XP adds one level.', 'بعد از سطح ۱۰، هر ۱٬۰۰۰ امتیاز تجربه یک سطح اضافه می‌کند.');
 const rating = document.createElement('p');
 rating.textContent = text(
  'IRN and WBG start at 1,200 each. Only ranked tournaments against human players change rating. Elo uses K = 32 and expected score = 1 ÷ (1 + 10^((opponent rating − your rating) ÷ 400)). A win against a stronger opponent earns more, and a loss costs less.',
  'رتبهٔ IRN و WBG هر کدام از ۱۲۰۰ شروع می‌شوند. فقط مسابقهٔ تورنمنت رتبه‌دار مقابل بازیکن واقعی رتبه را تغییر می‌دهد. در Elo با ضریب ۳۲، احتمال برد از اختلاف رتبهٔ دو بازیکن به دست می‌آید. مقابل حریف قوی‌تر، برد امتیاز بیشتری می‌دهد و باخت امتیاز کمتری کم می‌کند.'
 );
 detail.append(summary, explanation, table, additional, rating);
 root.replaceChildren(info, detail);
}

export function showMatchHistory(root, matches, fa) {
 const heading = document.createElement('h2');
 heading.textContent = fa ? 'سابقهٔ تخت‌نرد' : 'Backgammon match history';
 const list = document.createElement('ol');
 for (const match of matches) {
  const item = document.createElement('li');
  const mode = match.mode === 'traditional' ? 'IRN' : 'WBG';
  const result = match.won ? (fa ? 'برد' : 'Win') : (fa ? 'باخت' : 'Loss');
  const type = match.kind === 'computer' ? (fa ? 'کامپیوتر' : 'Computer') :
   match.ranked ? (fa ? 'رتبه‌دار' : 'Ranked') : (fa ? 'دوستانه' : 'Friendly');
  item.textContent = [result, match.score, mode, [type, match.difficulty].filter(Boolean).join(' / '),
   '+' + match.xp + ' XP', new Date(match.finishedAt).toLocaleDateString(fa ? 'fa' : 'en-AU')].join(' · ');
  if (match.room) {
   const addArchiveLink = (mode, label) => {
    const link = document.createElement('a');
    const href = new URL('../backgammon-online/match.html', import.meta.url);
    href.search = new URLSearchParams({room:match.room,[mode]:'1',from:'history',lang:fa?'fa':'en',v:'436'});
    link.textContent = label;
    link.href = href.href;
    item.append(' · ', link);
   };
   addArchiveLink('review',fa?'مرور بازی':'Review match');
   if(match.mode!=='traditional')addArchiveLink('analysis',fa?'تحلیل بازی':'Analysis');
  }
  list.append(item);
 }
 const empty = document.createElement('p');
 empty.textContent = fa ? 'هنوز مسابقه‌ای ثبت نشده است.' : 'No completed matches yet.';
 root.replaceChildren(heading, matches.length ? list : empty);
}
