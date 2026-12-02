import {verifiedSession} from './portal-session.mjs';
import {origin,key} from './nardino-auth-config.mjs';
const $=id=>document.getElementById(id);
const fa=()=>document.documentElement.lang.startsWith('fa');
const l=(en,faText)=>fa()?faText:en;
const text=(tag,value)=>{const node=document.createElement(tag);node.textContent=value;return node;};
function api(session,path,body){
 const headers={apikey:key,Authorization:'Bearer '+session.token};
 if(body!==undefined)headers['Content-Type']='application/json';
 return fetch(origin+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body)});
}
async function rpc(session,name,args={}){
 const response=await api(session,'/rest/v1/rpc/'+name,args);
 if(!response.ok)throw new Error(await response.text());
 return response.json();
}
export async function renderFriends(root,accountURL){
 root.replaceChildren();
 const session=await verifiedSession();
 if(!session){root.append(text('p',l('Sign in to manage friends.','برای مدیریت دوستان وارد شو.')));
  const sign=document.createElement('a');sign.href=accountURL('/contacts.html');sign.textContent=l('Sign in or register','ورود یا ثبت‌نام');root.append(sign);return;}
 const note=text('p','');note.setAttribute('role','status');
 const search=document.createElement('form');search.className='portal-fields';
 const input=document.createElement('input');input.type='search';input.minLength=2;input.maxLength=80;input.placeholder=l('Username or Player ID','نام کاربری یا شناسهٔ بازیکن');input.required=true;
 const searchButton=text('button',l('Search players','جست‌وجوی بازیکنان'));searchButton.type='submit';search.append(input,searchButton);
 const results=text('ul','');results.className='portal-list';
 const inbox=text('section','');const friends=text('section','');
 const inboxTitle=text('h2',l('Requests and friends','درخواست‌ها و دوستان'));
 const friendList=text('ul','');friendList.className='portal-list';
 const chat=text('section','');chat.className='portal-fields';
 const header=text('h2',l('Private chat','گفت‌وگوی خصوصی'));
 const transcript=text('div','');transcript.className='portal-list';transcript.setAttribute('aria-live','polite');
 const form=document.createElement('form');form.className='portal-fields';
 const message=document.createElement('textarea');message.maxLength=50;message.rows=2;message.placeholder=l('Message · up to 50 characters','پیام · حداکثر ۵۰ نویسه');
 const send=text('button',l('Send','ارسال'));send.type='submit';form.append(message,send);
 const selected={friend:null};
 async function loadInbox(){
  try{
   const rows=await rpc(session,'nardino_friend_inbox');inbox.replaceChildren(inboxTitle);
   friendList.replaceChildren();
   const accepted=rows.filter(row=>row.status==='accepted');
   for(const row of accepted){
    const li=document.createElement('li'),open=text('button',row.username);open.type='button';open.onclick=()=>{selected.friend=row;header.textContent=l('Private chat with ','گفت‌وگو با ')+row.username;loadMessages();};
    li.append(open);friendList.append(li);
   }
   for(const row of rows.filter(item=>item.status==='pending')){
    const li=document.createElement('li');li.append(text('span',row.username+' · '+(row.from_me?l('Request sent','درخواست فرستاده شد'):l('Friend request','درخواست دوستی'))+' '));
    if(!row.from_me){
     for(const [action,label] of [['accept',l('Accept','تأیید')],['decline',l('Decline','رد')]]){
      const button=text('button',label);button.type='button';button.onclick=async()=>{await rpc(session,'nardino_friend_action',{p_action:action,p_target:row.user_id});await loadInbox();};li.append(button);
     }
    }
    inbox.append(li);
   }
   friends.replaceChildren(text('h2',l('Friends','دوستان')),friendList);
  }catch{note.textContent=l('Could not load friends.','بارگذاری دوستان انجام نشد.');}
 }
 async function loadMessages(){
  if(!selected.friend)return;
  const q=new URLSearchParams({select:'id,sender_id,body,created_at',or:'(and(sender_id.eq.'+session.user.id+',recipient_id.eq.'+selected.friend.user_id+'),and(sender_id.eq.'+selected.friend.user_id+',recipient_id.eq.'+session.user.id+'))',order:'created_at.asc',limit:'100'});
  try{
   const response=await api(session,'/rest/v1/nardino_friend_messages?'+q);
   if(!response.ok)throw new Error('messages');
   const rows=await response.json();transcript.replaceChildren(...rows.map(row=>{
    const item=text('p',(row.sender_id===session.user.id?'You: ':'')+row.body);item.dataset.message=row.id;return item;
   }));
  }catch{note.textContent=l('Could not load this chat.','بارگذاری گفت‌وگو انجام نشد.');}
 }
 search.onsubmit=async event=>{
  event.preventDefault();results.replaceChildren();
  try{
   const rows=await rpc(session,'nardino_friend_directory',{p_query:input.value.trim()});
   results.replaceChildren(...rows.map(row=>{
    const li=document.createElement('li');li.append(text('span',row.username+' · '+row.public_player_id+' '));
    const button=text('button',l('Request friendship','درخواست دوستی'));button.type='button';button.onclick=async()=>{await rpc(session,'nardino_friend_action',{p_action:'request',p_target:row.user_id});button.disabled=true;button.textContent=l('Request sent','درخواست فرستاده شد');};li.append(button);return li;
   }));
  }catch{note.textContent=l('Search failed.','جست‌وجو انجام نشد.');}
 };
 form.onsubmit=async event=>{
  event.preventDefault();if(!selected.friend||!message.value.trim())return;
  try{
   const response=await api(session,'/rest/v1/nardino_friend_messages',{sender_id:session.user.id,recipient_id:selected.friend.user_id,body:message.value.trim()});
   if(!response.ok)throw new Error('send');message.value='';await loadMessages();
  }catch{note.textContent=l('Message could not be sent.','ارسال پیام انجام نشد.');}
 };
 chat.append(header,transcript,form);inbox.append(friendList);root.append(search,results,inbox,friends,chat,note);
 await loadInbox();
 setInterval(()=>{void loadInbox();if(selected.friend)void loadMessages();},15000);
}
