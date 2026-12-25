import {showPrivateMatchLoading} from '../private-match-loading.mjs?v=402';
import {friendlySession} from './friendly-api.mjs';
import {createPrivateRoomShare} from './private-room-share.mjs?v=358';
import {formatMatchCountdown} from '../match-waiting.mjs?v=1';
import {matchServerOffset} from '../private-schedule.mjs?v=1';
const key=id=>/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id||'');
const el=(tag,text='',cls='')=>Object.assign(document.createElement(tag),{textContent:text,className:cls});
export function createPrivateWait({fa,onConnect,onCancel,session=friendlySession}){
 const L=(en,per)=>fa?per:en, lang=fa?'fa':'en';
 addEventListener('pageshow',event=>{if(event.persisted)clearLoading();});
 const box=el('section','','lab-quick-panel lab-private-wait');box.hidden=true;
 const title=el('h2');title.tabIndex=-1;title.setAttribute('aria-live','polite');
 const pair=el('div','','lab-quick-pair'), vs=el('span','','lab-quick-vs-stack'), lights=el('span','','lab-quick-lights');
 const spec=el('div','','lab-private-wait-specs'),date=el('p'),timer=el('p','','lab-quick-time'),status=el('p','','lab-quick-status'),shares=el('div');
 const cancel=el('button',L('Cancel','لغو'),'lab-entry-mode lab-private-cancel'),cancelRow=el('div','','lab-quick-actions');cancel.type='button';cancelRow.append(cancel);
 timer.setAttribute('role','timer');timer.setAttribute('aria-live','off');status.setAttribute('role','status');
 lights.setAttribute('aria-hidden','true');for(let i=0;i<3;i++)lights.append(el('i'));vs.append(el('span','VS','lab-quick-vs'),lights);
 box.append(title,pair,spec,date,timer,status,shares,cancelRow);
 let state=null,pollId,clockId,loadingPanel,loadingSince=0,loadingShown=false,nonce=0,api,shareFactory,busy=false,cancelling=false,offset=0,lastRoster='',lastSpec='',lastInviteNode;
 function avatar(label,url,pending=false){
  const col=el('div','','lab-quick-profile'),a=el('span',label?[...label][0].toUpperCase():'','lab-quick-avatar');
  if(url)try{const src=new URL(url,location.href);if(src.protocol==='https:'){const img=el('img');img.alt='';img.referrerPolicy='no-referrer';img.src=src.href;img.onerror=()=>img.remove();a.append(img);}}catch{}
  if(pending){a.classList.add('searching','lab-private-pending-seat');const ns='http://www.w3.org/2000/svg',o=document.createElementNS(ns,'svg'),r=document.createElementNS(ns,'circle');
   for(const [k,v] of Object.entries({class:'lab-quick-orbit',viewBox:'0 0 52 52','aria-hidden':'true',focusable:'false'}))o.setAttribute(k,v);
   for(const [k,v] of Object.entries({cx:26,cy:26,r:23,fill:'none',stroke:'#f2cb85','stroke-width':2,'stroke-dasharray':'4 3','stroke-linecap':'round'}))r.setAttribute(k,v);
   o.append(r);a.append(o);
  }
  col.append(a,el('strong',label));return col;
 }
 function tick(){
  if(!state)return;
  const start=Date.parse(state.item?.accepted?state.item?.starts_at||'':state.item?.accept_until||state.config?.p_start||''),left=start-Date.now()-offset;
  timer.hidden=!Number.isFinite(start)||left<=0||Boolean(state.item?.room||state.item?.expired||state.item?.finished);
  if(!timer.hidden)timer.textContent=(state.item?.accepted?L('Starts in: ','شروع تا: '):L('Time left to accept: ','فرصت پذیرش: '))+formatMatchCountdown(left,lang);
 }
 function render(){
  if(!state)return;const {item,player,config}=state,b=item||{},done=Boolean(b.room),accepted=Boolean(b.accepted||done),closed=Boolean(b.expired||b.finished||b.opponent_link_status==='declined');
  const start=(b.private_play_now||config?.p_play_now)?b.requested_at||config?.local_requested_at:b.starts_at||config?.p_start;const host=b.host||L('You','شما'),guest=b.opponent||player?.name||'',img=b.opponent_avatar||player?.avatar||'';
  const label=closed?(b.finished?L('Match ended','بازی تمام شد'):b.opponent_link_status==='declined'?L('Invitation declined','دعوت رد شد'):L('Invitation expired','مهلت دعوت تمام شد')):accepted?L('Accepted','پذیرفته شد'):L('Waiting to Connect','در انتظار اتصال');
  if(title.textContent!==label)title.textContent=label;box.classList.toggle('lab-private-connected',done);
  const roster=JSON.stringify([host,b.host_avatar,guest,img,done,closed]);if(roster!==lastRoster){lastRoster=roster;pair.replaceChildren(avatar(host,b.host_avatar),vs,avatar(guest,img,!done&&!closed));}
  const point=parseInt(String(b.length||config?.p_length||'').split(':')[0],10),style=b.style||config?.p_style;
  const a=b.auto_roll??config?.p_auto_roll, d=b.doubling??config?.p_doubling;
  const labels=[];
  if(Number.isFinite(point)){const n=new Intl.NumberFormat(lang).format(point);labels.push(fa?n+' امتیاز':n+(point===1?' point':' points'));}
  if(style)labels.push(style==='traditional'?L('Iranian rules','قوانین ایرانی'):L('International rules','قوانین بین‌المللی'));
  if(typeof d==='boolean')labels.push(L('Double Cube','دابل کیوب')+': '+(d?L('On','روشن'):L('Off','خاموش')));
  if(typeof a==='boolean')labels.push(L('Auto Roll','تاس خودکار')+': '+(a?L('On','روشن'):L('Off','خاموش')));
  if(JSON.stringify(labels)!==lastSpec){lastSpec=JSON.stringify(labels);spec.replaceChildren(...labels.map(t=>el('p',t)));}
  if(Number.isFinite(Date.parse(start)))date.textContent=((b.private_play_now||config?.p_play_now)?L('Play Now · ','همین الان · '):L('Start · ','شروع · '))+new Intl.DateTimeFormat(lang,{dateStyle:'full',timeStyle:'short'}).format(new Date(start));else date.textContent='';
  cancelRow.hidden=accepted;
  cancel.disabled=cancelling;
  cancel.textContent=closed?L('Back to Create Room','بازگشت به ساخت اتاق'):cancelling?L('Cancelling…','در حال لغو…'):L('Cancel','لغو');
  if(!closed&&!done&&shareFactory&&item&&!config?.p_play_now&&!(config?.invited_roles?.includes('opponent')&&config?.invited_roles?.includes('spectator'))){const panel=shareFactory(item);if(panel!==lastInviteNode){lastInviteNode=panel;shares.replaceChildren(panel);}}else if(shares.childNodes.length){lastInviteNode=null;shares.replaceChildren();}
  tick();
 }
 function startLoading(force=false){if(!loadingPanel&&(!loadingShown||force)&&!document.hidden){loadingPanel=showPrivateMatchLoading(fa);loadingShown=true;loadingSince=Date.now();}}
 function clearLoading(){loadingPanel?.close();loadingPanel=null;}
 function connect(){
  if(!state||cancelling||!key(state.item?.room)||document.hidden)return;
  const out=state.item;startLoading(true);stop(true);onConnect(out.room,out.id);
 }
 cancel.onclick=async()=>{
  if(!state||cancelling||state.item?.accepted||state.item?.room)return;
  if(state.item?.expired||state.item?.finished||state.item?.opponent_link_status==='declined'){stop();onCancel();return;}
  const run=nonce,id=state.booking;cancelling=true;clearTimeout(pollId);render();
  try{
   const client=api||await session();
   if(run!==nonce)return;
   if(!client)throw Error('SIGN_IN');
   const ok=await client.rpc('cancel_pending_private_v1',{p_booking:id});
   if(run!==nonce)return;
   if(ok===true){stop();onCancel();return;}
   status.textContent=L('This invitation is no longer waiting for acceptance.','این دعوت دیگر در انتظار پذیرش نیست.');
  }catch(error){if(run===nonce)status.textContent=error.message==='SIGN_IN'?L('Sign in to cancel this invitation.','برای لغو دعوت دوباره وارد حساب شو.'):L('Could not cancel. Try again.','دعوت لغو نشد. دوباره امتحان کن.');}
  finally{if(run===nonce){cancelling=false;render();schedule();}}
 };
 function schedule(){clearTimeout(pollId);if(state&&!document.hidden)pollId=setTimeout(refresh,2200);}
 async function refresh(){
  if(!state||busy||cancelling||document.hidden)return;
  const run=nonce;busy=true;
  try{
   if(!api){api=await session();if(run!==nonce)return;if(!api)throw Error('SIGN_IN');}
   if(!shareFactory)shareFactory=createPrivateRoomShare({api,local:L,currentLang:()=>lang,onOpponentInvited:()=>refresh(),opponentOnly:true,directRoles:true});
   const id=state.booking;let t0=Date.now();let rows=await api.rpc('invitations',{p_booking:id});if(run!==nonce)return;
   offset=matchServerOffset(rows?.[0]?.server_time,t0,Date.now(),offset);
   let item=(rows||[]).find(x=>x.id===id&&x.role==='host');if(!item){status.textContent=L('Waiting for room details…','در انتظار جزئیات اتاق…');return;}
   const playNow=item.private_play_now||state.config?.p_play_now;
   if(item.accepted&&!item.finished&&!item.expired&&(playNow||key(item.room)))startLoading();
   if(item.accepted&&!item.finished&&!item.expired&&!item.room&&(item.reminder||playNow)&&!item.checked_in){
    try{await api.rpc('check_in',{p_booking:id});}catch{}
    if(run!==nonce)return;
    rows=await api.rpc('invitations',{p_booking:id});if(run!==nonce)return;item=(rows||[]).find(x=>x.id===id&&x.role==='host')||item;
   }
   if(item.accepted&&!item.finished&&!item.expired&&!item.room&&(playNow||Date.parse(item.starts_at)<=Date.now()+offset)){
    try{await api.rpc('open',{p_booking:id});}catch{}
    if(run!==nonce)return;
    rows=await api.rpc('invitations',{p_booking:id});if(run!==nonce)return;item=(rows||[]).find(x=>x.id===id&&x.role==='host')||item;
   }
   state.item=item;status.textContent=state.failed?.length?L('Some invitations could not be sent. Use the invite buttons to retry.','بعضی دعوت‌ها نرسید. از دکمه‌های دعوت دوباره امتحان کن.'):'';
   if(key(item.room)&&!item.expired&&!item.finished){connect();return;}
   if(item.expired||item.finished||item.opponent_link_status==='declined'||loadingPanel&&Date.now()-loadingSince>18000)clearLoading();
   render();
  }catch(error){if(run===nonce)status.textContent=error.message==='SIGN_IN'?L('Sign in again to reconnect to this room.','برای اتصال به اتاق دوباره وارد حساب شو.'):L('Connection interrupted. Retrying…','ارتباط قطع شد؛ دوباره تلاش می‌کنیم…');}
  finally{if(run===nonce){busy=false;schedule();}}
 }
 function stop(preserveLoading=false){
  nonce++;state=null;busy=false;cancelling=false;clearTimeout(pollId);clearInterval(clockId);if(!preserveLoading)clearLoading();box.hidden=true;
 }
 function show({booking,player,config,failed=[]}){
  if(!key(booking))return;
  stop();loadingShown=false;state={booking,player,config,failed};lastRoster='';lastSpec='';lastInviteNode=null;shares.replaceChildren();shareFactory=null;offset=0;status.textContent='';box.hidden=false;render();clockId=setInterval(tick,250);
  title.focus({preventScroll:true});void refresh();
 }
 document.addEventListener('visibilitychange',()=>{if(state){if(document.hidden){clearTimeout(pollId);}else void refresh();}});
 return {box,show,stop};
}
