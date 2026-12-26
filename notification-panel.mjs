export const notificationLimit=25;
export const noticeKey=item=>item.type+':'+item.id;
export const seenNoticeKey=id=>'nardino-seen-notices-v2:'+id;
export const seenGameKey=id=>'nardino-seen-invitations:'+id;
export function getSeen(key){
 try{const rows=JSON.parse(localStorage.getItem(key)||'[]');return new Set(Array.isArray(rows)?rows:[]);}catch{return new Set();}
}
export function saveSeen(key,values){
 try{localStorage.setItem(key,JSON.stringify([...values].slice(-250)));}catch{}
}
export function setupNotificationPanel({panel,header,title,close,list,t,onReadAll}){
 const make=(tag,cls)=>{const e=document.createElement(tag);e.className=cls;return e;};
 const heading=make('div','notice-heading');
 const subtitle=make('div','notice-subtitle');subtitle.setAttribute('aria-live','polite');
 const emblem=make('span','notice-emblem');emblem.setAttribute('aria-hidden','true');
 emblem.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-2 8-3 10h18c-1-2-3-3-3-10M10 21a2 2 0 0 0 4 0"/></svg>';
 const actions=make('div','notice-header-actions');
 const readAll=make('button','notice-read-all');readAll.type='button';readAll.onclick=onReadAll;
 close.className='notice-close';close.autofocus=true;
 heading.append(title,subtitle);actions.append(readAll,close);
 header.replaceChildren(emblem,heading,actions);
 list.className='notice-list';
 panel.dir=document.documentElement.dir||(/^(fa|ar|he|ur)(-|$)/i.test(document.documentElement.lang)?'rtl':'ltr');
 const style=make('style','');style.textContent=`
 .site-notification-bell>.site-notification-count{position:absolute;inset:auto;top:-5px;right:-5px;min-width:16px;box-sizing:border-box;padding:1px 4px;border-radius:12px;background:#a52741;color:white;font:750 11px/1.2 system-ui;pointer-events:none}
 .site-notification-bell>.site-notification-count[hidden]{display:none}
 dialog.site-notification-panel{box-sizing:border-box;position:fixed;inset:0;inline-size:min(29rem,calc(100% - 24px));max-inline-size:none;block-size:min(37rem,calc(100dvh - 30px));max-block-size:none;margin:auto;padding:0;overflow:hidden;color:#f5ead7;border:1px solid #9f7949;border-radius:19px;background:#111b2c;box-shadow:0 22px 70px #02050ac9;font:500 14px/1.45 system-ui;text-align:start;letter-spacing:normal}
 dialog.site-notification-panel[open]{display:flex;flex-direction:column}
 dialog.site-notification-panel::backdrop{background:#050913a8;backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}
 .site-notification-panel .site-notification-header{position:static;flex:none;display:flex;align-items:center;gap:10px;padding:12px;background:linear-gradient(115deg,#322732,#182842 73%);border-bottom:1px solid #b9905459}
 .site-notification-panel .notice-emblem{flex:none;display:grid;place-items:center;width:38px;height:38px;border-radius:11px;color:#f4cd83;background:#d4a75c1e;border:1px solid #c99c5765}
 .site-notification-panel .notice-heading{flex:1;min-width:0}
 .site-notification-panel h2{font:750 1.05rem/1.35 system-ui;color:#fff2d7;margin:0;overflow-wrap:anywhere}
 .site-notification-panel .notice-subtitle{color:#cbb99e;font-size:.77rem;margin-block-start:2px}
 .site-notification-panel .notice-header-actions{display:flex;align-items:center;gap:5px}
 .site-notification-panel button.notice-read-all,.site-notification-panel button.notice-close,.site-notification-panel button.notice-mark-one{font:700 .75rem/1.25 system-ui;min-block-size:40px;margin:0!important;padding:6px 8px;border-radius:8px;border:1px solid #b28b566f;background:#2b3446;color:#ffe2a8;cursor:pointer;text-transform:none}
 .site-notification-panel button.notice-read-all:not(:disabled){background:#deb879;color:#201624;border-color:#f4d193}
 .site-notification-panel button.notice-read-all:disabled{opacity:.56;cursor:default}
 .site-notification-panel button.notice-close{font-size:1.28rem;min-inline-size:40px;padding:4px}
 .site-notification-panel .notice-list{list-style:none;flex:1;min-block-size:0;margin:0;padding:11px;overflow:auto;overscroll-behavior:contain;scrollbar-color:#866b48 #111b2c}
 .site-notification-panel .notice-list>li,.site-notification-panel .notice-list>li.notice-match{position:relative;margin:0 0 8px;padding:10px 12px;border:1px solid #c6a77334;border-radius:12px;background:#192439;color:#e5dbc9;overflow-wrap:anywhere}
 .site-notification-panel .notice-list>li.is-unread{background:linear-gradient(110deg,#3b302f,#212e45 88%);border-color:#d9ae646b;border-inline-start:3px solid #f0bf68;color:#fff3dc}
 .site-notification-panel .notice-list>li.is-unread :is(summary,a,strong){font-weight:800;color:#fff3dc}
 .site-notification-panel .notice-unread-chip{display:flex;width:fit-content;align-items:center;gap:5px;margin-block-end:5px;color:#ffd98c;font-size:.72rem;font-weight:750}
 .site-notification-panel .notice-unread-chip::before{content:'';width:7px;height:7px;border-radius:50%;background:#ffd078;box-shadow:0 0 8px #ffca6d77}
 .site-notification-panel :is(.notice-unread-chip,button.notice-mark-one)[hidden]{display:none}
 .site-notification-panel button.notice-mark-one{display:block;margin-block-start:6px!important;min-block-size:34px}
 .site-notification-panel :is(summary,a,button):focus-visible{outline:2px solid #f4cf86;outline-offset:2px}
 .site-notification-panel .notice-kind{display:block;margin-block-end:4px;color:#e3c18e;font-size:.75rem}
 .site-notification-panel .notice-date{display:block;margin-block-start:6px;color:#bbb8b7;font-size:.74rem}
 .site-notification-panel summary{cursor:pointer;font-weight:650}
 .site-notification-panel details p{color:#e0d4c2;white-space:pre-wrap;overflow-wrap:anywhere;margin:.5rem 0}
 .site-notification-panel li a{color:#ffe1ab;text-decoration:underline;text-underline-offset:3px}
 .site-notification-panel li :is(button:not(.notice-mark-one),.notice-enter){display:inline-flex;align-items:center;min-height:40px;box-sizing:border-box;margin:4px 6px 0 0;padding:5px 9px;border:1px solid #c2a06b;border-radius:8px;background:#283b52;color:#ffe9bd;font:700 .8rem/1.2 system-ui}
 .site-notification-panel li button:disabled{opacity:.6}
 @media(max-width:370px){.site-notification-panel .site-notification-header{gap:6px;padding:9px}.site-notification-panel .notice-emblem{width:30px;height:34px}}
 `;
 document.head.append(style);
 function update(count){
  panel.dir=document.documentElement.dir||(/^(fa|ar|he|ur)(-|$)/i.test(document.documentElement.lang)?'rtl':'ltr');
  subtitle.textContent=count?t(count+' unread',new Intl.NumberFormat('fa').format(count)+' خوانده‌نشده'):t('All caught up','اعلان خوانده‌نشده‌ای نداری');
  readAll.textContent=t('Mark all as read','خواندن همه');readAll.disabled=!count;
  close.textContent='×';close.setAttribute('aria-label',t('Close','بستن'));
 }
 function addRowControls(li,onRead){
  const flag=make('span','notice-unread-chip');flag.textContent=t('Unread','خوانده‌نشده');
  const mark=make('button','notice-mark-one');mark.type='button';mark.textContent=t('Mark as read','علامت‌زدن به‌عنوان خوانده‌شده');mark.onclick=onRead;
  li.prepend(flag);li.append(mark);
 }
 function updateRow(li,unread){
  li.classList.toggle('is-unread',unread);
  for(const node of li.querySelectorAll('.notice-unread-chip,.notice-mark-one'))node.hidden=!unread;
 }
 return {update,addRowControls,updateRow};
}

