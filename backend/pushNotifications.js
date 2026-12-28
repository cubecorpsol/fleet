const crypto=require('node:crypto');
const db=require('./config/firebase');
const {clock,scheduledAlerts,pendingDigest}=require('./scheduledAlerts');
const enabled=()=>Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT && process.env.NOTIFICATION_SECRET);
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
function issueToken(){if(!enabled())return null;const exp=String(Date.now()+86400000);return exp+'.'+crypto.createHmac('sha256',process.env.NOTIFICATION_SECRET).update(exp).digest('hex');}
function validToken(token){if(!enabled())return false;const [exp,sig]=String(token||'').split('.');if(!/^\d+$/.test(exp)||Number(exp)<Date.now()||! /^[a-f0-9]{64}$/.test(sig||''))return false;return crypto.timingSafeEqual(Buffer.from(sig,'hex'),crypto.createHmac('sha256',process.env.NOTIFICATION_SECRET).update(exp).digest());}
function mount(app){
 app.get('/api/notifications/key',(req,res)=>res.json({publicKey:enabled()?process.env.VAPID_PUBLIC_KEY:null}));
 app.post('/api/notifications/subscribe',async(req,res)=>{
  if(!validToken(req.headers.authorization?.replace(/^Bearer /,'')))return res.sendStatus(401);
  const {endpoint,keys}=req.body||{};let url;try{url=new URL(endpoint)}catch{return res.sendStatus(400)};
  if(url.protocol!=='https:'||url.username||url.password||url.port||!['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'].some(h=>url.hostname===h||url.hostname.endsWith('.'+h))||!keys?.p256dh||!keys?.auth)return res.sendStatus(400);
  const time=req.body.time||'09:00'; if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return res.sendStatus(400);
  await db.collection('pushSubscriptions').doc(hash(endpoint)).set({endpoint,keys,time,enabled:true},{merge:true});console.log('Push schedule saved:',time,'IST');res.status(201).json({time,enabled:true,serverClock:clock()});
 });
 app.post('/api/notifications/status',async(req,res)=>{
  if(!validToken(req.headers.authorization?.replace(/^Bearer /,'')))return res.sendStatus(401);
  if(typeof req.body?.endpoint!=='string')return res.sendStatus(400);
  const d=await db.collection('pushSubscriptions').doc(hash(req.body.endpoint)).get();const sub=d.data();
  if(!sub)return res.status(404).json({message:'Device not registered. Save notification schedule first.'});
  res.json({time:sub.time||'09:00',enabled:sub.enabled!==false,serverClock:clock(),digestTime:'12:30'});
 });
 app.post('/api/notifications/disable',async(req,res)=>{
  if(!validToken(req.headers.authorization?.replace(/^Bearer /,'')))return res.sendStatus(401);
  if(typeof req.body?.endpoint!=='string')return res.sendStatus(400);
  await db.collection('pushSubscriptions').doc(hash(req.body.endpoint)).delete();res.sendStatus(204);
 });
 app.post('/api/notifications/test',async(req,res)=>{
  if(!validToken(req.headers.authorization?.replace(/^Bearer /,'')))return res.sendStatus(401);
  if(typeof req.body?.endpoint!=='string')return res.sendStatus(400);
  const ref=db.collection('pushSubscriptions').doc(hash(req.body.endpoint));
  const sub=await db.runTransaction(async tx=>{const d=await tx.get(ref);const s=d.data();if(!s||s.enabled===false)return {missing:true};const remaining=60000-(Date.now()-(s.testAt||0));if(remaining>0)return {wait:Math.ceil(remaining/1000)};tx.update(ref,{testAt:Date.now()});return s;});
  if(sub.missing)return res.status(404).json({message:'Device is not registered on this backend. Save notification schedule first.'});
  if(sub.wait)return res.set('Retry-After',String(sub.wait)).status(429).json({message:`Wait ${sub.wait} seconds before sending another test.`});
  try{await sender().sendNotification({endpoint:sub.endpoint,keys:sub.keys},JSON.stringify({title:'Fleet Manager',body:'Scheduled notifications are enabled.',tag:'fleet-test'}),{TTL:300,timeout:15000});res.sendStatus(204);}catch(e){console.error('Test push failed:',e.statusCode||e.code||'unknown');if([404,410].includes(e.statusCode)){await ref.delete();return res.status(410).json({message:'Push subscription expired. Disable notifications and enable again.'});}return res.status(502).json({message:'Push provider rejected test: '+(e.statusCode||e.code||'unknown')});}
 });
}
function sender(){const push=require('web-push');push.setVapidDetails(process.env.VAPID_SUBJECT,process.env.VAPID_PUBLIC_KEY,process.env.VAPID_PRIVATE_KEY);return push;}
let running=false;
async function run(){if(!enabled()||running)return;running=true;try{
 const push=sender(), {day,time}=clock();
 const read=async n=>(await db.collection(n).get()).docs.map(d=>({...d.data(),id:d.id}));
 const [vehicles,entries,trips,schedules,documents,subs]=await Promise.all(['vehicles','fuel','trips','schedule','documents','pushSubscriptions'].map(read));
 for(const v of vehicles)v.odometer=Math.max(Number(v.odometer)||0,...entries.concat(trips).filter(e=>e.vehicleId===v.id).map(e=>Number(e.endOdo)||0));
 const alerts=scheduledAlerts(vehicles,schedules,documents,day);
 console.log('Reminder check:',day,time,'IST; devices:',subs.length,'alerts:',alerts.length);
 const digest=time>='12:30'?pendingDigest(vehicles,schedules,documents,day):null;
 for(const sub of subs){if(sub.enabled===false)continue;const queue=time>=(sub.time||'09:00')?[{key:'daily-reminder',kind:'reminder',vehicleId:null,title:'Fleet Manager · Daily reminder',body:alerts.length?`${alerts.length} fleet alerts require review. Open Fleet Manager for details.`:'Daily fleet check: no scheduled alerts currently due.'},...alerts]:[];if(digest)queue.unshift(digest);for(const a of queue){
  const id=hash(JSON.stringify(a.kind === "reminder" ? [sub.id,a.vehicleId,a.key,day,sub.time||"09:00"] : [sub.id,a.vehicleId,a.key,day])),ref=db.collection('pushDelivery').doc(id),now=Date.now();
  const claimed=await db.runTransaction(async tx=>{const d=await tx.get(ref),data=d.data()||{};if(data.sentAt||now-(data.claimedAt||0)<600000||now<(data.retryAt||0))return false;tx.set(ref,{claimedAt:now,day,vehicleId:a.vehicleId,title:a.title,body:a.body,subscriptionId:sub.id,kind:a.kind,scheduledTime:a.kind==='digest'?'12:30':(sub.time||'09:00'),status:'pending',attempts:(data.attempts||0)+1},{merge:true});return true;});if(!claimed)continue;
  try{await push.sendNotification({endpoint:sub.endpoint,keys:sub.keys},JSON.stringify({title:a.title,body:a.body,tag:id,vehicleId:a.vehicleId,kind:a.kind}),{TTL:86400,timeout:15000});await ref.set({sentAt:Date.now(),claimedAt:0,status:'accepted'},{merge:true});console.log('Push accepted:',a.kind,day,id.slice(0,12));}catch(e){await ref.set({claimedAt:0,retryAt:Date.now()+300000,status:'failed',errorCode:String(e.statusCode||e.code||'unknown')},{merge:true});if([404,410].includes(e.statusCode)){await db.collection('pushSubscriptions').doc(sub.id).delete();break;}console.error('Push delivery failed:',e.statusCode||e.code||'unknown');}
 }}
 }catch(e){console.error('Reminder job failed:',e.message);}finally{running=false;}}
function start(){if(!enabled()){console.log('Push disabled: configure VAPID and NOTIFICATION_SECRET');return;}console.log('Push scheduler active; daily pending digest at 12:30 Asia/Kolkata');run();setInterval(run,60000).unref();}
module.exports={mount,start,issueToken};
