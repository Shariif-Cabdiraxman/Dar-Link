import {useState} from 'react'
import type {BloodRequest} from '../features/blood/schemas'
import type {Role} from '../lib/permissions'
import {bloodApi,requestHistory} from '../services/mock/api'
export function RequestDetail({request:r,role,online,onUpdate}:{request:BloodRequest;role:Role;online:boolean;onUpdate:()=>void}){
 const [confirm,setConfirm]=useState<BloodRequest['status']|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const next:Partial<Record<BloodRequest['status'],BloodRequest['status']>>={submitted:'approved',approved:'matching',matching:'fulfilled'}
 const staff=role==='Blood-bank staff'||role==='Super admin',canCancel=['submitted','approved','matching'].includes(r.status)&&(staff||role==='Doctor')
 const apply=async()=>{if(!confirm||busy)return;setBusy(true);try{await bloodApi.transition(r.id,confirm);setConfirm(null);onUpdate()}catch{setError('The request could not be updated.')}finally{setBusy(false)}}
 return <div className="request-detail-grid"><section className="ref-panel form"><h2>Request details</h2>
 {([['Request',r.id],['Patient reference',r.patientId],['Blood group',r.group],['Component',r.component],['Units',String(r.units)],['Urgency',r.urgency],['Needed by',r.neededBy],['Status',r.status]] as [string,string][]).map(([k,v])=><div className="detail-row" key={k}><strong>{k}</strong><span>{v}</span></div>)}
 <p className="boundary">Qualified blood-bank staff must assess clinical suitability. This workspace does not determine transfusion safety.</p>
 <div className="compare-actions">{staff&&next[r.status]&&<button disabled={!online||busy} className="btn primary" onClick={()=>setConfirm(next[r.status]!)}>Mark {next[r.status]}</button>}{staff&&r.status==='submitted'&&<button disabled={!online||busy} className="btn secondary" onClick={()=>setConfirm('rejected')}>Reject request</button>}{canCancel&&<button disabled={!online||busy} className="btn secondary" onClick={()=>setConfirm('cancelled')}>Cancel request</button>}</div>
 {confirm&&<div className="confirmation-box"><strong>Mark {r.id} as {confirm}?</strong><div className="compare-actions"><button disabled={busy} className="btn secondary" onClick={()=>setConfirm(null)}>Back</button><button disabled={busy} className="btn primary" onClick={apply}>Confirm</button></div></div>}{error&&<p role="alert" className="error">{error}</p>}</section>
 <section className="ref-panel form"><h2>Status timeline</h2><div className="timeline">{(requestHistory.get(r.id)??[]).map((h,i)=><div key={i}><i/><span><strong>{h.status}</strong><small>{h.time.slice(0,10)}</small></span></div>)}</div></section></div>
}
