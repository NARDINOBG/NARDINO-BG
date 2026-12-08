const params=new URLSearchParams(location.search);
const room=params.get('room'), at=params.get('at');
const lang=params.get('lang')==='fa'?'fa':'en';
const say=(en,fa)=>lang==='fa'?fa:en;
const status=document.getElementById('status'), rooms=document.getElementById('rooms');
document.documentElement.lang=lang;
document.documentElement.dir=lang==='fa'?'rtl':'ltr';
status.textContent=say('Waiting for the host…','در انتظار پاسخ میزبان…');
rooms.textContent=say('Back to rooms','بازگشت به اتاق‌ها');

const client=window.nardinoMatchSession.create(room);
const refresh=document.getElementById('refresh'),cancel=document.getElementById('cancel');
refresh.textContent=say('Refresh','تازه‌سازی');
cancel.textContent=say('Cancel request','لغو درخواست');
let running=false,done=false,refreshQueued=false,cancelling=false;
refresh.addEventListener('click',()=>{
 if(done)return;
 if(running)refreshQueued=true;
 else poll();
});
cancel.addEventListener('click',async()=>{
 if(done||cancelling||!client)return;
 cancelling=true;cancel.disabled=true;
 try{
  const {error}=await client.rpc('nardino_web_cancel_join',{p_room_id:room,p_requested_at:at});
  if(error){
   status.textContent=say('The request changed. Checking its status…','درخواست تغییر کرد. در حال بررسی وضعیت…');
   refreshQueued=true;
  }else{
   done=true;
   try{window.opener?.postMessage({type:'nardino-join-outcome',room,at},location.origin);}catch{}
   location.replace(rooms.href);
  }
 }catch{
  status.textContent=say('Could not cancel. Try again after reconnecting.','لغو نشد. بعد از اتصال دوباره امتحان کن.');
 }finally{
  cancelling=false;cancel.disabled=false;
  if(refreshQueued&&!running){refreshQueued=false;poll();}
 }
});
async function poll(){
 if(running||done||cancelling||!client||!room||!at)return;
 running=true;
 try{
  const {data,error}=await client.rpc('nardino_web_join_outcome',{p_room_id:room,p_requested_at:at});
  if(done||cancelling||error||data==='pending')return;
  if(!['accepted','rejected','expired','closed'].includes(data))return;
  done=true;refresh.hidden=true;cancel.hidden=true;
  if(data==='accepted'){
   location.replace('./match.html?'+new URLSearchParams({room,lang}));
   return;
  }
  rooms.href='./play.html?'+new URLSearchParams({lobby:'1',view:'rooms',lang,joinResult:data});
  status.textContent=data==='rejected'?say('The host declined your request.','میزبان درخواستت را رد کرد.'):
   data==='expired'?say('Your request expired.','مهلت درخواست تمام شد.') :
   say('This request is no longer active.','این درخواست دیگر فعال نیست.');
  try{window.opener?.postMessage({type:'nardino-join-outcome',room,at},location.origin);}catch{}
  window.close();
 }catch{}finally{
  running=false;
  if(refreshQueued&&!cancelling){refreshQueued=false;poll();}
 }
}
poll();
setInterval(poll,1000);
addEventListener('online',poll);
