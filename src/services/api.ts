import type {Patient,RecordApi} from '../features/record/schemas'
import type {BloodRequest,BloodApi} from '../features/blood/schemas'
import type {Role} from '../lib/permissions'
export {dayOffset} from './config'
export type Session={id:number;email:string;name:string;role:Role;verified:boolean|number}
type Audit={id:string;event:string;patientId:string|null;time:string;reviewed:boolean}
type Donor={id:string;name:string;group:string;status:string}
type Stock={id:string;group:string;component:string;expiry:string}
export type Staff={id:number;email:string;name:string;role:Role;status:string}
export const donors:Donor[]=[],stock:Stock[]=[],staff:Staff[]=[],audits:Audit[]=[]
export const requestHistory=new Map<string,{status:BloodRequest['status'];time:string}[]>()
export const duplicateDecisions=new Map<string,string>()
async function api<T>(path:string,body?:unknown):Promise<T>{
 const response=await fetch('/api'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',
  headers:body===undefined?undefined:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)})
 const data=await response.json()
 if(!response.ok)throw Error(data.error??'Request failed')
 return data as T
}
export const sessionApi={
 current:()=>api<Session>('/session'),
 login:(email:string,password:string)=>api<Session>('/login',{email,password}),
 logout:()=>api('/logout',{})
}
export const recordApi:RecordApi={
 list:()=>api<Patient[]>('/patients'),
 get:async id=>{const p=(await api<Patient[]>('/patients')).find(x=>x.id===id);if(!p)throw Error('Patient not found');return p},
 register:p=>api<Patient>('/patients',p),
 consent:(id,value)=>api<Patient>('/patients/'+encodeURIComponent(id)+'/consent',{value}),
 emergency:async(id,reason)=>{await api<Patient>('/patients/'+encodeURIComponent(id)+'/emergency',{reason})}
}
export const bloodApi:BloodApi={
 requests:()=>api<BloodRequest[]>('/requests'),
 create:r=>api<BloodRequest>('/requests',r),
 transition:async(id,status)=>{await api('/requests/'+encodeURIComponent(id)+'/transition',{status})}
}
function replace<T>(target:T[],values:T[]){target.splice(0,target.length,...values)}
export function clearWorkspace(){
 replace(donors,[]);replace(stock,[]);replace(staff,[]);replace(audits,[])
 requestHistory.clear();duplicateDecisions.clear()
}
export async function loadWorkspace(role:Role){
 const clinical=role==='Doctor'||role==='Super admin',blood=clinical||role==='Blood-bank staff'
 const [resources,events,history,duplicates]=await Promise.all([
  api<{donors:Donor[];stock:Stock[];staff:Staff[]}>('/resources'),
  role==='Privacy officer'||role==='Super admin'?api<Audit[]>('/audits'):Promise.resolve([]),
  blood?api<Record<string,{status:BloodRequest['status'];time:string}[]>>('/history'):Promise.resolve({} as Record<string,{status:BloodRequest['status'];time:string}[]>),
  clinical?api<Record<string,string>>('/duplicates'):Promise.resolve({} as Record<string,string>)
 ])
 replace(donors,resources.donors);replace(stock,resources.stock);replace(staff,resources.staff);replace(audits,events)
 requestHistory.clear();for(const [id,entries] of Object.entries(history))requestHistory.set(id,entries)
 duplicateDecisions.clear();for(const [id,decision] of Object.entries(duplicates))duplicateDecisions.set(id,decision)
}
export async function decideDuplicate(ids:string[],decision:string){
 await api('/duplicates',{ids,decision})
 duplicateDecisions.set([...ids].sort().join('|'),decision)
}
export async function reviewAudit(id:string){
 await api('/audits/'+encodeURIComponent(id)+'/review',{})
 const a=audits.find(x=>x.id===id);if(a)a.reviewed=true
}
export async function emergencyRecord(id:string,reason:string){
 return api<Patient>('/patients/'+encodeURIComponent(id)+'/emergency',{reason})
}
export function updateSummary(id:string,input:Pick<Patient,'blood'|'allergies'|'medicines'|'diagnoses'>){
 return api<Patient>('/patients/'+encodeURIComponent(id)+'/summary',input)
}
export const staffApi={
 create:(input:{email:string;name:string;role:Role;password:string})=>api('/staff',input),
 status:(id:number,status:'Verified'|'Disabled')=>api('/staff/'+id+'/status',{status})
}
export const bloodResourceApi={
 addDonor:(input:{name:string;group:string})=>api('/blood-resources',{kind:'donors',...input}),
 addStock:(input:{group:string;component:string;expiry:string})=>api('/blood-resources',{kind:'stock',...input}),
 reviewDonor:(id:string,status:string)=>api('/donors/'+encodeURIComponent(id)+'/review',{status})
}
