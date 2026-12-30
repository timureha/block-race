self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 if(!event.data)return;
 const {text,tag,type,until}=event.data.json();
 if(Date.now()>until)return;
 event.waitUntil((async()=>{
  const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  if(type!=='test'&&tabs.some(tab=>tab.visibilityState==='visible'))return;
  await self.registration.showNotification('Block Race',{
  body:text,tag,icon:'/icon-192.png',data:{type,until},renotify:false
 });
  if(type!=='test')return;
  for(const tab of tabs)tab.postMessage({delivered:tag});
 })());
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const {type,until}=event.notification.data||{};
  const view=type==='invite'&&Date.now()<until?'invite':type==='idle'?'game':type==='result'?'stats':type==='daily'?'daily':'inbox';
  const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  if(tabs.length){
   const tab=await tabs[0].focus();tab.postMessage({open:view});return;
  }
  return self.clients.openWindow('/?alert='+view);
 })());
});
