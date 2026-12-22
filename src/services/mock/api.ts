import { patientSchema, type Patient, type RecordApi } from '../../features/record/schemas'
import { requestSchema, type BloodRequest, type BloodApi } from '../../features/blood/schemas'
const first=['Ayaan','Hassan','Hodan','Abdi','Maryan','Omar','Sahra','Farah','Nimco','Ahmed','Ifrah','Yusuf','Hibo','Mahad','Fadumo','Ismail','Layla','Mohamed','Nura','Hamza','Amina','Bashir','Safiya','Warsame']
const last=['Mohamed','Yusuf','Ali','Hassan','Ahmed','Ismail','Noor','Ibrahim','Nur','Adan','Jama','Warsame','Osman','Farah','Abdi','Hersi','Guled','Shire','Samatar','Elmi','Muse','Roble','Dahir','Hashi','Aden','Salad','Faris','Hussein','Said','Duale']
const groups=['O+','A−','B+','AB+','O−','A+','B−','AB−']
export const facilities=['Hargeisa General Hospital','Berbera District Hospital','Borama Regional Hospital','Burao General Hospital','Erigavo Regional Hospital','Gabiley District Hospital','Las Anod General Hospital','Sheikh Health Centre']
export const demoDate='2026-12-22'
export function dayOffset(offset:number){const d=new Date(demoDate+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10)}
// Deterministic fictional records. Dates provide a six-month activity history.
const weightedDays=Array.from({length:180},(_,d)=>Array(1+(d%7<2?0:2)+(d%11===0?5:0)+(d%5===0?2:0)).fill(d) as number[]).flat()
let randomState=12783
const random=()=>{randomState=(Math.imul(randomState,1664525)+1013904223)>>>0;return randomState/4294967296}
const seed:Patient[]=Array.from({length:1800},(_,i)=>{
 const days=weightedDays[Math.floor(random()*weightedDays.length)]
 return patientSchema.parse({id:'HR-'+String(10428+i),name:first[i%first.length]+' '+last[(Math.floor(i/first.length)+i*7)%last.length]+(i>=720?' '+last[(i*11+3)%last.length]:''),age:18+(i*13)%68,sex:i%2?'Male':'Female',blood:groups[(i*7+Math.floor(i/13))%groups.length],allergies:i%19===0?'Recorded allergy':i%7===0?'Not recorded':'No known allergies',consent:i%11!==0,facility:facilities[(Math.floor(days/3)+(i%10<7?0:i%10<9?3:6))%facilities.length],updated:dayOffset(-days),medicines:i%5===0?'Recorded in visit summary':'Not recorded',diagnoses:i%4===0?'Recorded in visit summary':'Not recorded'})
}).sort((a,b)=>b.updated.localeCompare(a.updated))
// Explicit fictional look-alikes for the human duplicate-review queue.
for(let i=0;i<24;i+=2){seed[i+1].name=seed[i].name;seed[i+1].age=seed[i].age}
export const duplicateDecisions=new Map<string,string>()
const delay=async <T,>(v:T):Promise<T>=>{await new Promise(r=>setTimeout(r,100));return structuredClone(v)}
export const audits:{id:string;event:string;patientId:string;time:string;reviewed:boolean}[]=[]
export const recordApi:RecordApi={
 list:()=>delay(patientSchema.array().parse(seed)),
 get:async id=>{const p=seed.find(x=>x.id===id);if(!p)throw Error('Patient not found');return delay(patientSchema.parse(p))},
 register:async p=>{const v=patientSchema.parse(p);seed.unshift(v);audits.unshift({id:crypto.randomUUID(),event:'Patient registered',patientId:v.id,time:new Date().toISOString(),reviewed:true});return delay(v)},
 consent:async(id,value)=>{const p=seed.find(x=>x.id===id);if(!p)throw Error('Patient not found');p.consent=value;audits.unshift({id:crypto.randomUUID(),event:'Consent updated',patientId:id,time:new Date().toISOString(),reviewed:true});return delay(p)},
 emergency:async(id,reason)=>{audits.unshift({id:crypto.randomUUID(),event:'Emergency access · '+reason,patientId:id,time:new Date().toISOString(),reviewed:false});await delay(true)}
}
const requests:BloodRequest[]=Array.from({length:420},(_,i)=>requestSchema.parse({id:'BR-'+(2301+i),patientId:seed[i%seed.length].id,group:seed[i%seed.length].blood,component:['Red blood cells','Platelets','Plasma'][i%3],units:1+i%4,urgency:i%7===0?'Urgent':'Routine',status:(['submitted','approved','matching','fulfilled','fulfilled','fulfilled','cancelled','rejected'] as const)[i%8],neededBy:dayOffset(1+(i%15))}))
export const requestHistory=new Map<string,{status:BloodRequest['status'];time:string}[]>()
for(const r of requests){const stages:BloodRequest['status'][]=['submitted','approved','matching','fulfilled'];const index=stages.indexOf(r.status);requestHistory.set(r.id,(index<0?(['submitted',r.status] as BloodRequest['status'][]):stages.slice(0,index+1)).map(status=>({status,time:demoDate})))}
export const bloodApi:BloodApi={requests:()=>delay(requestSchema.array().parse(requests)),create:async r=>{const v=requestSchema.parse(r);requests.unshift(v);requestHistory.set(v.id,[{status:v.status,time:new Date().toISOString()}]);return delay(v)},transition:async(id,status)=>{const r=requests.find(x=>x.id===id);if(!r)throw Error('Request not found');const next:Partial<Record<BloodRequest['status'],BloodRequest['status']>>={submitted:'approved',approved:'matching',matching:'fulfilled'};const terminal=['fulfilled','cancelled','rejected'].includes(r.status)
 if(terminal||(next[r.status]!==status&&status!=='cancelled'&&!(r.status==='submitted'&&status==='rejected')))throw Error('Invalid transition')
 r.status=status;requestHistory.set(id,[...(requestHistory.get(id)??[]),{status,time:new Date().toISOString()}]);audits.unshift({id:crypto.randomUUID(),event:'Request '+id+' · '+status,patientId:r.patientId,time:new Date().toISOString(),reviewed:true});await delay(true)}}
export const donors=Array.from({length:720},(_,i)=>({id:'DN-'+(800+i),name:first[(i+5)%first.length]+' '+last[(Math.floor(i/first.length)+i*3)%last.length],group:groups[i%groups.length],status:i%5===0?'Review required':'Recorded'}))
export const stock=Array.from({length:240},(_,i)=>({id:'UN-'+(400+i),group:groups[i%groups.length],component:['Red blood cells','Platelets','Plasma'][i%3],expiry:dayOffset(i%19===0?-1-i%5:1+i%45)}))
export const staff=Array.from({length:48},(_,i)=>({name:(i%4===0?'Dr. ':'')+first[i%first.length]+' '+last[(i*7)%last.length],role:['Doctor','Blood-bank staff','Facility admin','Privacy officer'][i%4],status:['Verified','Verified','Pending','Expired'][i%4]}))
