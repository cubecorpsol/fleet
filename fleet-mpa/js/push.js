// Audio preview is triggered directly by the test button gesture.
let fleetPreviewContext;
function fleetPreviewSound(){try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;fleetPreviewContext ||= new Audio();const ctx=fleetPreviewContext;ctx.resume().then(()=>{[660,880].forEach((hz,i)=>{const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+i*.22;o.frequency.value=hz;g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.25,t+.025);g.gain.exponentialRampToValueAtTime(.001,t+.19);o.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+.2);});}).catch(console.warn);}catch(e){console.warn('Audio preview unavailable',e);}}
async function enableFleetPush(time){
 time=typeof time==='string'?time:(localStorage.getItem('fleetReminderTime')||'09:00');
 try {
  if(!isSecureContext || !('serviceWorker' in navigator) || !('PushManager' in window)) throw Error('Push requires HTTPS (or localhost) and a supported browser.');
  const token=sessionStorage.getItem('fleetPushToken'); if(!token) throw Error('Sign out and sign in again to enable notifications.');
  const config=await fetch(`${FLEET_BASE}/notifications/key`).then(r=>r.json());
  if(!config.publicKey) throw Error('Server push keys are not configured.');
  if(await Notification.requestPermission()!=='granted') throw Error('Notification permission was not granted.');
  const reg=await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready;
  const key=Uint8Array.from(atob(config.publicKey.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(config.publicKey.length/4)*4,'=')),c=>c.charCodeAt(0));
  const sub=await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
  const res=await fetch(`${FLEET_BASE}/notifications/subscribe`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({...sub.toJSON(),time})});
  if(!res.ok) throw Error('Subscription failed ('+res.status+'). '+(res.status===401?'Sign in again.':'Check backend logs.'));
  const saved=await res.json(); if(saved.time!==time) throw Error('Server did not confirm reminder time.');
  localStorage.setItem('fleetReminderTime',time); toast('Reminder saved: '+saved.time+' IST'); return true;
 } catch(e){toast(e.message);}
}

async function fleetPushAction(action){if(action==='test')fleetPreviewSound();try{const token=sessionStorage.getItem('fleetPushToken');if(!token)throw Error('Sign out and sign in again.');const reg=await navigator.serviceWorker.getRegistration();const sub=await reg?.pushManager.getSubscription();if(!sub)throw Error('Enable notifications first.');const res=await fetch(`${FLEET_BASE}/notifications/${action}`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({endpoint:sub.endpoint})});if(!res.ok){const detail=await res.json().catch(()=>({}));throw Error(detail.message||'Request failed ('+res.status+').');}if(action==='disable'){await sub.unsubscribe();toast('Notifications disabled');}else toast('Test accepted by push service');}catch(e){toast(e.message);}}

async function syncFleetReminderTime(){try{const field=document.getElementById('reminderTime');if(!field||!isSecureContext)return;const token=sessionStorage.getItem('fleetPushToken');const reg=await navigator.serviceWorker.getRegistration();const sub=await reg?.pushManager.getSubscription();if(!token||!sub)return;const before=field.value;const res=await fetch(`${FLEET_BASE}/notifications/status`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({endpoint:sub.endpoint})});if(!res.ok)return;const data=await res.json();if(field.value===before){field.value=data.time;localStorage.setItem('fleetReminderTime',data.time);}}catch(e){console.warn('Reminder status unavailable');}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',syncFleetReminderTime);else syncFleetReminderTime();
