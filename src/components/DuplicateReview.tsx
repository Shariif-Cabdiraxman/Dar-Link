import {useState} from 'react'
import {GlassDialog} from './glass/GlassDialog'
import {decideDuplicate,duplicateDecisions} from '../services/api'
import type {Patient} from '../features/record/schemas'
export function DuplicateReview({patients,navigate}:{patients:Patient[];navigate:(p:string)=>void}){
 const [,update]=useState(0),[confirm,setConfirm]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const pairs: [Patient,Patient][]=[]
 const seen=new Map<string,Patient>()
 for(const p of patients){const key=p.name.toLowerCase()+'|'+p.age;const other=seen.get(key);if(other)pairs.push([other,p]);else seen.set(key,p)}
 const key=([a,b]:[Patient,Patient])=>[a.id,b.id].sort().join('|')
 const pending=pairs.filter(p=>!duplicateDecisions.has(key(p))),pair=pending[0]
 const decide=async(decision:string)=>{if(!pair||busy)return;setBusy(true);setError('');try{await decideDuplicate(pair.map(p=>p.id),decision);setConfirm('');update(x=>x+1)}catch{setError('Review could not be saved. Please retry.')}finally{setBusy(false)}}
 return <section className="ref-panel duplicate-panel"><div className="ref-panel-head"><div><h2>Possible matches</h2><p>{pending.length} awaiting review · {duplicateDecisions.size} reviewed</p></div></div>{error&&<p role="alert">{error}</p>}
 {pair?<><div className="compare-grid">{pair.map(p=><div key={p.id} className="compare-record"><strong>{p.name}</strong><span>{p.id}</span>{[['Age',String(p.age)],['Sex',p.sex],['Facility',p.facility],['Consent',p.consent?'Active':'Required']].map(([k,v])=><div className="detail-row" key={k}><small>{k}</small><span>{v}</span></div>)}<button className="btn secondary" onClick={()=>navigate('/patients/'+p.id)}>Open record</button></div>)}</div>
 <div className="compare-actions"><button className="btn secondary" onClick={()=>decide('Keep separate')}>Keep separate</button><button className="btn secondary" onClick={()=>decide('Escalated')}>Escalate</button><button className="btn primary" onClick={()=>setConfirm('Link for review')}>Link for review</button></div>
 {confirm&&<GlassDialog label="Link records for review" onClose={()=>setConfirm('')}><h2>Link these records for review?</h2><p>{pair[0].id} and {pair[1].id} will be flagged together. Their records remain separate.</p><div className="compare-actions"><button className="btn secondary" onClick={()=>setConfirm('')}>Cancel</button><button className="btn primary" onClick={()=>decide(confirm)}>Confirm link</button></div></GlassDialog>}</>:<div className="empty">No pending possible matches.</div>}
 </section>
}
