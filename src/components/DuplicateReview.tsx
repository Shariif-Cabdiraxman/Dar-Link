import {useState} from 'react'
import {audits,duplicateDecisions} from '../services/mock/api'
import type {Patient} from '../features/record/schemas'
export function DuplicateReview({patients,navigate}:{patients:Patient[];navigate:(p:string)=>void}){
 const [,update]=useState(0),[confirm,setConfirm]=useState('')
 const pairs: [Patient,Patient][]=[]
 const seen=new Map<string,Patient>()
 for(const p of patients){const key=p.name.toLowerCase()+'|'+p.age;const other=seen.get(key);if(other)pairs.push([other,p]);else seen.set(key,p)}
 const key=([a,b]:[Patient,Patient])=>[a.id,b.id].sort().join('|')
 const pending=pairs.filter(p=>!duplicateDecisions.has(key(p))),pair=pending[0]
 const decide=(decision:string)=>{if(!pair)return;duplicateDecisions.set(key(pair),decision);audits.unshift({id:crypto.randomUUID(),event:'Duplicate review: '+decision,patientId:pair[0].id,time:new Date().toISOString(),reviewed:true});setConfirm('');update(x=>x+1)}
 return <section className="ref-panel duplicate-panel"><div className="ref-panel-head"><div><h2>Possible matches</h2><p>{pending.length} awaiting review · {duplicateDecisions.size} reviewed</p></div></div>
 {pair?<><div className="compare-grid">{pair.map(p=><div key={p.id} className="compare-record"><strong>{p.name}</strong><span>{p.id}</span>{[['Age',String(p.age)],['Sex',p.sex],['Facility',p.facility],['Consent',p.consent?'Active':'Required']].map(([k,v])=><div className="detail-row" key={k}><small>{k}</small><span>{v}</span></div>)}<button className="btn secondary" onClick={()=>navigate('/patients/'+p.id)}>Open record</button></div>)}</div>
 <div className="compare-actions"><button className="btn secondary" onClick={()=>decide('Keep separate')}>Keep separate</button><button className="btn secondary" onClick={()=>decide('Escalated')}>Escalate</button><button className="btn primary" onClick={()=>setConfirm('Link for review')}>Link for review</button></div>
 {confirm&&<div className="modal-backdrop" onClick={()=>setConfirm('')}><div className="modal panel" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}><h2>Link these records for review?</h2><p>{pair[0].id} and {pair[1].id} will be flagged together. Their records remain separate.</p><div className="compare-actions"><button className="btn secondary" onClick={()=>setConfirm('')}>Cancel</button><button className="btn primary" onClick={()=>decide(confirm)}>Confirm link</button></div></div></div>}</>:<div className="empty">No pending possible matches.</div>}
 </section>
}
