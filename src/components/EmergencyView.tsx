import {useEffect,useState} from 'react'
import type {Patient} from '../features/record/schemas'
export function EmergencyView({patient,onClose}:{patient:Patient;onClose:()=>void}){
 const [seconds,setSeconds]=useState(60)
 useEffect(()=>{const t=setInterval(()=>setSeconds(s=>s-1),1000);return()=>clearInterval(t)},[])
 useEffect(()=>{if(seconds<=0)onClose()},[seconds,onClose])
 return <section className="ref-panel form"><div className="ref-panel-head"><div><h2>Emergency access logged</h2><p>{Math.max(0,seconds)} seconds remaining</p></div></div><h2>{patient.name} · {patient.id}</h2>{[['Allergies',patient.allergies],['Medicines',patient.medicines],['Diagnoses',patient.diagnoses]].map(([k,v])=><div className="detail-row" key={k}><strong>{k}</strong><span>{v}</span></div>)}<button className="btn secondary" onClick={onClose}>Close emergency view</button></section>
}
