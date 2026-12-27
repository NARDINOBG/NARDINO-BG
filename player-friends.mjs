import {levelFor} from './backgammon-play/progress.mjs';
import {verifiedSession,accountURL} from './portal-session.mjs';
import {origin,key} from './nardino-auth-config.mjs';

export const local=(en,fa)=>document.documentElement.lang==='fa'?fa:en;
export async function friendRPC(session,name,body={}){
 const response=await fetch(origin+'/rest/v1/rpc/'+name,{
  method:'POST',headers:{apikey:key,Authorization:'Bearer '+session.token,'Content-Type':'application/json'},
  body:JSON.stringify(body)
 });
 if(!response.ok)throw new Error(name);
 const bodyText=await response.text();
 return bodyText?JSON.parse(bodyText):null;
}
export function friendProfile(session,userId=null,playerKey=null){
 return friendRPC(session,'nardino_player_friend_profile',{p_user_id:userId,p_player_key:playerKey});
}
export function gameLabels(profile){
 return [profile?.backgammon&&local('Backgammon','تخته‌نرد'),profile?.card_games&&local('Card Games','بازی‌های ورق')].filter(Boolean).join(' · ');
}
function element(tag,text=''){
 const node=document.createElement(tag);node.textContent=text;return node;
}
let dialog;
function ensureProfileStyles(){
 if(document.querySelector('link[data-player-profile-style]'))return;
 const link=element('link');link.rel='stylesheet';link.href=new URL('./player-profile.css',import.meta.url).href;
 link.dataset.playerProfileStyle='';document.head.append(link);
}
function stat(label,value){
 const row=element('div');row.className='player-profile-stat';
 row.append(element('dt',label),element('dd',value));return row;
}

