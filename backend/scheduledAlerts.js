const {computeScheduleStatus,categoriesFor}=require('./reminderEngine');
const clock=(now=new Date())=>{const p=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);const x=Object.fromEntries(p.map(i=>[i.type,i.value]));return {day:`${x.year}-${x.month}-${x.day}`,time:`${x.hour}:${x.minute}`};};
const days=(a,b)=>/^\d{4}-\d{2}-\d{2}$/.test(b||'')?Math.round((Date.parse(b)-Date.parse(a))/86400000):Infinity;
function scheduledAlerts(vehicles,schedules,documents,day,pendingOnly=false){const out=[];for(const v of vehicles){const doc=documents.filter(d=>d.vehicleId===v.id).sort((a,b)=>(b.updatedAt?.seconds||0)-(a.updatedAt?.seconds||0))[0]||{};const add=(key,label,date,km,thresholds,kind)=>{const d=days(day,date);const k=km==null?Infinity:Number(km);if(pendingOnly ? !(d<=0||k<=0) : !(d<=0||k<=0||thresholds.includes(d)||(k<=500&&k>0)))return;const bits=[];if(Number.isFinite(d))bits.push(d<0?`${-d} days overdue`:d===0?'Due today':`Due in ${d} days`);if(Number.isFinite(k))bits.push(k<0?`${-k} km overdue`:`${k} km remaining`);out.push({key,kind,vehicleId:v.id,title:label,body:`${v.regNo||v.name} — ${bits.join(' · ')}`});};
add('service','Vehicle service',v.nextServiceDate,v.nextServiceOdo?Number(v.nextServiceOdo)-Number(v.odometer||0):null,[7,3,1],'service');
for(const [key,label,thresholds] of [['insurance','Insurance expiry',[30,15,7,1]],['fc','Fitness certificate',[30,7,1]],['puc','PUC expiry',[15,7,1]]]){if(key==='puc'&&v.fuelType==='Electric (EV)')continue;const d=doc[key]??v[key];add(key,label,d?.expiryDate,null,[...thresholds,Number(d?.reminderDays)||-999],'documents');}
for(const cat of categoriesFor(v)){const s=computeScheduleStatus(v,cat,schedules);add('maintenance:'+cat,cat,s.nextDueDate,s.remainingKm,[7,3,1],'service');}}
return out;}
function pendingDigest(vehicles,schedules,documents,day){
 const items=scheduledAlerts(vehicles,schedules,documents,day,true);
 if(!items.length)return null;
 const lines=items.slice(0,5).map(a=>`${a.title}: ${a.body}`);
 if(items.length>5)lines.push(`+${items.length-5} more — open dashboard`);
 return {key:'daily-pending-digest',kind:'digest',vehicleId:null,title:`Pending work · ${items.length} due items`,body:lines.join('\n')};
}
module.exports={clock,scheduledAlerts,pendingDigest};
