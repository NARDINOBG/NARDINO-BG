const host=new URL(import.meta.url).hostname;
export const NARDINO_SHARE_URL=/^(?:www\.)?nardino\.games$/i.test(host)
 ?'https://nardino.games/download.html':new URL('./download.html',import.meta.url).href;
export const shareGlyph='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.7 6.8-4.1m-6.8 6.7 6.8 4.1"/></svg>';
const glyph={
 email:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
 whatsapp:'<path d="M20.5 11.7a8.4 8.4 0 0 1-12.2 7.5L4 20.4l1.1-4.1a8.4 8.4 0 1 1 15.4-4.6Z"/><path d="M9 8.2c-.3.1-.6.4-.7.8-.4 1.2.7 2.9 1.9 4 1.5 1.4 3.2 2.2 4.3 1.7.4-.2.7-.6.7-1l-1.6-.9-.7.7c-1.2-.5-2.2-1.5-2.7-2.7l.6-.7-.8-1.8z"/>',
 telegram:'<path d="m3 10 18-6-4 16-5-4-3 3-1-6-5-3Zm5 3 13-9M9 19l3-3"/>',
 facebook:'<path fill="currentColor" stroke="none" d="M13.4 21v-8.2h2.8l.4-3.2h-3.2V7.5c0-.9.3-1.6 1.6-1.6h1.7V3.1a21 21 0 0 0-2.5-.1c-2.6 0-4.4 1.6-4.4 4.5v2.1H7v3.2h2.8V21z"/>',
 copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M5 16H4a1 1 0 0 1-1-1V5a2 2 0 0 1 2-2h10a1 1 0 0 1 1 1v1"/>'
};
function node(tag,text='',className=''){
 const el=document.createElement(tag);el.className=className;el.textContent=text;return el;
}
export function openMainShare({fa=false,restoreFocus}={}){
 const l=(en,per)=>fa?per:en;
 const previous=document.querySelector('.nd-main-share');if(previous?.open)return;
 const url=NARDINO_SHARE_URL, encoded=encodeURIComponent(url), dialog=node('dialog','','nd-main-share');dialog.dir=fa?'rtl':'ltr';
 dialog.setAttribute('aria-label',l('Share','اشتراک‌گذاری'));
 const head=node('header'), mark=node('span','','nd-main-share-mark');mark.innerHTML=shareGlyph;
 const close=node('button','×','nd-main-share-close');close.type='button';close.setAttribute('aria-label',l('Close','بستن'));close.addEventListener('click',()=>dialog.close());head.append(mark,close);
 const buttons=node('div','','nd-main-share-actions'), status=node('p','','nd-main-share-status');status.setAttribute('role','status');
 const visibleLink=node('input','','nd-main-share-url');visibleLink.type='url';visibleLink.readOnly=true;visibleLink.dir='ltr';visibleLink.hidden=true;visibleLink.value=url;visibleLink.setAttribute('aria-label',l('NARDINO link','لینک ناردینو'));
 const add=(id,label,hrefOrClick)=>{
  const a=typeof hrefOrClick==='string', tile=node(a?'a':'button','','nd-main-share-tile');
  tile.dataset.shareAction=id;
  tile.addEventListener('click',()=>{for(const other of buttons.children)other.classList.toggle('is-selected',other===tile);});
  if(a){tile.href=hrefOrClick;if(!tile.href.startsWith('mailto:')){tile.target='_blank';tile.rel='noopener noreferrer';}}
  else{tile.type='button';tile.addEventListener('click',hrefOrClick);}
  const icon=node('span','','nd-main-share-icon');
  icon.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+glyph[id]+'</svg>';
  tile.append(icon,node('span',label));buttons.append(tile);
 };
 add('email',l('Email','ایمیل'),'mailto:?subject=NARDINO&body='+encoded);
 add('whatsapp',l('WhatsApp','واتس‌اپ'),'https://wa.me/?text='+encoded);
 add('telegram',l('Telegram','تلگرام'),'https://t.me/share/url?url='+encoded);
 add('facebook',l('Facebook','فیسبوک'),'https://www.facebook.com/sharer/sharer.php?u='+encoded);
 add('copy',l('Copy link','کپی لینک'),async()=>{
  try{await navigator.clipboard.writeText(url);status.textContent=l('Link copied','لینک کپی شد');}
  catch{visibleLink.hidden=false;visibleLink.focus();visibleLink.select();}
 });
 dialog.append(head,buttons,status,visibleLink);document.body.append(dialog);
 dialog.addEventListener('click',e=>{
  if(e.target!==dialog)return;
  const r=dialog.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
 });
 dialog.addEventListener('close',()=>{dialog.remove();restoreFocus?.focus({preventScroll:true});},{once:true});
 dialog.showModal();close.focus({preventScroll:true});
}