export async function showPlayerProfile({userId=null,playerKey=null,name='',game='backgammon',localProfile=null,avatarArtwork=null}){
 dialog?.close();
 const panel=element('dialog');
 ensureProfileStyles();
 panel.className='player-profile';
 panel.dir=document.documentElement.dir||'ltr';
 const header=element('div');header.className='player-profile-header';
 const heading=element('h2',local('Player profile','پروفایل بازیکن'));
 heading.id='player-profile-title';panel.setAttribute('aria-labelledby',heading.id);
 const close=element('button','×');close.className='player-profile-close';
 close.setAttribute('aria-label',local('Close','بستن'));close.type='button';close.onclick=()=>panel.close();
 const content=element('div');content.className='player-profile-body';
 const status=element('p',local('Loading profile…','در حال بارگذاری پروفایل…'));
 status.className='player-profile-status';status.setAttribute('role','status');
 header.append(heading,close);panel.append(header,content,status);document.body.append(panel);
 panel.addEventListener('close',()=>panel.remove(),{once:true});
 panel.addEventListener('click',event=>{
  if(event.target!==panel)return;
  const bounds=panel.getBoundingClientRect();
  if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)panel.close();
 });
 panel.showModal();dialog=panel;
 try{
  const session=localProfile?null:await verifiedSession();
  if(!panel.open)return;
  if(!session&&!localProfile){
   const sign=element('a',local('Sign in','ورود'));sign.href=accountURL(location.pathname+location.search);
   content.append(sign);status.textContent=local('Sign in to view profiles and send requests.','برای دیدن پروفایل و فرستادن درخواست وارد شو.');
   return;
  }
  const profile=localProfile??await friendProfile(session,userId,playerKey);
  if(!panel.open)return;
  if(!profile){status.textContent=local('Player profile unavailable.','پروفایل بازیکن در دسترس نیست.');return;}
  const identity=element('div');identity.className='player-profile-identity';
  const username=profile.username||name;
  const portrait=element('div',[...username.trim()][0]?.toUpperCase()??'');
  portrait.className='player-profile-avatar';portrait.setAttribute('aria-hidden','true');
  if(localProfile&&avatarArtwork instanceof SVGSVGElement){
   portrait.textContent='';portrait.classList.add('player-profile-binary');
   const art=avatarArtwork.cloneNode(true);
   const clip=art.querySelector('clipPath[id]'),oldId=clip?.id;
   if(oldId){clip.id='nd-profile-dialog-binary-clip';
    for(const group of art.querySelectorAll('[clip-path]'))
     if(group.getAttribute('clip-path')==='url(#'+oldId+')')group.setAttribute('clip-path','url(#'+clip.id+')');
   }
   portrait.append(art);
  }else if(profile.avatar_url?.startsWith('https://')){
   const avatar=element('img');avatar.src=profile.avatar_url;avatar.alt='';avatar.referrerPolicy='no-referrer';
   avatar.onerror=()=>avatar.remove();portrait.append(avatar);
  }
  const details=element('div');details.append(element('h3',username));
  if(profile.player_id)details.append(element('p',local('Player ID','شناسهٔ بازیکن')+' '+profile.player_id));
  if(profile.member_since){
   const joined=new Date(profile.member_since+'T00:00:00Z');
   if(!Number.isNaN(joined.valueOf())){
    const date=new Intl.DateTimeFormat(document.documentElement.lang,{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'}).format(joined);
    details.append(element('p',local('Member since','عضو از')+' '+date));
   }
  }
  identity.append(portrait,details);content.append(identity);
  if(profile.progress&&(game==='backgammon'||(game==='friends'&&profile.backgammon))){
   const {xp,games,wins,current_streak,best_streak}=profile.progress;
   if(Number.isFinite(xp)){
    const level=element('span',local('Level','سطح')+' '+levelFor(xp));level.className='player-profile-level';
    details.append(level);
   }
   const stats=element('dl');stats.className='player-profile-stats';
   const format=new Intl.NumberFormat(document.documentElement.lang);
   const ratio=games?new Intl.NumberFormat(document.documentElement.lang,{style:'percent',maximumFractionDigits:0}).format(wins/games):'—';
   stats.append(stat(local('Games played','بازی‌های انجام‌شده'),format.format(games)),stat(local('Win rate','درصد برد'),ratio));
   if(Number.isInteger(current_streak)&&Number.isInteger(best_streak)){
    stats.append(stat(local('Current win streak','برد پیاپی فعلی'),format.format(current_streak)),
     stat(local('Best win streak','رکورد برد پیاپی'),format.format(best_streak)));
   }
   content.append(stats);
  }
  function renderAction(){
   actionArea.replaceChildren();
   if(profile.self)return;
   if(profile.status==='accepted'){actionArea.append(element('p',local('Friends','دوست هستید')));return;}
   if(profile.status==='pending'&&!profile.incoming){actionArea.append(element('p',local('Request sent','درخواست فرستاده شد')));return;}
   const incoming=profile.status==='pending';
   for(const [action,label] of incoming?[
    ['accept',local('Accept','قبول')],['decline',local('Decline','رد')]
   ]:[['request',local('Friend request','درخواست دوستی')]]){
    const button=element('button',label);button.type='button';
    button.onclick=async()=>{
     for(const control of actionArea.children)control.disabled=true;
     try{
      const result=await friendRPC(session,'nardino_friend_action',{p_action:action,p_target:profile.user_id});
      profile.status=result.status;profile.incoming=false;status.textContent='';renderAction();
      dispatchEvent(new Event('nardino-notifications-change'));
     }catch{
      status.textContent=local('Could not update the friend request.','درخواست دوستی به‌روز نشد.');
      renderAction();
     }
    };
    actionArea.append(button);
   }
  }
  status.textContent='';
  const actionArea=element('div');actionArea.className='player-profile-actions';content.append(actionArea);renderAction();
  actionArea.hidden=profile.self;
 }catch{status.textContent=local('Could not load the profile.','پروفایل بارگذاری نشد.');}
}
export async function recordPlayerGame(kind,roomId){
 const session=await verifiedSession();
 return session?friendRPC(session,'nardino_record_player_game',{p_kind:kind,p_room_id:roomId}):false;
}
export function bindPlayerProfile(node,readProfile){
 node.setAttribute('role','button');node.tabIndex=0;node.style.cursor='pointer';
 const open=()=>{const player=readProfile();if(player)void showPlayerProfile(player);};
 node.addEventListener('click',open);
 node.addEventListener('keydown',event=>{
  if(event.key==='Enter'||event.key===' '){event.preventDefault();open();}
 });
 return node;
}
