import {mountInviteShare} from '../invite-share.mjs?v=compact1';
export function createPrivateRoomShare({api,local,currentLang,onOpponentInvited,opponentOnly=false,directRoles=false}){
const tokenPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const node=(tag,content,cls)=>Object.assign(document.createElement(tag),{textContent:content,className:cls||''});
const readyShares=new Map();
let friendPickerCount=0;
function friendPanel(item,role){
 const panel=node('div','','native-friend-share');panel.hidden=true;
 panel.id='private-invite-friends-'+(++friendPickerCount);
 const status=node('p','');status.setAttribute('role','status');
 const title=node('button',local('Friends List','فهرست دوستان'),'bg-button');title.type='button';
 title.setAttribute('aria-controls',panel.id);title.setAttribute('aria-expanded','false');
 const pick=document.createElement('select');pick.setAttribute('aria-label',local('Choose a friend','یک دوست انتخاب کن'));
 const empty=node('option',local('Choose a friend','یک دوست انتخاب کن'));empty.value='';pick.append(empty);
 const invite=node('button',local('Invite','دعوت کن'),'bg-button');invite.type='button';
 invite.onclick=async()=>{
  if(invite.disabled)return;
  invite.disabled=true;
  try{
  const to=pick.value;
  if(!tokenPattern.test(to))return;
  const sent=await api.rpc('invite_friend_v1',{p_booking:item.id,p_user:to,p_role:role});
  if(!sent){status.textContent=local('This invitation could not be added.','این دعوت ثبت نشد.');return;}
  status.textContent=role==='spectator'
   ?local('Spectator selected. The in-app invitation appears one minute after the opponent accepts.','تماشاگر انتخاب شد. دعوت داخل ناردینو یک دقیقه بعد از پذیرش حریف نمایش داده می‌شود.')
   :local('Invitation sent in Nardino. Only this friend can use the opponent link.','دعوت داخل ناردینو فرستاده شد. فقط همین دوست می‌تواند از لینک حریف استفاده کند.');
  if(role==='opponent')await onOpponentInvited?.();
  }catch{status.textContent=local('The invite couldn’t be completed. Try again.','دعوت انجام نشد. دوباره امتحان کن.');}
  finally{invite.disabled=!tokenPattern.test(pick.value);}
 };
 invite.disabled=true;pick.disabled=true;
 pick.addEventListener('change',()=>{invite.disabled=!tokenPattern.test(pick.value);});
 panel.append(pick,invite,status);
 let loaded=false,loading=false;
 title.addEventListener('click',async()=>{
  panel.hidden=!panel.hidden;title.setAttribute('aria-expanded',String(!panel.hidden));
  if(panel.hidden||loaded||loading)return;loading=true;status.textContent='';
  try{
   const contacts=await api.request('rpc/nardino_friend_inbox',{});
   const friends=[...new Map(contacts.filter(r=>r.status==='accepted'&&tokenPattern.test(r.user_id||'')).map(r=>[r.user_id,r])).values()];
   friends.sort((a,b)=>a.username.localeCompare(b.username,currentLang()));
   for(const friend of friends){const opt=node('option',friend.username);opt.value=friend.user_id;pick.append(opt);}
   pick.disabled=!friends.length;loaded=true;
   if(!friends.length)status.textContent=local('No accepted friends to invite.','دوست تأییدشده‌ای برای دعوت نیست.');
  }catch{status.textContent=local('Could not load friends. Close and reopen the list to try again.','فهرست دوستان باز نشد. ببند و دوباره باز کن.');}
  finally{loading=false;}
 });
 return {title,panel};
}
function sharePanel(item,role){
 const lang=currentLang();
 const rolePanel=node('details','','private-share-role');
 rolePanel.dataset.shareRole=role;
 rolePanel.append(node('summary',role==='opponent'?local('Invite Opponent','دعوت حریف'):local('Invite Spectator','دعوت تماشاچی'),'bg-button'));
 const row=node('div','','private-share-channel-row'),box=node('div','','private-share-transport');
 const friends=role==='opponent'&&item.named_opponent?null:friendPanel(item,role);
 if(friends)row.append(friends.title);
 row.append(box);rolePanel.append(row);if(friends)rolePanel.append(friends.panel);
 let loaded=false,loading=false;
 rolePanel.addEventListener('toggle',async()=>{
  if(!rolePanel.open||loading||loaded)return;
  loading=true;
  try{
   const token=role==='opponent'
    ?await api.rpc('make_opponent_link_v1',{p_booking:item.id})
    :await api.request('rpc/nardino_create_friendly_watch_link',{p_booking:item.id});
   if(!tokenPattern.test(token||''))throw new Error('LINK_UNAVAILABLE');
   const url=new URL(role==='opponent'?'./friendly-invitations.html':'./watch.html',import.meta.url);
   url.searchParams.set('lang',lang);
   if(role==='opponent'){if(opponentOnly)url.searchParams.set('lab','1');url.hash=new URLSearchParams({opponent:token}).toString();}
   else url.searchParams.set('spectate',token);
   mountInviteShare(box,{url:url.href,role,game:'backgammon',lang,host:item.host,guest:item.opponent,
    startsAt:item.starts_at,length:item.length,inline:true,copyIcon:true,compact:true,targeted:role==='opponent'&&item.named_opponent===true});
   loaded=true;
  }catch{box.textContent=local('This link is unavailable. Close and reopen this section to try again.','لینک در دسترس نیست. این بخش را ببند و دوباره باز کن.');}
  finally{loading=false;}
 });
 return rolePanel;
}
function roomShare(item){
 const opponent=!item.accepted&&!item.room&&item.opponent_link_status!=='declined'&&Date.parse(item.starts_at)>Date.now();
 if(opponentOnly&&!directRoles&&!opponent)return document.createDocumentFragment();
 const key=item.id+':'+currentLang(),signature=[opponent,item.named_opponent,item.opponent].join('|');
 const previous=readyShares.get(key);
 if(previous?.signature===signature)return previous.panel;
 const panel=node(directRoles?'div':'details','','private-room-share'+(directRoles?' lab-private-invite-actions':''));
 if(directRoles){
  if(opponent)panel.append(sharePanel(item,'opponent'));
  panel.append(sharePanel(item,'spectator'));
 }else{
  panel.append(node('summary',local('Share Game','اشتراک بازی'),'bg-button'),sharePanel(item,opponent?'opponent':'spectator'));
  if(opponent&&!opponentOnly)panel.append(sharePanel(item,'spectator'));
  panel.open=Boolean(previous?.panel.open);
 }
 const opened=previous?.panel.querySelector('details[data-share-role][open]')?.dataset.shareRole;
 if(opened){const rolePanel=Array.from(panel.querySelectorAll('details[data-share-role]')).find(el=>el.dataset.shareRole===opened);if(rolePanel)rolePanel.open=true;}
 readyShares.set(key,{signature,panel});return panel;
}
return roomShare;
}
