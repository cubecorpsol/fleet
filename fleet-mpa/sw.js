/* FLEET_NOTIFICATION_AUDIO_V1 */
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
function soundFor(d){
 if(d.kind==='digest')return 'digest';
 if(d.severity==='critical'||/\boverdue\b/i.test(d.body||''))return 'urgent';
 if(d.kind==='documents')return 'warning';
 return 'normal';
}
self.addEventListener('push',e=>{let data={};try{data=e.data.json()||{}}catch{};e.waitUntil((async()=>{
 const sound=soundFor(data);
 await self.registration.showNotification(data.title||'Fleet Manager',{body:data.body||'Open Fleet Manager for reminders.',icon:'icons/icon-192.png',tag:data.tag||'fleet-reminder',silent:false,vibrate:sound==='urgent'?[250,100,250,100,250]:[150,80,150],data:{vehicleId:data.vehicleId||null,kind:data.kind||null}});
 const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
 const active=windows.find(c=>c.visibilityState==='visible'&&c.focused)||windows.find(c=>c.visibilityState==='visible');
 if(active)active.postMessage({type:'FLEET_NOTIFICATION_AUDIO',sound});
})());});
self.addEventListener('notificationclick',e=>{e.notification.close();const id=e.notification.data?.vehicleId;const url=new URL(id?'vehicles.html?id='+encodeURIComponent(id)+'&from=dashboard':e.notification.data?.kind==='digest'?'index.html?panel=overdueAlerts#alertsList':'index.html',self.registration.scope);e.waitUntil(self.clients.openWindow(url.href));});
