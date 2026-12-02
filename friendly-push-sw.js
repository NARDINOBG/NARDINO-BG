self.addEventListener('push',event=>{
 const data=event.data?.json();
 if(!data||!/^[-a-f0-9]{36}$/i.test(data.booking))return;
 event.waitUntil(self.registration.showNotification(data.title,{
  body:data.body,icon:'/backgammon-play/icon-192.png',
  tag:'nard-'+data.kind+'-'+data.booking,data:{booking:data.booking}
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const booking=event.notification.data?.booking;
 if(!/^[-a-f0-9]{36}$/i.test(booking??''))return;
 event.waitUntil(self.clients.openWindow('/backgammon-online/friendly-invitations.html?booking='+encodeURIComponent(booking)));
});
