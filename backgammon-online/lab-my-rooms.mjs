import {friendlySession} from './friendly-api.mjs';

export function makeMyRooms({fa=false,session=friendlySession}={}){
 const l=(en,local)=>fa?local:en;
 const el=(tag,cls='',text='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;};
 const panel=el('section','lab-my-rooms'),heading=el('h2','',l('My Rooms','اتاق‌های من')),notice=el('p','lab-my-rooms-status'),list=el('div','lab-my-rooms-list');
 heading.tabIndex=-1;
 const refresh=el('button','lab-friend-choice',l('Refresh','به‌روزرسانی'));refresh.type='button';
 notice.setAttribute('role','status');panel.append(heading,refresh,notice,list);panel.hidden=true;
 let sequence=0,api=null,rooms=[],busy=false,confirmation='';
 const statuses={pending:l('Pending','در انتظار'),accepted:l('Accepted','پذیرفته شد'),declined:l('Declined','رد شد'),expired:l('Expired','منقضی شد'),live:l('Live','در حال بازی')};
 const date=new Intl.DateTimeFormat(fa?'fa':'en',{dateStyle:'medium',timeStyle:'short'});
 const write=t=>{notice.textContent=t;};
 function describe(room){
  const point=String(room.length??'').match(/^(\d+):\d+$/)?.[1];
  const style=room.style==='traditional'?l('Traditional Iranian','سنتی ایرانی'):room.style==='modern'?l('International','بین‌المللی'):'';
  const onOff=(name,value)=>typeof value==='boolean'?name+': '+(value?l('On','روشن'):l('Off','خاموش')):'';
  const time=Number.isFinite(Date.parse(room.starts_at))?date.format(new Date(room.starts_at)):'';
  return [style,point&&point+' '+l(point==='1'?'point':'points','امتیاز'),onOff(l('Double Cube','داو'),room.doubling),onOff(l('Auto Roll','تاس خودکار'),room.auto_roll),room.now&&l('Play Now','همین الان'),time].filter(Boolean).join(' · ');
 }
 function repaint(){
  list.replaceChildren();
  if(!rooms.length&&!busy)list.append(el('p','',l('No private rooms yet.','هنوز اتاق خصوصی نداری.')));
  for(const room of rooms){
   const group=el('section','lab-my-rooms-group');
   group.append(el('p','lab-my-rooms-settings',describe(room)));
   if(!(room.invitees||[]).length)group.append(el('p','',l('No invited players in this room.','کسی به این اتاق دعوت نشده.')));
   for(const person of room.invitees||[]){
    const row=el('div','lab-my-rooms-row'),identity=el('span','lab-my-rooms-identity'),name=person.name||l('Invited player','بازیکن دعوت‌شده');
    try{const src=new URL(person.avatar);if(src.protocol==='https:'){const img=el('img','lab-my-rooms-avatar');img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.src=src.href;identity.append(img);}}catch{}
    identity.append(el('strong','',name));row.append(identity,el('span','',person.role==='spectator'?l('Spectator','تماشاگر'):l('Opponent','حریف')),el('span','',statuses[person.status]||''));
    if(person.can_cancel){
     const key=[room.id,person.id,person.role].join(':');
     const cancel=el('button','lab-friend-choice',confirmation===key?l('Confirm Cancel','تأیید لغو'):l('Cancel','لغو'));cancel.type='button';cancel.disabled=busy;
     cancel.setAttribute('aria-label',cancel.textContent+': '+name);
     cancel.onclick=()=>{
      if(confirmation!==key){confirmation=key;write(l('Cancel this invitation only?','فقط همین دعوت لغو شود؟'));repaint();[...list.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')===l('Confirm Cancel','تأیید لغو')+': '+name)?.focus();return;}
      void remove(room,person);
     };
     row.append(cancel);
     if(confirmation===key){const keep=el('button','lab-friend-choice',l('Keep','نگه دار'));keep.type='button';keep.disabled=busy;keep.onclick=()=>{confirmation='';write('');repaint();};row.append(keep);}
    }
    group.append(row);
   }
   list.append(group);
  }
 }
 async function load(message=''){
  const version=++sequence;busy=true;refresh.disabled=true;confirmation='';write(l('Loading rooms…','در حال دریافت اتاق‌ها…'));repaint();
  try{
   const client=await session();
   if(version!==sequence)return;
   api=client;
   if(!client){rooms=[];write(l('Sign in to see your rooms.','برای دیدن اتاق‌ها وارد شو.'));return;}
   const result=await client.rpc('my_rooms_v1',{});
   if(version!==sequence)return;
   if(!Array.isArray(result))throw new Error('My Room response was not a list');
   rooms=result;write(message);
  }catch{if(version===sequence){rooms=[];write(l('Could not load rooms. Try refreshing.','اتاق‌ها باز نشدند. دوباره امتحان کن.'));}}
  finally{if(version===sequence){busy=false;refresh.disabled=false;repaint();}}
 }
 async function remove(room,person){
  if(!api||busy)return;
  const version=sequence;busy=true;refresh.disabled=true;repaint();
  try{
   const result=await api.rpc('revoke_invite_v1',{p_booking:room.id,p_user:person.id,p_role:person.role});
   if(version!==sequence)return;
   await load(result===true?l('Invitation cancelled. The room is still open.','دعوت لغو شد. اتاق همچنان باز است.'):l('This invitation can no longer be cancelled.','این دعوت دیگر قابل لغو نیست.'));
  }catch{
   if(version!==sequence)return;
   busy=false;refresh.disabled=false;confirmation='';write(l('Could not cancel the invitation.','دعوت لغو نشد.'));repaint();
  }
 }
 refresh.onclick=()=>{if(!busy)void load();};
 return {panel,open(){panel.hidden=false;return load();},close(){sequence++;api=null;rooms=[];confirmation='';panel.hidden=true;list.replaceChildren();}};
}
