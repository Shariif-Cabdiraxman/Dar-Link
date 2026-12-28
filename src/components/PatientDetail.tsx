import {useState,type FormEvent} from 'react'
import type {Patient} from '../features/record/schemas'
import {SegmentedControl} from './glass/SegmentedControl'
import {StatusPill} from './StatusPill'
import {Icon} from '../lib/icons'
import {updateSummary} from '../services/api'
import {GlassDialog} from './glass/GlassDialog'
import {RecordLabel} from './RecordLabel'
export function PatientDetail({patient:p,online,onConsent,onEmergency,onUpdate}:{patient:Patient;online:boolean;onConsent:()=>void;onEmergency:()=>void;onUpdate:()=>void}){
 const [section,setSection]=useState('summary')
 const [editing,setEditing]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const [label,setLabel]=useState(false)
 const save=async(e:FormEvent<HTMLFormElement>)=>{
  e.preventDefault();const f=new FormData(e.currentTarget);setBusy(true);setError('')
  try{await updateSummary(p.id,{blood:String(f.get('blood')),allergies:String(f.get('allergies')),medicines:String(f.get('medicines')),diagnoses:String(f.get('diagnoses'))});setEditing(false);onUpdate()}
  catch(err){setError(err instanceof Error?err.message:'Unable to save')}finally{setBusy(false)}
 }
 return <>
  <div className="identity clinical-identity">
   <span className="avatar">{p.name.split(' ').slice(0,2).map(x=>x[0]).join('')}</span>
   <div><h2>{p.name}</h2><p>{p.age} years · {p.sex} · {p.id}</p></div>
   <span className="blood-tag">{p.blood}</span><StatusPill value={p.consent?'Active':'Required'}/>
  </div>
  <button className="btn secondary" onClick={()=>setLabel(true)}>Print record label</button>
  {label&&<RecordLabel id={p.id} onClose={()=>setLabel(false)}/>}
  {!p.consent?<section className="ref-panel form"><h2>Consent required</h2><p>Access to the clinical summary is restricted.</p>
   <div className="compare-actions"><button className="btn secondary" disabled={!online} onClick={onConsent}>Record consent</button><button className="btn secondary" onClick={onEmergency}><Icon name="lock" size={16}/> Emergency access</button></div>
  </section>:<>
   <div className="clinical-tabs"><SegmentedControl label="Patient record sections" value={section} onChange={setSection} options={[{value:'summary',label:'Medical summary'},{value:'access',label:'Consent & access'}]}/></div>
   <section className="ref-panel form clinical-section" key={section}>
    {section==='summary'?<><h2>Medical summary</h2>{[['Allergies',p.allergies],['Medicines',p.medicines],['Diagnoses',p.diagnoses],['Facility',p.facility]].map(([k,v])=><div className="detail-row" key={k}><strong>{k}</strong><span>{v}</span></div>)}
     <button className="btn secondary" disabled={!online} onClick={()=>setEditing(true)}>Edit summary</button>
    </>:<>
     <h2>Consent and access</h2><div className="detail-row"><strong>Consent</strong><StatusPill value="Active"/></div>
     <div className="detail-row"><strong>Facility</strong><span>{p.facility}</span></div>
     <div className="compare-actions"><button className="btn secondary" disabled={!online} onClick={onConsent}>Revoke consent</button></div>
    </>}
   </section>
  </>}
  {editing&&<GlassDialog label="Edit medical summary" onClose={()=>setEditing(false)}>
   <form className="form" onSubmit={save}><h2>Edit medical summary</h2>
    <label>Recorded blood group<select name="blood" defaultValue={p.blood}>{['Not recorded','O+','O−','A+','A−','B+','B−','AB+','AB−'].map(g=><option key={g}>{g}</option>)}</select></label>
    {(['allergies','medicines','diagnoses'] as const).map(k=><label key={k}>{k[0].toUpperCase()+k.slice(1)}<textarea name={k} maxLength={2000} defaultValue={p[k]}/></label>)}
    {error&&<p role="alert">{error}</p>}<button disabled={busy} className="btn primary">Save summary</button>
   </form></GlassDialog>}
 </>
}
