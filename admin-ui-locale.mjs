import {adminDashboardLocales} from './admin-dashboard-locales.mjs?v=account-search-1';
import {moderationLocales} from './admin-moderation-locales.mjs?v=1';
import {visualLocales} from './admin-visual-locales.mjs?v=1';
const columns=['ar','tr','de','fr','es','it','ru','zh','pt'];
const supported=new Set(['en','fa',...columns]);
export function uiText(en,fa=en,lang=globalThis.document?.documentElement?.lang||'en'){
 if(lang==='fa')return fa??en;
 const i=columns.indexOf(lang);
 return i<0?en:moderationLocales[en]?.[i]??visualLocales[en]?.[i]??adminDashboardLocales[en]?.[i]??en;
}
export function localizeAdminChrome(title,fa,lang=document.documentElement.lang||'en'){
 if(!supported.has(lang))lang='en';
 document.documentElement.lang=lang;document.documentElement.dir=['fa','ar'].includes(lang)?'rtl':'ltr';document.documentElement.style.direction=document.documentElement.dir;
 const heading=document.querySelector('main>h1');if(heading){heading.textContent=uiText(title,fa,lang);heading.removeAttribute('data-fa');}
 const language=document.querySelector('.language-label>span');if(language){language.textContent=uiText('Language','زبان',lang);language.removeAttribute('data-fa');}
 const home=document.querySelector('.portal-home');if(home){const original=home.textContent;home.textContent=uiText(original,home.dataset.fa||original,lang);home.removeAttribute('data-fa');}
}
