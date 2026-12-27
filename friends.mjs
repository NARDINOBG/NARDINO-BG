import {playerLookupKey} from './username-rules.mjs?v=516';
import {reportSitePresence} from './site-presence.mjs';
import {verifiedSession} from './portal-session.mjs';
import {friendRPC,friendProfile,showPlayerProfile,local as l} from './player-friends.mjs';

function element(tag,text=''){
 const node=document.createElement(tag);node.textContent=text;return node;
}
function playerButton(item){
 const node=button(item.username,()=>showPlayerProfile({userId:item.user_id,name:item.username,game:'friends'}));
 node.className='friend-player';
 if(item.public_player_id)node.append(element('small',item.public_player_id));
 return node;
}
function presenceLight(value){
 const dot=element('span');dot.className='friend-presence';
 const labels={online:l('Online','آنلاین'),playing:l('In game','در حال بازی'),offline:l('Offline','آفلاین')};
 dot.dataset.presence=value??'unknown';
 const label=labels[value]??l('Status unavailable','وضعیت در دسترس نیست');
 dot.title=label;dot.setAttribute('role','img');dot.setAttribute('aria-label',label);return dot;
}
function button(label,action){
 const node=element('button',label);node.type='button';node.onclick=action;return node;
}
export function renderFriends(root){
 const layout=element('div');layout.className='friends-columns';
 const lookup=element('form');lookup.className='friend-player-lookup';
 const idLabel=element('label',l('Username or Player ID','نام کاربری یا شناسهٔ بازیکن'));idLabel.htmlFor='friend-lookup-player-id';
 const idInput=element('input');idInput.id=idLabel.htmlFor;idInput.type='text';idInput.dir='ltr';idInput.autocomplete='off';
 idInput.spellcheck=false;idInput.autocapitalize='none';idInput.enterKeyHint='search';idInput.maxLength=32;idInput.required=true;
 idInput.placeholder='mehrdad1';
 const search=element('button',l('Find player','پیدا کردن بازیکن'));search.type='submit';
 const field=element('div');field.className='friend-player-lookup-fields';field.append(idInput,search);
 const help=element('p',l('Use their exact username or 8-character Player ID.','نام کاربری دقیق یا شناسهٔ هشت‌کاراکتری بازیکن را وارد کن.'));
 help.id='friend-lookup-help';idInput.setAttribute('aria-describedby',help.id);
 lookup.append(idLabel,field,help);
 idInput.addEventListener('input',()=>idInput.setCustomValidity(''));
 lookup.addEventListener('submit',async event=>{
  event.preventDefault();
  const playerKey=playerLookupKey(idInput.value);
  if(!playerKey){
   idInput.setCustomValidity(l('Enter a username or an 8-character Player ID.','نام کاربری یا شناسهٔ هشت‌کاراکتری بازیکن را وارد کن.'));
   idInput.reportValidity();return;
  }
  idInput.value=playerKey;search.disabled=true;
  try{await showPlayerProfile({playerKey,game:'friends'});}
  finally{search.disabled=false;}
 });
 const members=element('section');members.className='friends-members';
 const friends=element('ul');friends.className='friends-list';
 members.append(element('h2',l('Members','دوستان')),friends);
 const requests=element('section');requests.id='requests';requests.tabIndex=-1;
 const incoming=element('ul');incoming.className='friends-list';
 requests.append(element('h2',l('Requests','درخواست‌ها')),incoming);
 const status=element('p');status.setAttribute('role','status');
 layout.append(members,requests);root.replaceChildren(lookup,layout,status);
 if(location.hash==='#requests')requests.focus();
 let busy=false;
 const alphabet=new Intl.Collator(document.documentElement.lang,{sensitivity:'base',numeric:true});
 async function load(){
  if(!root.contains(layout)||document.hidden||busy)return;
  busy=true;
  try{
   const session=await verifiedSession();
   if(!root.contains(layout))return;
   if(!session){status.textContent=l('Friends are available in your signed-in session.','فهرست دوستان در نشست حساب کاربری‌ات در دسترس است.');return;}
   await reportSitePresence(session).catch(()=>{});
   const [rows,presence]=await Promise.all([
    friendRPC(session,'nardino_friend_inbox'),
    friendRPC(session,'nardino_friend_presence').catch(()=>[])
   ]);
   const present=new Map(presence.map(item=>[item.user_id,item.presence]));
   if(!root.contains(layout))return;
   status.textContent='';
   const accepted=[...new Map(rows.filter(item=>item.status==='accepted').map(item=>[item.user_id,item])).values()]
    .sort((a,b)=>alphabet.compare(a.username,b.username));
   friends.replaceChildren(...accepted.map(item=>{
    const row=element('li');
    row.append(presenceLight(present.get(item.user_id)),playerButton(item));
    const badges=element('span');badges.className='friend-game-labels';row.append(badges);
    void friendProfile(session,item.user_id).then(profile=>{
     if(profile?.backgammon)badges.append(element('small',l('Backgammon','تخته‌نرد')));
     if(profile?.card_games)badges.append(element('small',l('Card Games','بازی‌های ورق')));
    }).catch(()=>{});
    return row;
   }));
   if(!accepted.length)friends.append(element('li',l('No friends yet.','فهرست دوستان هنوز خالی است.')));
   const pending=rows.filter(item=>item.status==='pending'&&!item.from_me);
   incoming.replaceChildren(...pending.map(item=>{
    const row=element('li');
    row.append(playerButton(item));
    const controls=element('span');controls.className='friend-request-actions';
    for(const [action,label] of [['accept',l('Accept','قبول')],['decline',l('Decline','رد')]]){
     controls.append(button(label,async()=>{
      const buttons=[...controls.children];buttons.forEach(control=>control.disabled=true);
      try{
       await friendRPC(session,'nardino_friend_action',{p_action:action,p_target:item.user_id});
       row.remove();dispatchEvent(new Event('nardino-notifications-change'));void load();
      }catch{status.textContent=l('Could not update the request.','درخواست به‌روز نشد.');}
      finally{buttons.forEach(control=>control.disabled=false);}
     }));
    }
    row.append(controls);return row;
   }));
  }catch{status.textContent=l('Could not load friends.','فهرست دوستان بارگذاری نشد.');}
  finally{busy=false;}
 }
 void load();
 const timer=setInterval(()=>{if(!root.contains(layout))clearInterval(timer);else void load();},8000);
 function refreshVisible(){if(root.contains(layout)&&!document.hidden)void load();}
 addEventListener('focus',refreshVisible);
 document.addEventListener('visibilitychange',refreshVisible);
 addEventListener('pagehide',()=>clearInterval(timer),{once:true});
}
