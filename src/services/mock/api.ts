import { patientSchema, type Patient, type RecordApi } from '../../features/record/schemas'
import { requestSchema, type BloodRequest, type BloodApi } from '../../features/blood/schemas'
const names=['Ayaan Mohamed','Hassan Yusuf','Hodan Ali','Abdi Hassan','Maryan Ahmed','Omar Ismail','Sahra Noor','Farah Ibrahim']
const groups=['O+','A−','B+','AB+','O−','A+']
export const facilities=['Hargeisa General Hospital','Berbera District Hospital','Borama Regional Hospital']
const seed:Patient[]=Array.from({length:48},(_,i)=>patientSchema.parse({id:'HR-'+String(10428+i),name:names[i%8]+(i>=8?' '+['Nur','Adan',' Jama',' Warsame',' Osman'][Math.floor(i/8)-1]:''),age:[32,46,28,61,39,24,53,17][i%8],sex:i%2?'Male':'Female',blood:groups[i%6],allergies:i===0?'Penicillin':i===2?'Not recorded':'No known allergies',consent:i!==3,facility:facilities[i%3],updated:'2026-12-22',medicines:'Not recorded',diagnoses:'Not recorded'}))
const delay=async <T,>(v:T):Promise<T>=>{await new Promise(r=>setTimeout(r,100));return structuredClone(v)}
export const audits:{id:string;event:string;patientId:string;time:string;reviewed:boolean}[]=[]
export const recordApi:RecordApi={
 list:()=>delay(patientSchema.array().parse(seed)),
 get:async id=>{const p=seed.find(x=>x.id===id);if(!p)throw Error('Patient not found');return delay(patientSchema.parse(p))},
 register:async p=>{const v=patientSchema.parse(p);seed.unshift(v);audits.unshift({id:crypto.randomUUID(),event:'Patient registered',patientId:v.id,time:new Date().toISOString(),reviewed:true});return delay(v)},
 consent:async(id,value)=>{const p=seed.find(x=>x.id===id);if(!p)throw Error('Patient not found');p.consent=value;audits.unshift({id:crypto.randomUUID(),event:'Consent updated',patientId:id,time:new Date().toISOString(),reviewed:true});return delay(p)},
 emergency:async(id,reason)=>{audits.unshift({id:crypto.randomUUID(),event:'Emergency access · '+reason,patientId:id,time:new Date().toISOString(),reviewed:false});await delay(true)}
}
const requests:BloodRequest[]=Array.from({length:8},(_,i)=>requestSchema.parse({id:'BR-'+(2301+i),patientId:seed[i].id,group:seed[i].blood,component:'Red blood cells',units:2,urgency:i<2?'Urgent':'Routine',status:['submitted','matching','approved','fulfilled'][i%4],neededBy:'2026-12-23'}))
export const bloodApi:BloodApi={requests:()=>delay(requestSchema.array().parse(requests)),create:async r=>{const v=requestSchema.parse(r);requests.unshift(v);return delay(v)},transition:async(id,status)=>{const r=requests.find(x=>x.id===id);if(!r)throw Error('Request not found');const next:Partial<Record<BloodRequest['status'],BloodRequest['status']>>={submitted:'approved',approved:'matching',matching:'fulfilled'};if(next[r.status]!==status)throw Error('Invalid transition');r.status=status;await delay(true)}}
export const donors=Array.from({length:84},(_,i)=>({id:'DN-'+(800+i),name:names[(i+2)%8]+' '+['Nur','Ali','Adan'][Math.floor(i/8)%3],group:groups[i%6],status:i%5===0?'Review required':'Recorded'}))
export const stock=Array.from({length:24},(_,i)=>({id:'UN-'+(400+i),group:groups[i%6],component:'Red blood cells',expiry:i===0?'2026-12-20':i<4?'2026-12-24':'2027-01-15'}))
export const staff=[{name:'Dr. Amina Yusuf',role:'Doctor',status:'Verified'},{name:'Hassan Ali',role:'Blood-bank staff',status:'Verified'},{name:'Nimco Noor',role:'Facility admin',status:'Pending'}]
