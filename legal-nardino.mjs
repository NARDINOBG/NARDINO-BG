import {documents} from './legal-documents.mjs?v=room-age-access';
const playTerms=[
 ['How play works on NARDINO','بازی در ناردینو چطور کار می‌کند',
  'Play Now is a single game against the computer. Play Online finds an opponent for a single-point match. Private Match lets you invite another player and uses the ruleset and match length shown when you create the invitation. The playing rules themselves are in Tutorials & Rules.',
  'Play Now یک دست بازی با کامپیوتر است. Play Online برای مسابقهٔ یک‌امتیازی حریف پیدا می‌کند. در Private Match می‌توانی بازیکن دیگری را دعوت کنی؛ شیوهٔ بازی و تعداد امتیازها همان‌هایی هستند که هنگام ساخت دعوت نشان داده می‌شوند. قوانین خودِ تخته‌نرد در بخش آموزش‌ها و قوانین آمده‌اند.'],
 ['Invitations and reconnecting','دعوت‌ها و اتصال دوباره',
  'An invitation or scheduled time is not an active match. You may play one active online match per account. If disconnected, reopen the same match; the reconnect time shown in the game applies and does not reset by leaving and reopening. Report an incorrect result or clock using the match ID.',
  'دعوت یا زمان رزرو بازی به معنی شروع مسابقه نیست. هر حساب فقط می‌تواند یک مسابقهٔ آنلاین فعال داشته باشد. اگر اتصال قطع شد، به همان مسابقه برگرد؛ مهلت اتصالِ دوباره را خود بازی نشان می‌دهد و با خروج و ورود از اول شروع نمی‌شود. نتیجه یا زمان نادرست را با شناسهٔ مسابقه گزارش کن.']
];
const replacements={
 terms:{
  'Access and eligibility':[
   'NARDINO is a backgammon service. To play, including against the computer, create an account, confirm your email where required and sign in. Use your own account and provide accurate information. The legal and policy page can be read without signing in.',
   'ناردینو سرویس بازی تخته‌نرد است. برای بازی، حتی بازی با کامپیوتر، حساب بساز، اگر لازم است ایمیلت را تأیید کن و وارد شو. از حساب خودت استفاده کن و اطلاعات درست بده. این صفحهٔ قوانین و سیاست‌ها بدون ورود هم قابل مطالعه است.'
  ],
  'Using the service':[
   'Respect other players. Do not misuse invitations, chat, account access or technical errors. Report problems through Contact Us instead of using them to gain an advantage.',
   'به بازیکن‌ها احترام بگذار. از دعوت‌ها، گفت‌وگو، دسترسی به حساب یا خطاهای فنی سوءاستفاده نکن. مشکل را از «تماس با ما» گزارش کن، نه اینکه از آن برای برتری استفاده کنی.'
  ]
 },
 identity:{
  'Eligibility':[
   'Enter your actual date of birth, your own email and your first and last names as requested. A new username is 3–24 characters with English letters and at least one digit, dot or hyphen. Dots and hyphens must be between two parts; spaces and slashes are not allowed. Existing usernames remain valid. Test rooms displaying a nonzero amount still require you to be at least 18 to create, join or watch.',
   'تاریخ تولد واقعی، ایمیل خودت و نام و نام خانوادگی را طبق فرم وارد کن. نام کاربری تازه ۳ تا ۲۴ نویسه دارد، با حروف انگلیسی و دست‌کم یک عدد، نقطه یا خط‌تیره. نقطه و خط‌تیره فقط میان دو بخش می‌آیند؛ فاصله و اسلش مجاز نیستند. نام‌های کاربری قبلی معتبر می‌مانند. برای ساختن، پیوستن یا تماشای اتاق آزمایشیِ مبلغ‌دار همچنان باید ۱۸ سال تمام داشته باشی.'
  ]
 },
 'fair-play':{
  'Expected play':[
   'Play your own moves during online matches. Do not use outside engines, live advice, automation, deliberate disconnections, collusion or alternate accounts to gain an advantage. Spectators must not advise either player. NARDINO’s built-in Review and Analysis are for use after the game.',
   'در مسابقهٔ آنلاین حرکت‌ها را خودت انجام بده. برای برتری از موتور کمکی، راهنماییِ حین بازی، خودکارسازی، قطع عمدی، تبانی یا حساب جایگزین استفاده نکن. تماشاگر نباید به هیچ‌یک از بازیکن‌ها راهنمایی بدهد. بازبینی و آنالیزِ خود ناردینو برای بعد از پایان بازی‌اند.'
  ]
 },
 tournaments:{
  'Entry and schedule':[
   'When a NARDINO tournament is announced, check that event’s page for registration, start time, format, eligibility and match settings. Registration does not count as an active online match.',
   'اگر ناردینو تورنمنتی اعلام کرد، ثبت‌نام، زمان شروع، قالب، شرایط ورود و تنظیمات مسابقه را در صفحهٔ همان رویداد ببین. ثبت‌نام به معنی شروع مسابقهٔ آنلاین نیست.'
  ],
  'Conduct and results':[
   'Follow the clock, reconnection and absence procedures announced for that NARDINO event. For how the game is played, use Tutorials & Rules and the settings shown for the match. Keep the match ID if you need to report a result.',
   'رویهٔ زمان، اتصال دوباره و غیبتِ اعلام‌شده برای همان رویداد ناردینو را رعایت کن. شیوهٔ انجام بازی را در آموزش‌ها و قوانین و در تنظیمات همان مسابقه ببین. برای گزارش نتیجه، شناسهٔ مسابقه را نگه دار.'
  ]
 }
};
export const nardinoDraft=documents.map(([id,en,fa,sections])=>{
 const copy=sections.map(([heading,headingFa,body,bodyFa])=>[heading,headingFa,...(replacements[id]?.[heading]??[body,bodyFa])]);
 if(id==='terms')copy.splice(2,0,...playTerms);
 return [id,en,fa,copy];
});
