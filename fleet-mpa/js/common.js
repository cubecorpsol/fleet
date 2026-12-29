/* ==============================================================
   Fleet Manager — common.js
   Shared by every page: data layer (localStorage), auth guard,
   utils, reminder engine, mileage calc, toast, theme, nav.
   ============================================================== */

/* ---------------------- tiny utils ---------------------- */
const $ = (sel, root=document) => root.querySelector(sel);
const $$ = (sel, root=document) => Array.from(root.querySelectorAll(sel));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);
const todayISO = () => new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Kolkata'});
const fmtDate = (iso) => { if(!iso) return '—'; const d=new Date(iso+'T00:00:00'); return d.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}); };
const fmtMoney = (n) => '₹' + (Number(n)||0).toLocaleString('en-IN', {maximumFractionDigits:0});
const daysBetween = (isoA, isoB) => Math.round((new Date(isoB) - new Date(isoA)) / 86400000);
const esc = (s) => (s==null?'':String(s)).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const qs = (name) => new URLSearchParams(location.search).get(name);

function toast(msg){
  let t = $('#toast');
  if(!t){ t = document.createElement('div'); t.id='toast'; t.className='toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._h); toast._h = setTimeout(()=>t.classList.remove('show'), 2200);
}

/* ---------------------- data layer ---------------------- */
const DB = {
  _get(key, fallback){ try{ const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }catch(e){ return fallback; } },
  _set(key, val){ localStorage.setItem(key, JSON.stringify(val)); },

  vehicles: { all(){ return DB._get('fleet_vehicles', []); },
    save(list){ DB._set('fleet_vehicles', list); },
    get(id){ return DB.vehicles.all().find(v=>v.id===id); },
    upsert(v){ const list=DB.vehicles.all(); const i=list.findIndex(x=>x.id===v.id);
      if(i>=0) list[i]=v; else list.push(v); DB.vehicles.save(list); return v; },
    remove(id){ DB.vehicles.save(DB.vehicles.all().filter(v=>v.id!==id)); } },
  trips: { all(){ return DB._get('fleet_trips', []); }, save(l){ DB._set('fleet_trips', l); },
    add(t){ const l=DB.trips.all(); l.unshift(t); DB.trips.save(l); },
    byVehicle(vid){ return DB.trips.all().filter(t=>t.vehicleId===vid); },
    remove(id){ DB.trips.save(DB.trips.all().filter(t=>t.id!==id)); } },
  fuel: { all(){ return DB._get('fleet_fuel', []); }, save(l){ DB._set('fleet_fuel', l); },
    add(f){ const l=DB.fuel.all(); l.unshift(f); DB.fuel.save(l); },
    byVehicle(vid){ return DB.fuel.all().filter(f=>f.vehicleId===vid).sort((a,b)=>(a.endOdo||0)-(b.endOdo||0)); },
    remove(id){ DB.fuel.save(DB.fuel.all().filter(f=>f.id!==id)); } },
  ev: { all(){ return DB._get('fleet_ev', []); }, save(l){ DB._set('fleet_ev', l); },
    add(e){ const l=DB.ev.all(); l.unshift(e); DB.ev.save(l); },
    byVehicle(vid){ return DB.ev.all().filter(e=>e.vehicleId===vid).sort((a,b)=>(a.endOdo||0)-(b.endOdo||0)); },
    remove(id){ DB.ev.save(DB.ev.all().filter(e=>e.id!==id)); } },
  maint: { all(){ return DB._get('fleet_maintenance', []); }, save(l){ DB._set('fleet_maintenance', l); },
    add(m){ const l=DB.maint.all(); l.unshift(m); DB.maint.save(l); },
    byVehicle(vid){ return DB.maint.all().filter(m=>m.vehicleId===vid); },
    update(m){ const l=DB.maint.all(); const i=l.findIndex(x=>x.id===m.id); if(i>=0){l[i]=m; DB.maint.save(l);} },
    remove(id){ DB.maint.save(DB.maint.all().filter(m=>m.id!==id)); } },
  settings: { get(){ return DB._get('fleet_settings', {approvalThreshold:5000, driverName:'Navaneethan', theme:'dark'}); },
    save(s){ DB._set('fleet_settings', s); } }
};

const MAINT_CATEGORIES = ['Engine Oil','Oil Filter','Air Filter','Cabin Filter','Fuel Filter (Petrol/Diesel)','Brake Pads','Brake Oil','Coolant','Battery','Tyres','Wheel Alignment','Wheel Balancing','Tyre Rotation','Wiper Blades','Suspension','General Service','Other Repairs'];

/** Categories that only apply to Petrol/Diesel/CNG/Hybrid vehicles, not pure EVs. */
const EV_EXCLUDED_CATEGORIES = ['Engine Oil','Oil Filter','Fuel Filter (Petrol/Diesel)'];
function categoriesFor(vehicle){
  if(vehicle && vehicle.fuelType === 'Electric (EV)') return MAINT_CATEGORIES.filter(c=>!EV_EXCLUDED_CATEGORIES.includes(c));
  return MAINT_CATEGORIES;
}

/** Sensible default service intervals (km / days). 0 means "not tracked by that metric". User overrides win. */
const DEFAULT_INTERVALS = {
  'Engine Oil': {km:5000, days:180}, 'Oil Filter': {km:5000, days:180}, 'Air Filter': {km:10000, days:365},
  'Cabin Filter': {km:10000, days:365}, 'Fuel Filter (Petrol/Diesel)': {km:10000, days:365},
  'Brake Pads': {km:20000, days:365}, 'Brake Oil': {km:20000, days:730}, 'Coolant': {km:20000, days:730},
  'Battery': {km:0, days:730}, 'Tyres': {km:40000, days:1095}, 'Wheel Alignment': {km:5000, days:180},
  'Wheel Balancing': {km:5000, days:180}, 'Tyre Rotation': {km:5000, days:180}, 'Wiper Blades': {km:0, days:365},
  'Suspension': {km:20000, days:730}, 'General Service': {km:5000, days:180}, 'Other Repairs': {km:0, days:0}
};
function addDays(iso, days){ const d = new Date(iso+'T00:00:00'); d.setDate(d.getDate()+days); return d.toLocaleDateString('sv-SE'); }

/** Compute due status for one vehicle + maintenance category, using vehicle.schedule[category] with defaults as fallback. */

function normalizeServiceCategory(value){
    const key = String(value || '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');

    const aliases = {
        wheelalignment: 'wheelalignment',
        wheelalignments: 'wheelalignment',
        wheelbalancing: 'wheelbalancing',
        tyrerotation: 'tyrerotation',
        tirerotation: 'tyrerotation',
        generalservice: 'generalservice',
        generalservicing: 'generalservice',
        brakefluid: 'brakeoil',
        brakeoil: 'brakeoil'
    };

    return aliases[key] || key;
}

function validServiceOdo(value){
    return value !== null &&
        value !== undefined &&
        value !== '' &&
        Number.isFinite(Number(value)) &&
        Number(value) >= 0;
}

const schedules = [];
function computeScheduleStatus(vehicle, category) {

  const record = schedules.find(s =>
    s.vehicleId === vehicle.id &&
    normalizeServiceCategory(s.category) === normalizeServiceCategory(category)
  );

  const def = DEFAULT_INTERVALS[category] || { km: 0, days: 0 };

  const intervalKm = Number(record?.intervalKm ?? def.km ?? 0);
  const intervalDays = Number(record?.intervalDays ?? def.days ?? 0);

  const lastDate = record?.lastDate || null;
  const lastOdo = validServiceOdo(record?.lastOdo)
      ? Number(record.lastOdo)
      : null;

  const nextDueKm =
    lastOdo != null && intervalKm > 0 ? lastOdo + intervalKm : null;

  const nextDueDate =
    lastDate && intervalDays
      ? addDays(lastDate, intervalDays)
      : null;

  const remainingKm =
    nextDueKm != null
      ? nextDueKm - Number(vehicle.odometer || 0)
      : null;

  const remainingDays =
    nextDueDate != null
      ? daysBetween(todayISO(), nextDueDate)
      : null;

  let status = "Not Set";

  if (record && (remainingKm != null || remainingDays != null)) {
    const overdue =
      (remainingKm != null && remainingKm <= 0) ||
      (remainingDays != null && remainingDays <= 0);

    const dueSoon =
      (remainingKm != null && remainingKm <= 500) ||
      (remainingDays != null && remainingDays <= 30);

    status = overdue
      ? "Overdue"
      : dueSoon
      ? "Due Soon"
      : "On Time";
  }

  return {
    category,
    lastDate,
    lastOdo,
    nextDueDate,
    nextDueKm,
    remainingKm,
    remainingDays,
    intervalKm,
    intervalDays,
    status
  };
}
function scheduleStatusLevel(status){ return status==='Overdue' ? 'red' : status==='Due Soon' ? 'orange' : status==='On Time' ? 'green' : 'neutral'; }

/** Record a completed service for a category — updates the schedule's last-service point, keeping any custom interval. */
function recordServiceCompletion(vehicle, category, date, odo){
  vehicle.schedule = vehicle.schedule || {};
  const prev = vehicle.schedule[category] || {};
  const def = DEFAULT_INTERVALS[category] || {km:0, days:0};
  const intervalKm = prev.intervalKm ?? def.km ?? 0;
  const intervalDays = prev.intervalDays ?? def.days ?? 0;
  vehicle.schedule[category] = {
    lastDate: date, lastOdo: odo, intervalKm, intervalDays,
    nextDueKm: intervalKm ? odo + intervalKm : null,
    nextDueDate: intervalDays ? addDays(date, intervalDays) : null
  };
}

/* ---------------------- auth ---------------------- */
const AUTH = {

  isLoggedIn() {
    return sessionStorage.getItem("loggedIn") === "true";
  },

  logout() {
    sessionStorage.removeItem("loggedIn");
    sessionStorage.removeItem('fleetPushToken');
    location.href = "index.html";
  },

  guard() {
    if (!this.isLoggedIn()) {
      location.href = "index.html";
    }
  }

};

/* ---------------------- reminder / status engine ---------------------- */
function reminderStatus(dueDateISO, warnDays=30){
  if(!dueDateISO) return {level:'neutral', label:'Not set'};
  const d = daysBetween(todayISO(), dueDateISO);
  if(d < 0) return {level:'red', label:`Overdue ${Math.abs(d)}d`};
  if(d <= warnDays) return {level:'orange', label:`Due in ${d}d`};
  return {level:'green', label:`OK (${fmtDate(dueDateISO)})`};
}
function odoStatus(currentOdo, dueOdo, warnKm=500){
  if(!dueOdo) return {level:'neutral', label:'Not set'};
  const diff = dueOdo - currentOdo;
  if(diff < 0) return {level:'red', label:`Overdue ${Math.abs(diff)} km`};
  if(diff <= warnKm) return {level:'orange', label:`Due in ${diff} km`};
  return {level:'green', label:`OK (${dueOdo} km)`};
}
function buildAlerts(){
  const alerts = [];
  DB.vehicles.all().forEach(v => {
    const push = (level,label,text) => alerts.push({level, label, text, vehicle:v.name, vehicleId:v.id});
    if(v.insurance?.expiryDate){ const s=reminderStatus(v.insurance.expiryDate, v.insurance.reminderDays ?? 30);
      if(s.level!=='green') push(s.level, s.label, `${v.name} — Insurance`); }
    if(v.fuelType!=='Electric (EV)' && v.puc?.expiryDate){ const s=reminderStatus(v.puc.expiryDate, 15);
      if(s.level!=='green') push(s.level, s.label, `${v.name} — PUC Certificate`); }
    if(v.fc?.expiryDate){ const s=reminderStatus(v.fc.expiryDate, v.fc?.reminderDays ?? 30);
      if(s.level!=='green') push(s.level, s.label, `${v.name} — Fitness Certificate`); }
    if(v.fuelType==='Electric (EV)'){
      const latest=DB.ev.byVehicle(v.id).slice().sort(newestFirst)[0];
      const baseline=latest?.date || (entryTime(v)?new Date(entryTime(v)).toLocaleDateString('sv-SE'):null);
      if(!baseline || daysBetween(baseline,todayISO())>=2) push('red',baseline?'No charging entry for '+daysBetween(baseline,todayISO())+' days':'No charging record available',`${v.name} — EV charging`);
    }
    const serviceDays=v.nextServiceDate?daysBetween(todayISO(),v.nextServiceDate):Infinity; const serviceKm=v.nextServiceOdo?Number(v.nextServiceOdo)-Number(v.odometer||0):Infinity; if(serviceDays<=30||serviceKm<=500) push(serviceDays<=0||serviceKm<=0?'red':'orange','Scheduled service reminder',`${v.name} — Vehicle service`);
    categoriesFor(v).forEach(cat => {
      const st = computeScheduleStatus(v, cat);
      if(st.status==='Overdue' || st.status==='Due Soon'){
        const level = scheduleStatusLevel(st.status);
        const bits = [];
        if(st.remainingKm!=null) bits.push(st.remainingKm<0 ? `${Math.abs(st.remainingKm)} km overdue` : `due in ${st.remainingKm} km`);
        if(st.remainingDays!=null) bits.push(st.remainingDays<0 ? `${Math.abs(st.remainingDays)}d overdue` : `due in ${st.remainingDays}d`);
        push(level, bits.join(' · ') || st.status, `${v.name} — ${cat}`);
      }
    });
  });
  const order = {red:0, orange:1, green:2, neutral:3};
  return alerts.sort((a,b)=>order[a.level]-order[b.level]);
}

/* ---------------------- mileage / efficiency ----------------------
   Each fuel/EV entry now stores its own mileage/efficiency (computed from
   that entry's starting & ending odometer + fuel/units used), so stats
   are just simple aggregates over the vehicle's entries. */
function entryTime(e){ const t=e.createdAt; return typeof t==='object' && t ? Number(t._seconds ?? t.seconds ?? 0)*1000 : Date.parse(t)||0; }
function newestFirst(a,b){
    return String(b.date || '').localeCompare(String(a.date || ''))
        || entryTime(b) - entryTime(a)
        || Number(b.endOdo || 0) - Number(a.endOdo || 0);
}
function efficiencyStats(entries, quantity){
  const runs=entries.slice().sort(newestFirst).map(e=>({km:Number(e.endOdo)-Number(e.startOdo), q:Number(e[quantity])})).filter(e=>e.km>0 && e.q>0 && Number.isFinite(e.km/e.q));
  if(!runs.length)return null;
  const values=runs.map(e=>e.km/e.q);
  return {last:values[0],avg:runs.reduce((s,e)=>s+e.km,0)/runs.reduce((s,e)=>s+e.q,0),best:Math.max(...values),worst:Math.min(...values),count:runs.length};
}
function mileageStats(vid){return efficiencyStats(DB.fuel.byVehicle(vid),'litres');}
function evEfficiencyStats(vid){return efficiencyStats(DB.ev.byVehicle(vid),'units');}
const FLEET_BASE=`${(location.hostname === "localhost" || location.hostname === "127.0.0.1" || /^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(location.hostname)) ? (location.protocol === "https:" ? location.origin : "http://" + location.hostname + ":5000") : ""}/api`;
async function fleetRead(path,key='data'){
 const response=await fetch(`${FLEET_BASE}/${path}`,{cache:'no-store'}); const body=await response.json();
 if(!response.ok || !body.success || !Array.isArray(body[key])) throw Error('Unable to load '+path);
 return body[key];
}
async function syncFleet(){
 const [vehicles,trips,entries,maintenance,records]=await Promise.all([fleetRead('vehicles','vehicles'),fleetRead('trips','trips'),fleetRead('fuel'),fleetRead('maintenance'),fleetRead('schedule')]);
 const ev=entries.filter(e=>e.units!=null); if(DB.ev.all().length) { const backup=DB._get('fleet_ev_legacy_backup',[]); const ids=new Set(backup.map(e=>e.id)); DB._set('fleet_ev_legacy_backup',backup.concat(DB.ev.all().filter(e=>!ids.has(e.id)))); } const fuel=entries.filter(e=>e.units==null);
 for(const v of vehicles){v.odometer=Math.max(Number(v.odometer)||0,...entries.filter(e=>e.vehicleId===v.id).map(e=>Number(e.endOdo)||0),...trips.filter(e=>e.vehicleId===v.id).map(e=>Number(e.endOdo)||0));}
 DB.vehicles.save(vehicles); DB.trips.save(trips); DB.fuel.save(fuel); DB.ev.save(ev); DB.maint.save(maintenance); schedules.splice(0,schedules.length,...records);
 return {vehicles,trips:trips.sort(newestFirst),fuel,ev};
}
function notifyFleet(alerts){
 if(!('Notification' in window)||Notification.permission!=='granted')return;
 const sent=DB._get('fleet_notification_times',{}); const now=Date.now();
 for(const a of alerts){const key=a.vehicleId+':'+a.text+':'+a.level; const period=(a.level==='red'?2:7)*86400000;
 if(now-(sent[key]||0)>=period){try{new Notification(a.text,{body:a.label,tag:key});sent[key]=now;}catch(e){console.warn(e);}}}
 DB._set('fleet_notification_times',sent);
}

/* ---------------------- shared widgets ---------------------- */
function vehicleOptions(selectedId){
  return DB.vehicles.all().map(v=>`<option value="${v.id}" ${v.id===selectedId?'selected':''}>${esc(v.name)} — ${esc(v.regNo)}</option>`).join('');
}
function fileToDataUrl(input){
  return new Promise((resolve) => {
    const f = input.files && input.files[0];
    if(!f){ resolve(null); return; }
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => resolve(null);
    r.readAsDataURL(f);
  });
}

/* ---------------------- theme ---------------------- */
function applyTheme(theme){
  document.documentElement.setAttribute('data-theme', theme);
  const btn = $('#themeToggle'); if(btn) btn.innerHTML = fleetIcon(theme==='dark' ? 'moon' : 'sun');
  const s = DB.settings.get(); s.theme = theme; DB.settings.save(s);
  const meta = document.querySelector('meta[name="theme-color"]');
  if(meta) meta.setAttribute('content', theme==='dark' ? '#14171C' : '#F3F4F6');
}
function wireThemeToggle(){
  const btn = $('#themeToggle'); if(!btn) return;
  btn.onclick = () => { const cur = document.documentElement.getAttribute('data-theme'); applyTheme(cur==='dark' ? 'light' : 'dark'); };
}

/* ---------------------- bottom nav active state ---------------------- */
function markActiveNav(pageFile){
  $$('.nav-btn').forEach(b => { b.classList.toggle('active', b.dataset.page===pageFile); const icon=b.querySelector('.ic'); const name=({'index.html':'home','vehicles.html':'car','fuel.html':'fuel','documents.html':'document','maintenance.html':'service'})[b.dataset.page]; if(icon && name) icon.innerHTML=fleetIcon(name); });
}

/* ---------------------- service worker (best-effort) ---------------------- */
if('serviceWorker' in navigator && location.protocol.startsWith('http')){
  window.addEventListener('load', () => { if(window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(console.warn); });
}

/* ---------------------- boot helper for protected pages ---------------------- */
function initPage(pageFile){
  AUTH.guard();
  applyTheme(DB.settings.get().theme || 'dark');
  wireThemeToggle();
  markActiveNav(pageFile);
}

// Shared vehicle outline icons (no external icon dependency).
const fleetIconPaths = {"car": "<path d=\"m5 11 2-5h10l2 5M5 11h14a2 2 0 0 1 2 2v5H3v-5a2 2 0 0 1 2-2ZM5 18v2m14-2v2M7 14h2m6 0h2\"/>", "suv": "<path d=\"M3 17v-6l3-5h10l5 5v6H3Zm3-6h12M7 17v2m10-2v2M6 14h2m8 0h2\"/>", "pickup": "<path d=\"M3 17V7h9v5h9v5H3Zm9-10 4 5M3 12h9\"/><circle cx=\"7\" cy=\"18\" r=\"2\"/><circle cx=\"17\" cy=\"18\" r=\"2\"/>", "van": "<path d=\"M3 17V6h13l5 6v5H3Zm11-11v6h7M6 9h5\"/><circle cx=\"7\" cy=\"18\" r=\"2\"/><circle cx=\"17\" cy=\"18\" r=\"2\"/>", "ev": "<path d=\"M4 11l2-5h12l2 5M4 11h16v7H4zM6 18v2m12-2v2M7 14h1m8 0h1m-4-3-3 4h3l-2 3\"/>", "fuel": "<path d=\"M4 21V4h10v17M2 21h14M6 7h6v5H6zM14 13h2v4a2 2 0 0 0 4 0V9l-3-3\"/>", "battery": "<rect x=\"3\" y=\"6\" width=\"17\" height=\"12\" rx=\"2\"/><path d=\"M22 10v4m-10-5-3 4h4l-2 3\"/>", "gauge": "<path d=\"M4 18a9 9 0 1 1 16 0H4Zm8-5 4-4\"/><circle cx=\"12\" cy=\"13\" r=\"1\"/>", "trip": "<circle cx=\"5\" cy=\"6\" r=\"2\"/><circle cx=\"19\" cy=\"18\" r=\"2\"/><path d=\"M7 6h9a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h9\"/>", "service": "<path d=\"M14 6a5 5 0 0 0-6 6L3 17a2 2 0 0 0 3 3l5-5a5 5 0 0 0 6-6l-3 3-3-3z\"/>", "document": "<path d=\"M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6\"/>", "edit": "<path d=\"m4 16 12-12 4 4L8 20H4zm10-10 4 4\"/>", "back": "<path d=\"m12 5-7 7 7 7M5 12h15\"/>"};
Object.assign(fleetIconPaths, {"moon": "<path fill=\"currentColor\" stroke=\"none\" d=\"M20.8 15.1A9 9 0 0 1 8.9 3.2 9 9 0 1 0 20.8 15.1Z\"/>", "sun": "<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2\"/>", "settings": "<path d=\"m10 3 4 0 .7 2.5 2 .9 2.3-1.2 2 3.5-1.8 1.9v2.8l1.8 1.9-2 3.5-2.3-1.2-2 .9L14 21h-4l-.7-2.5-2-.9L5 18.8l-2-3.5 1.8-1.9v-2.8L3 8.7l2-3.5 2.3 1.2 2-.9Z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>", "home": "<path d=\"m3 10 9-7 9 7v11H3zM9 17h6\"/>", "alert": "<path d=\"M12 3 22 21H2Z M12 9v5m0 3v.1\"/>", "calendar": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M7 3v4m10-4v4M3 10h18m-13 5 3 3 5-5\"/>", "tools": "<path d=\"m14 6 3 3 4-4a6 6 0 0 1-7 8L6 21l-3-3 8-8a6 6 0 0 1 8-7zM3 3l4 1 2 3-2 2-3-2zM14 15l6 6 2-2-6-6\"/>", "arrow": "<path d=\"M4 12h16m-6-6 6 6-6 6\"/>"});
function fleetIcon(name){ return `<svg class="fleet-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${fleetIconPaths[name] || fleetIconPaths.car}</svg>`; }
function vehicleOutline(v){ const type=String(v.type||"car").toLowerCase(); return fleetIcon(v.fuelType === "Electric (EV)" ? "ev" : ({suv:"suv",pickup:"pickup",van:"van"}[type] || "car")); }
