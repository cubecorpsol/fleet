const todayISO=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Kolkata'});
const fmtDate=iso=>iso;
const daysBetween = (isoA, isoB) => Math.round((new Date(isoB) - new Date(isoA)) / 86400000);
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

function computeScheduleStatus(vehicle, category, schedules) {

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

function entryTime(e){ const t=e.createdAt; return typeof t==='object' && t ? Number(t._seconds ?? t.seconds ?? 0)*1000 : Date.parse(t)||0; }
function newestFirst(a,b){ return String(b.date||'').localeCompare(String(a.date||'')) || entryTime(b)-entryTime(a); }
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
function buildAlerts(vehicles, entries, schedules){
  const alerts = [];
  vehicles.forEach(v => {
    const push = (level,label,text) => alerts.push({level, label, text, vehicle:v.name, vehicleId:v.id});
    if(v.insurance?.expiryDate){ const s=reminderStatus(v.insurance.expiryDate, v.insurance.reminderDays ?? 30);
      if(s.level!=='green') push(s.level, s.label, `${v.name} — Insurance`); }
    if(v.fuelType!=='Electric (EV)' && v.puc?.expiryDate){ const s=reminderStatus(v.puc.expiryDate, 15);
      if(s.level!=='green') push(s.level, s.label, `${v.name} — PUC Certificate`); }
    if(v.fc?.expiryDate){ const s=reminderStatus(v.fc.expiryDate, v.fc?.reminderDays ?? 30);
      if(s.level!=='green') push(s.level, s.label, `${v.name} — Fitness Certificate`); }
    if(v.fuelType==='Electric (EV)'){
      const latest=entries.filter(e=>e.vehicleId===v.id && e.units!=null).slice().sort(newestFirst)[0];
      const baseline=latest?.date || (entryTime(v)?new Date(entryTime(v)).toLocaleDateString('sv-SE'):null);
      if(!baseline || daysBetween(baseline,todayISO())>=2) push('red',baseline?'No charging entry for '+daysBetween(baseline,todayISO())+' days':'No charging record available',`${v.name} — EV charging`);
    }
    const serviceDays=v.nextServiceDate?daysBetween(todayISO(),v.nextServiceDate):Infinity; const serviceKm=v.nextServiceOdo?Number(v.nextServiceOdo)-Number(v.odometer||0):Infinity; if(serviceDays<=30||serviceKm<=500) push(serviceDays<=0||serviceKm<=0?'red':'orange','Scheduled service reminder',`${v.name} — Vehicle service`);
    categoriesFor(v).forEach(cat => {
      const st = computeScheduleStatus(v, cat, schedules);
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


module.exports={buildAlerts,computeScheduleStatus,categoriesFor};
