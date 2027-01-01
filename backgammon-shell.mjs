import './brand-component.mjs?v=support-categories-2';
import {languages} from './academy-locales.mjs';
const words={
 en:['Main Menu','Back','Backgammon','Online Game','Create Room','Joined Rooms','Tournaments','Active Tournaments','Upcoming Tournaments','Completed Tournaments','Daily Game'],
 fa:['منوی اصلی','برگشت','تخته‌نرد','بازی آنلاین','ساخت اتاق','اتاق‌ها','تورنمنت‌ها','تورنمنت‌های فعال','تورنمنت‌های آینده','تورنمنت‌های پایان‌یافته','بازی روزانه'],
 ar:['القائمة الرئيسية','رجوع','الطاولة','مباراة ودية','إنشاء غرفة','الغرف','البطولات','البطولات الجارية','البطولات القادمة','البطولات المكتملة','اللعبة اليومية'],
 tr:['Ana Menü','Geri','Tavla','Dostluk Maçı','Oda Oluştur','Odalar','Turnuvalar','Aktif Turnuvalar','Yaklaşan Turnuvalar','Tamamlanan Turnuvalar','Günlük Oyun'],
 de:['Hauptmenü','Zurück','Backgammon','Freundschaftsspiel','Raum erstellen','Räume','Turniere','Laufende Turniere','Kommende Turniere','Abgeschlossene Turniere','Tagesspiel'],
 fr:['Menu principal','Retour','Backgammon','Partie amicale','Créer une salle','Salles','Tournois','Tournois en cours','Tournois à venir','Tournois terminés','Partie du jour'],
 es:['Menú principal','Atrás','Backgammon','Partida amistosa','Crear sala','Salas','Torneos','Torneos activos','Próximos torneos','Torneos finalizados','Partida diaria'],
 it:['Menu principale','Indietro','Backgammon','Partita amichevole','Crea stanza','Stanze','Tornei','Tornei in corso','Tornei futuri','Tornei conclusi','Partita del giorno'],
 ru:['Главное меню','Назад','Нарды','Товарищеская игра','Создать комнату','Комнаты','Турниры','Текущие турниры','Предстоящие турниры','Завершённые турниры','Ежедневная игра'],
 zh:['主菜单','返回','西洋双陆棋','友谊赛','创建房间','房间','锦标赛','进行中的锦标赛','即将举行的锦标赛','已结束的锦标赛','每日对局'],
 pt:['Menu principal','Voltar','Gamão','Partida amigável','Criar sala','Salas','Torneios','Torneios ativos','Próximos torneios','Torneios concluídos','Jogo diário']
};
const header=document.querySelector('[data-game-header]');
let language='en';
try{language=localStorage.getItem('nardino-language')||'en';}catch{}
const pathLanguage=new URLSearchParams(location.search).get('lang');
if(words[pathLanguage]&&!localStorage.getItem('nardino-language'))language=pathLanguage;
if(!words[language])language='en';
header.innerHTML='<nardino-logo role="img" aria-label="NARDINO"></nardino-logo><div><a class="bg-button bg-back"></a><select aria-label="Language"></select></div>';
const select=header.querySelector('select'),back=header.querySelector('a');
back.href=header.dataset.back;
for(const [code,label] of Object.entries(languages))select.add(new Option(label,code));
export const word=index=>words[language][index];
export const local=(en,fa)=>language==='fa'?fa:en;
function apply(){
 select.value=language;select.style.setProperty('display','none','important');
 document.documentElement.lang=language;
 document.documentElement.dir='ltr';
 back.textContent=word(header.dataset.main===undefined?1:0);
 document.querySelectorAll('[data-word]').forEach(node=>node.textContent=word(Number(node.dataset.word)));
 document.dispatchEvent(new Event('backgammonlanguage'));
}
select.addEventListener('change',()=>{
 language=select.value;
 try{localStorage.setItem('nardino-language',language);localStorage.setItem('nardino_lang',language);localStorage.setItem('nardino_lang',language);}catch{}
 if(document.body.dataset.roomView){const url=new URL(location.href);url.searchParams.set('lang',language);location.replace(url);return;}
 apply();
});
apply();

import '/NARDINO-BG/backgammon-online/friendly-reminders.mjs?v=310';
