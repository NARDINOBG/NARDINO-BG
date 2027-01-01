// Account profile feedback follows the selected site language (not browser locale).
import {isReadableUsername} from './username-rules.mjs?v=516';
export const usernameFeedback={
 "en": {
  "help": "Use 3–24 English letters and digits. Include a number, or put a dot or hyphen between letters or digits (e.g. player1, play.er, player-one). No spaces or slash.",
  "reserved": "This username is reserved for NARDINO administrators.",
  "invalidSave": "Username not saved. Correct the username above, then press Save Changes.",
  "adminHelp": "Admin accounts can use admin or nardino without a number.",
  "taken": "That username is already taken.",
  "notSaved": "The profile update was not saved. Try again.",
  "saved": "Profile saved."
 },
 "fa": {
  "help": "۳ تا ۲۴ کاراکتر با حروف انگلیسی؛ یک عدد داشته باشد یا نقطه یا خط‌تیره میان حروف یا اعداد قرار بگیرد (مثلاً player1، play.er، player-one). بدون فاصله یا اسلش.",
  "reserved": "این نام کاربری فقط برای مدیران ناردینو مجاز است.",
  "invalidSave": "نام کاربری ذخیره نشده است. نام بالا را اصلاح کن و سپس ذخیره تغییرات را بزن.",
  "adminHelp": "حساب مدیریت می‌تواند admin یا nardino را بدون عدد انتخاب کند.",
  "taken": "این نام کاربری قبلاً گرفته شده است.",
  "notSaved": "تغییر پروفایل ذخیره نشد. دوباره تلاش کن.",
  "saved": "پروفایل ذخیره شد."
 },
 "ar": {
  "help": "استخدم ٣–٢٤ حرفًا إنجليزيًا ورقمًا. أضف رقمًا أو ضع نقطة أو شرطة بين الحروف أو الأرقام (مثل player1 أو play.er أو player-one). دون مسافات أو شرطة مائلة.",
  "reserved": "اسم المستخدم هذا مخصص لمشرفي ناردينو.",
  "invalidSave": "لم يُحفظ اسم المستخدم. صححه أعلاه ثم اضغط حفظ التغييرات.",
  "adminHelp": "يمكن لحسابات الإدارة استخدام admin أو nardino دون رقم.",
  "taken": "اسم المستخدم مستخدم بالفعل.",
  "notSaved": "لم يُحفظ تعديل الملف الشخصي. حاول مجددًا.",
  "saved": "تم حفظ الملف الشخصي."
 },
 "tr": {
  "help": "3–24 İngilizce harf ve rakam kullanın. Bir rakam ekleyin ya da harf veya rakamların arasına nokta veya kısa çizgi koyun (ör. player1, play.er, player-one). Boşluk ve eğik çizgi kullanmayın.",
  "reserved": "Bu kullanıcı adı NARDINO yöneticilerine ayrılmıştır.",
  "invalidSave": "Kullanıcı adı kaydedilmedi. Yukarıdaki adı düzeltin ve Değişiklikleri Kaydet'e basın.",
  "adminHelp": "Yönetici hesapları admin veya nardino adını rakamsız kullanabilir.",
  "taken": "Bu kullanıcı adı zaten alınmış.",
  "notSaved": "Profil güncellemesi kaydedilmedi. Tekrar deneyin.",
  "saved": "Profil kaydedildi."
 },
 "de": {
  "help": "Verwenden Sie 3–24 englische Buchstaben und Ziffern. Fügen Sie eine Ziffer oder einen Punkt bzw. Bindestrich zwischen Buchstaben oder Ziffern ein (z. B. player1, play.er, player-one). Keine Leerzeichen oder Schrägstriche.",
  "reserved": "Dieser Benutzername ist NARDINO-Administratoren vorbehalten.",
  "invalidSave": "Benutzername nicht gespeichert. Korrigieren Sie den Namen oben und klicken Sie auf Änderungen speichern.",
  "adminHelp": "Administratorkonten dürfen admin oder nardino ohne Zahl verwenden.",
  "taken": "Dieser Benutzername ist bereits vergeben.",
  "notSaved": "Die Profiländerung wurde nicht gespeichert. Versuchen Sie es erneut.",
  "saved": "Profil gespeichert."
 },
 "fr": {
  "help": "Utilisez 3 à 24 lettres anglaises et chiffres. Ajoutez un chiffre, ou placez un point ou un trait d’union entre des lettres ou chiffres (ex. player1, play.er, player-one). Sans espace ni barre oblique.",
  "reserved": "Ce nom d’utilisateur est réservé aux administrateurs de NARDINO.",
  "invalidSave": "Nom d’utilisateur non enregistré. Corrigez-le ci-dessus, puis cliquez sur Enregistrer les modifications.",
  "adminHelp": "Les administrateurs peuvent utiliser admin ou nardino sans chiffre.",
  "taken": "Ce nom d’utilisateur est déjà pris.",
  "notSaved": "La modification du profil n’a pas été enregistrée. Réessayez.",
  "saved": "Profil enregistré."
 },
 "es": {
  "help": "Usa de 3 a 24 letras inglesas y números. Incluye un número o un punto o guion entre letras o números (p. ej. player1, play.er, player-one). Sin espacios ni barras.",
  "reserved": "Este nombre de usuario está reservado para administradores de NARDINO.",
  "invalidSave": "Nombre de usuario no guardado. Corrígelo arriba y pulsa Guardar cambios.",
  "adminHelp": "Los administradores pueden usar admin o nardino sin número.",
  "taken": "Este nombre de usuario ya está ocupado.",
  "notSaved": "La modificación del perfil no se guardó. Inténtalo de nuevo.",
  "saved": "Perfil guardado."
 },
 "it": {
  "help": "Usa 3–24 lettere inglesi e cifre. Includi una cifra oppure un punto o trattino tra lettere o cifre (es. player1, play.er, player-one). Senza spazi o barre.",
  "reserved": "Questo nome utente è riservato agli amministratori di NARDINO.",
  "invalidSave": "Nome utente non salvato. Correggilo sopra, poi premi Salva modifiche.",
  "adminHelp": "Gli amministratori possono usare admin o nardino senza numeri.",
  "taken": "Questo nome utente è già in uso.",
  "notSaved": "La modifica del profilo non è stata salvata. Riprova.",
  "saved": "Profilo salvato."
 },
 "ru": {
  "help": "Используйте 3–24 английские буквы и цифры. Добавьте цифру или поставьте точку либо дефис между буквами или цифрами (например, player1, play.er, player-one). Без пробелов и косых черт.",
  "reserved": "Это имя пользователя зарезервировано для администраторов NARDINO.",
  "invalidSave": "Имя пользователя не сохранено. Исправьте его выше и нажмите «Сохранить изменения».",
  "adminHelp": "Администраторы могут использовать admin или nardino без цифр.",
  "taken": "Это имя пользователя уже занято.",
  "notSaved": "Изменения профиля не сохранены. Попробуйте снова.",
  "saved": "Профиль сохранён."
 },
 "zh": {
  "help": "请使用 3–24 个英文字母和数字。至少包含一个数字，或在字母或数字之间加入点号或连字符（例如 player1、play.er、player-one）。不得使用空格或斜杠。",
  "reserved": "此用户名仅限 NARDINO 管理员使用。",
  "invalidSave": "用户名未保存。请修正上方用户名，再点击保存更改。",
  "adminHelp": "管理员可使用不带数字的 admin 或 nardino。",
  "taken": "此用户名已被使用。",
  "notSaved": "个人资料更改未保存。请重试。",
  "saved": "个人资料已保存。"
 },
 "pt": {
  "help": "Use de 3 a 24 letras inglesas e algarismos. Inclua um algarismo ou coloque um ponto ou hífen entre letras ou algarismos (ex.: player1, play.er, player-one). Sem espaços ou barras.",
  "reserved": "Este nome de utilizador está reservado aos administradores da NARDINO.",
  "invalidSave": "Nome de utilizador não guardado. Corrija-o acima e prima Guardar alterações.",
  "adminHelp": "Os administradores podem usar admin ou nardino sem algarismos.",
  "taken": "Este nome de utilizador já está em uso.",
  "notSaved": "A alteração do perfil não foi guardada. Tente novamente.",
  "saved": "Perfil guardado."
 }
};
export const usernameText=(lang,key)=>usernameFeedback[lang]?.[key]??usernameFeedback.en[key];
export const isReservedUsername=name=>/admin|nardino/i.test(String(name??'').replace(/[^A-Za-z0-9]/g,''));
export function usernameValidation(value,{unchanged=null,allowReserved=false,existing=null}={}){
 if(isReservedUsername(value)&&!allowReserved&&!(existing===value&&unchanged===value))return 'reserved';
 return value===unchanged||isReadableUsername(value)||(allowReserved&&/^(admin|nardino)$/i.test(value))?null:'help';
}
// The canonical database response must exactly match each requested change; never claim a local-only edit succeeded.
export function confirmedProfileUpdate(data,changes){return Array.isArray(data)&&data.length===1&&!!data[0]&&Object.entries(changes).every(([k,v])=>data[0][k]===v)?data[0]:null;}
