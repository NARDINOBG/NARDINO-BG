import {playerLookupKey} from './username-rules.mjs?v=516';
import {reportSitePresence} from './site-presence.mjs';
import {verifiedSession} from './portal-session.mjs';
import {friendRPC,friendProfile,showPlayerProfile,local as l} from './player-friends.mjs';

function element(tag,text='',className=''){
 const node=document.createElement(tag);node.textContent=text;node.className=className;return node;
}
function button(label,action,className=''){
 const node=element('button',label,className);node.type='button';node.onclick=action;return node;
}
function avatar(name){
 const mark=(Array.from(String(name).trim())[0]||'•').toUpperCase();
 const node=element('span',mark,'nd-friend-avatar');node.setAttribute('aria-hidden','true');return node;
}
function paintAvatar(holder,url){
 if(typeof url!=='string'||!url.startsWith('https://'))return;
 const img=element('img');img.loading='lazy';img.decoding='async';img.alt='';img.referrerPolicy='no-referrer';
 img.addEventListener('error',()=>img.remove(),{once:true});holder.append(img);img.src=url;
}
function person(item){
 const name=item.username||'';
 const portrait=avatar(name);paintAvatar(portrait,item.avatar_url);
 const id=element('span','','nd-friend-name');
 id.append(element('strong',name));
 if(item.public_player_id||item.player_id){
  const key=element('small',item.public_player_id||item.player_id);key.dir='ltr';id.append(key);
 }
 const open=button('',()=>showPlayerProfile({userId:item.user_id,name,game:'friends'}),'nd-friend-person');
 open.append(portrait,id);
 return {open,portrait};
}
function presenceLight(value){
 const labels={online:l('Online','آنلاین'),playing:l('In game','در حال بازی'),offline:l('Offline','آفلاین')};
 if(!labels[value])return null;
 const item=element('span',labels[value],'nd-friend-presence');
 item.dataset.presence=value;return item;
}
const activeFriendsViews=new WeakMap();
export function renderFriends(root){
 activeFriendsViews.get(root)?.();
 const view=element('div','','nd-friends-view');view.dir=document.documentElement.lang==='fa'?'rtl':'ltr';
 const listPage=new URLSearchParams(location.search).get('view')==='friends';
 const pageTitle=document.querySelector('.nd-friends-page .portal-page > h1');
 if(pageTitle)pageTitle.textContent=listPage?l('Friends List','فهرست دوستان'):l('Find Players & Requests','جست‌وجوی بازیکن و درخواست‌ها');
 const navigation=element('nav','','nd-friend-nav');navigation.setAttribute('aria-label',l('Friends navigation','منوی دوستان'));
 for(const [showList,caption] of [[true,l('Friends List','فهرست دوستان')],[false,l('Find Players & Requests','پیدا کردن بازیکن و درخواست‌ها')]]){
  const tab=element('a',caption,'nd-friend-tab'),target=new URL(location.href);
  target.searchParams.set('v','552');target.hash='';
  if(showList)target.searchParams.set('view','friends');else target.searchParams.delete('view');
  tab.href=target.href;
  if(showList===listPage)tab.setAttribute('aria-current','page');
  tab.addEventListener('click',event=>{
   if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
   event.preventDefault();if(showList===listPage)return;
   history.replaceState(history.state,'',target.href);
   renderFriends(root);
   root.querySelector('.nd-friend-tab[aria-current="page"]')?.focus({preventScroll:true});
  });
  navigation.append(tab);
 }
 const lookup=element('div','','nd-friend-lookup');lookup.setAttribute('role','search');
 const label=element('span',l('Find a player','پیدا کردن بازیکن'),'nd-friend-visually-hidden');label.id='nd-friend-query-label';
 const input=element('div','','nd-friend-query');input.id='nd-friend-query';input.dir='ltr';
 input.setAttribute('contenteditable','plaintext-only');if(input.contentEditable!=='plaintext-only')input.contentEditable='true';
 input.setAttribute('role','searchbox');input.setAttribute('aria-labelledby',label.id);
 input.setAttribute('aria-describedby','nd-friend-query-hint');input.setAttribute('aria-multiline','false');
 input.autocapitalize='none';input.spellcheck=false;input.enterKeyHint='search';input.inputMode='search';
 const hint=element('small',l('Username or Player ID','نام کاربری یا شناسهٔ بازیکن'),'nd-friend-visually-hidden');hint.id='nd-friend-query-hint';
 const search=button(l('Search','جست‌وجو'),()=>void runSearch(),'nd-friend-action');search.disabled=true;
 const field=element('div','','nd-friend-search-field');field.append(input,search);
 const result=element('div','','nd-friend-search-result');result.hidden=true;result.setAttribute('aria-live','polite');
 lookup.append(label,field,hint,result);
 const members=element('section','','nd-friend-members');
 const filterLabel=element('label',l('Search your friends','جست‌وجو در دوستان'),'nd-friend-visually-hidden');
 const filter=element('input');filter.type='search';filter.id='nd-confirmed-friend-query';filterLabel.htmlFor=filter.id;filter.autocomplete='off';filter.spellcheck=false;filter.maxLength=32;
 filter.placeholder=l('Username or Player ID','نام کاربری یا شناسهٔ بازیکن');filter.dir='ltr';
 const filterField=element('div','','nd-friend-search-field');filterField.append(filter);
 const list=element('ul','','nd-friend-list nd-friend-scroll');list.tabIndex=0;list.setAttribute('aria-label',l('Confirmed friends','دوستان تأییدشده'));
 members.append(filterLabel,filterField,list);
 const requests=element('section','','nd-friend-requests');requests.id='requests';
 const requestTitle=element('h2',l('Requests','درخواست‌ها'));const inbox=element('ul','','nd-friend-list');
 requests.append(requestTitle,inbox);
 const status=element('p','','nd-friend-status');status.setAttribute('role','status');
 view.append(navigation,...(listPage?[members]:[lookup,requests]),status);root.replaceChildren(view);

 let busy=false,searching=false,lookupVersion=0,revision='',avatarCount=0,suggestionTimer;
 const alphabet=new Intl.Collator(document.documentElement.lang,{sensitivity:'base',numeric:true});
 const profilePhotos=new Map(),photoQueue=[];
 const alive=()=>view.isConnected;
 function drainPhotos(){
  while(alive()&&avatarCount<4&&photoQueue.length){
   const {item,session,portrait}=photoQueue.shift();
   if(!portrait.isConnected)continue;
   const cached=profilePhotos.get(item.user_id);
   if(cached!==undefined){paintAvatar(portrait,cached);continue;}
   avatarCount++;
   void friendProfile(session,item.user_id).then(p=>{
    const url=p?.avatar_url||null;profilePhotos.set(item.user_id,url);
    if(portrait.isConnected)paintAvatar(portrait,url);
   }).catch(()=>{}).finally(()=>{avatarCount--;drainPhotos();});
  }
 }
 const photoObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
  for(const entry of entries)if(entry.isIntersecting){
   const job=entry.target.__ndPhoto;photoObserver.unobserve(entry.target);if(job)photoQueue.push(job);
  }
  drainPhotos();
 },{rootMargin:'240px'}):null;
 function queuePhoto(item,session,portrait){
  if(item.avatar_url)return;
  if(profilePhotos.has(item.user_id)){paintAvatar(portrait,profilePhotos.get(item.user_id));return;}
  const job={item,session,portrait};
  if(photoObserver){portrait.__ndPhoto=job;photoObserver.observe(portrait);}else photoQueue.push(job);
 }
 function showSearch(profile,session){
  const row=element('div','','nd-friend-row nd-friend-result-row'), p=person(profile);
  row.append(p.open);const actions=element('span','','nd-friend-actions');row.append(actions);
  function paintActions(){
   actions.replaceChildren();
   if(profile.self){actions.append(element('small',l('You','شما')));return;}
   if(profile.status==='accepted'){actions.append(element('small',l('Friends','دوست هستید')));return;}
   if(profile.status==='pending'&&!profile.incoming){actions.append(element('small',l('Request sent','درخواست فرستاده شد')));return;}
   if(profile.status==='pending'){
    add('accept',l('Accept','قبول'));add('decline',l('Decline','رد'));
   }else add('request',l('Request','درخواست'));
  }
  function add(action,label){
   actions.append(button(label,async()=>{
    for(const n of actions.children)n.disabled=true;
    try{
     const ticket=await friendRPC(session,'nardino_friend_action',{p_action:action,p_target:profile.user_id});
     profile.status=ticket?.status||(action==='request'?'pending':action==='accept'?'accepted':null);profile.incoming=false;
     paintActions();dispatchEvent(new Event('nardino-notifications-change'));void load();
    }catch{status.textContent=l('Could not update the friend request.','درخواست دوستی به‌روز نشد.');paintActions();}
   },'nd-friend-action'));
  }
  paintActions();result.replaceChildren(row);
 }
 function suggest(key,version){
  if(!/^[a-z0-9][a-z0-9_.-]{2,23}$/i.test(key))return;
  suggestionTimer=setTimeout(async()=>{
   try{
    const session=await verifiedSession();if(!session||!alive()||version!==lookupVersion)return;
    const candidates=await friendRPC(session,'nardino_player_suggestions_v1',{p_prefix:key});
    if(!alive()||version!==lookupVersion||!Array.isArray(candidates)||!candidates.length)return;
    const suggestions=element('ul','','nd-friend-list');
    for(const candidate of candidates.slice(0,8)){
     if(!candidate?.username)continue;
     const row=element('li','','nd-friend-row');
     const handle=candidate.public_player_id||candidate.username;
     const pick=button('',()=>{input.textContent=handle;syncSearch();void runSearch();},'nd-friend-person');
     const name=element('span','','nd-friend-name');name.append(element('strong',candidate.username));
     if(candidate.public_player_id){const id=element('small',candidate.public_player_id);id.dir='ltr';name.append(id);}
     pick.append(avatar(candidate.username),name);row.append(pick);suggestions.append(row);
    }
    if(suggestions.childElementCount){
     result.hidden=false;result.replaceChildren(element('p',l('Matching usernames','نام‌های کاربری مشابه'),'nd-friend-suggestion-label'),suggestions);
    }
   }catch{
    // Exact username and Player ID search still works when suggestions are unavailable.
   }
  },350);
 }
 const queryText=()=>input.textContent.trim();
 const syncSearch=()=>search.disabled=searching||!queryText();
 label.addEventListener('click',()=>input.focus());
 input.addEventListener('beforeinput',e=>{
  if(e.inputType==='insertParagraph'||e.inputType==='insertLineBreak'||e.inputType==='insertFromDrop')e.preventDefault();
 });
 input.addEventListener('drop',e=>e.preventDefault());
 input.addEventListener('paste',e=>{
  e.preventDefault();const plain=e.clipboardData?.getData('text/plain').replace(/[\r\n]+/g,' ').trim();if(!plain)return;
  const selected=getSelection();
  if(selected?.rangeCount&&input.contains(selected.anchorNode)&&input.contains(selected.focusNode)){
   const range=selected.getRangeAt(0);range.deleteContents();const text=document.createTextNode(plain.slice(0,32));range.insertNode(text);
   range.setStartAfter(text);range.collapse(true);selected.removeAllRanges();selected.addRange(range);
  }else input.textContent=plain.slice(0,32);
  input.dispatchEvent(new Event('input'));
 });
 input.addEventListener('input',e=>{
  if(!e.isComposing&&input.textContent.length>32){input.textContent=input.textContent.slice(0,32);getSelection()?.collapse(input,input.childNodes.length);}
  input.removeAttribute('aria-invalid');lookupVersion++;searching=false;result.hidden=true;result.replaceChildren();syncSearch();
  clearTimeout(suggestionTimer);if(!e.isComposing)suggest(queryText(),lookupVersion);
 });
 input.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();void runSearch();}
 });
 async function runSearch(){
  if(searching||!queryText())return;clearTimeout(suggestionTimer);
  const key=playerLookupKey(queryText());
  if(!key){input.setAttribute('aria-invalid','true');result.hidden=false;result.textContent=l('Enter a username or an 8-character Player ID.','نام کاربری یا شناسهٔ هشت‌کاراکتری بازیکن را وارد کن.');input.focus();return;}
  input.textContent=key;const version=++lookupVersion;searching=true;syncSearch();
  result.hidden=false;result.textContent=l('Searching…','در حال جست‌وجو…');
  try{
   const session=await verifiedSession();if(!session)throw Error('no session');
   const profile=await friendProfile(session,null,key);if(!alive()||version!==lookupVersion)return;
   if(!profile?.user_id||!profile.username){result.textContent=l('No exact match.','نتیجهٔ دقیق پیدا نشد.');suggest(key,version);return;}
   showSearch(profile,session);
  }catch{if(version===lookupVersion)result.textContent=l('Search unavailable. Try again.','جست‌وجو در دسترس نیست. دوباره امتحان کن.');}
  finally{if(version===lookupVersion){searching=false;syncSearch();}}
 }
 let renderMembers=()=>{};
 filter.addEventListener('input',()=>{list.scrollTop=0;renderMembers();});
 async function load(){
  if(!alive()||document.hidden||busy)return;busy=true;
  try{
   const session=await verifiedSession();if(!alive())return;
   if(!session){status.textContent=l('Sign in to see your friends.','برای دیدن دوستان وارد شو.');return;}
   void reportSitePresence(session).catch(()=>{});
   const [response,presence]=await Promise.all([friendRPC(session,'nardino_friend_inbox'),friendRPC(session,'nardino_friend_presence').catch(()=>[])]);
   if(!alive())return;
   const rows=Array.isArray(response)?response:[];
   const present=new Map((Array.isArray(presence)?presence:[]).map(item=>[item.user_id,item.presence]));
   const accepted=[...new Map(rows.filter(item=>item.status==='accepted').map(item=>[item.user_id,item])).values()].sort((a,b)=>alphabet.compare(a.username,b.username));
   const incoming=rows.filter(item=>item.status==='pending'&&!item.from_me);
   const next=JSON.stringify([accepted,incoming,[...present]]);
   if(revision===next)return;revision=next;status.textContent='';
   photoObserver?.disconnect();photoQueue.length=0;
   const photoJobs=[];
   if(listPage){
    renderMembers=()=>{
     const key=filter.value.trim().toLowerCase();
     const matches=accepted.filter(item=>[item.username,item.public_player_id,item.player_id].some(value=>String(value??'').toLowerCase().includes(key)));
     photoObserver?.disconnect();photoQueue.length=0;
     const jobs=[];
     list.replaceChildren(...matches.map(item=>{
      const row=element('li','','nd-friend-row'),p=person(item);row.append(p.open);jobs.push([item,session,p.portrait]);
      const light=presenceLight(present.get(item.user_id));if(light)row.append(light);return row;
     }));
     if(!matches.length)list.append(element('li',key?l('No matching friends.','دوستی با این نام یا شناسه پیدا نشد.'):l('No friends yet.','هنوز دوستی اضافه نشده.')));
     jobs.forEach(job=>queuePhoto(...job));drainPhotos();
    };
    renderMembers();return;
   }
   inbox.replaceChildren(...incoming.map(item=>{
    const row=element('li','','nd-friend-row'),p=person(item);row.append(p.open);photoJobs.push([item,session,p.portrait]);
    const controls=element('span','','nd-friend-actions');
    for(const [kind,label] of [['accept',l('Accept','قبول')],['decline',l('Decline','رد')]])controls.append(button(label,async()=>{
     for(const n of controls.children)n.disabled=true;
     try{
      await friendRPC(session,'nardino_friend_action',{p_action:kind,p_target:item.user_id});
      revision='';dispatchEvent(new Event('nardino-notifications-change'));await load();
     }catch{status.textContent=l('Could not update the request.','درخواست به‌روز نشد.');}
     finally{for(const n of controls.children)n.disabled=false;}
    },'nd-friend-action'));
    row.append(controls);return row;
   }));
   if(!incoming.length)inbox.append(element('li',l('No new requests.','درخواست تازه‌ای نیست.')));
   const caption=l('Requests','درخواست‌ها')+(incoming.length?' ('+incoming.length+')':'');requestTitle.textContent=caption;
   photoJobs.forEach(job=>queuePhoto(...job));drainPhotos();
  }catch{status.textContent=l('Could not load friends.','فهرست دوستان بارگذاری نشد.');}
  finally{busy=false;}
 }
 const handlers=new AbortController();
 function clean(){clearInterval(timer);clearTimeout(suggestionTimer);photoObserver?.disconnect();handlers.abort();}
 function refresh(){if(alive()&&!document.hidden)void load();else if(!alive())clean();}
 const timer=setInterval(refresh,8000);
 window.addEventListener('focus',refresh,{signal:handlers.signal});document.addEventListener('visibilitychange',refresh,{signal:handlers.signal});
 window.addEventListener('pagehide',e=>{if(!e.persisted)clean();},{signal:handlers.signal});
 activeFriendsViews.set(root,clean);void load();return clean;
}
