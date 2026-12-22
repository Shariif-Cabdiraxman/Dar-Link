import {DataGrid} from './DataGrid'
import type {Patient} from '../features/record/schemas'
import {facilities} from '../services/mock/api'
import {useMemo} from 'react'
export function PatientGrid({patients,navigate,compact=false,params=''}:{patients:Patient[];navigate:(p:string)=>void;compact?:boolean;params?:string}){
 const query=new URLSearchParams(params)
 const from=query.get('from'),to=query.get('to'),facility=query.get('facility'),group=query.get('group'),consent=query.get('consent'),sources=query.get('sources')?.split('|')??[]
 const rows=useMemo(()=>patients.filter(p=>(!from||p.updated>=from)&&(!to||p.updated<=to)&&(!facility||p.facility===facility)&&(!group||p.blood===group)&&(!consent||String(p.consent)===consent)&&(!sources.length||sources.includes(p.facility))),[patients,from,to,facility,group,consent,sources.join('|')])
 const columns=useMemo(()=>[
 {key:'name',label:'Patient',value:(p:Patient)=>p.name,render:(p:Patient)=><span className="grid-person"><span className="grid-avatar">{p.name.split(' ').slice(0,2).map(x=>x[0]).join('')}</span><strong>{p.name}</strong></span>},
 {key:'id',label:'Health ID',value:(p:Patient)=>p.id},
 ...(!compact?[{key:'facility',label:'Facility',value:(p:Patient)=>p.facility}]:[]),
 {key:'blood',label:'Blood group',value:(p:Patient)=>p.blood},
 {key:'consent',label:'Consent',value:(p:Patient)=>p.consent?'Active':'Required',render:(p:Patient)=><span className={'status '+(p.consent?'green':'amber')}><i/>{p.consent?'Active':'Required'}</span>},
 {key:'updated',label:'Updated',value:(p:Patient)=>p.updated}
 ],[compact])
 const filters=useMemo(()=>[{label:'Facility',values:facilities,value:(p:Patient)=>p.facility},{label:'Blood group',values:[...new Set(patients.map(p=>p.blood))].sort(),value:(p:Patient)=>p.blood},{label:'Consent',values:['Active','Required'],value:(p:Patient)=>p.consent?'Active':'Required'}],[patients])
 return <>{(from||facility||group||consent||sources.length)&&<div className="filter-chips"><span>Dashboard filter · {[from&&from+' – '+to,facility,group,consent&&('Consent '+consent)].filter(Boolean).join(' · ')}</span><button onClick={()=>navigate('/patients')}>Clear ×</button></div>}
 <DataGrid rows={rows} columns={columns} rowKey={p=>p.id} onOpen={p=>navigate('/patients/'+p.id)} filters={filters} onAdd={()=>navigate('/patients/new')} addLabel="Register patient"/></>
}
