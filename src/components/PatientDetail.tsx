import {useState} from 'react'
import type {Patient} from '../features/record/schemas'
import {SegmentedControl} from './glass/SegmentedControl'
import {StatusPill} from './StatusPill'
import {Icon} from '../lib/icons'
export function PatientDetail({patient:p,online,onConsent,onEmergency}:{patient:Patient;online:boolean;onConsent:()=>void;onEmergency:()=>void}){
 const [section,setSection]=useState('summary')
 return <>
  <div className="identity clinical-identity">
   <span className="avatar">{p.name.split(' ').slice(0,2).map(x=>x[0]).join('')}</span>
   <div><h2>{p.name}</h2><p>{p.age} years · {p.sex} · {p.id}</p></div>
   <span className="blood-tag">{p.blood}</span><StatusPill value={p.consent?'Active':'Required'}/>
  </div>
  {!p.consent?<section className="ref-panel form"><h2>Consent required</h2><p>Access to the clinical summary is restricted.</p>
   <div className="compare-actions"><button className="btn secondary" disabled={!online} onClick={onConsent}>Record consent</button><button className="btn secondary" onClick={onEmergency}><Icon name="lock" size={16}/> Emergency access</button></div>
  </section>:<>
   <div className="clinical-tabs"><SegmentedControl label="Patient record sections" value={section} onChange={setSection} options={[{value:'summary',label:'Medical summary'},{value:'access',label:'Consent & access'}]}/></div>
   <section className="ref-panel form clinical-section" key={section}>
    {section==='summary'?<><h2>Medical summary</h2>{[['Allergies',p.allergies],['Medicines',p.medicines],['Diagnoses',p.diagnoses],['Facility',p.facility]].map(([k,v])=><div className="detail-row" key={k}><strong>{k}</strong><span>{v}</span></div>)}</>:<>
     <h2>Consent and access</h2><div className="detail-row"><strong>Consent</strong><StatusPill value="Active"/></div>
     <div className="detail-row"><strong>Facility</strong><span>{p.facility}</span></div>
     <div className="compare-actions"><button className="btn secondary" disabled={!online} onClick={onConsent}>Revoke consent</button></div>
    </>}
   </section>
  </>}
 </>
}
