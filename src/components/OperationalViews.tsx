import {useState} from 'react'
import {DataGrid,type Column} from './DataGrid'
import {SegmentedControl} from './glass/SegmentedControl'
import {GlassDialog} from './glass/GlassDialog'
import {donors,stock,staff,audits,dayOffset,bloodResourceApi} from '../services/api'
import {BloodResourceForm} from './BloodResourceForm'
import type {BloodRequest} from '../features/blood/schemas'
type Props={kind:string;requests:BloodRequest[];navigate:(p:string)=>void;initialStatus?:string;onUpdate?:()=>void}
export function OperationalViews({kind,requests,navigate,initialStatus='',onUpdate}:Props){
 const [urgency,setUrgency]=useState('All')
 const [detail,setDetail]=useState<{title:string;fields:[string,string][]}|null>(null),[reviewError,setReviewError]=useState('')
 const requestRows=requests.filter(r=>kind==='open-requests'?['submitted','approved','matching'].includes(r.status):kind==='urgent-requests'?r.urgency==='Urgent'&&['submitted','approved','matching'].includes(r.status):kind==='matching-requests'?r.status==='matching':kind==='fulfilled-requests'?r.status==='fulfilled':true)
 const reqCols:Column<BloodRequest>[]=[{key:'id',label:'Request',value:r=>r.id},{key:'group',label:'Group',value:r=>r.group},{key:'component',label:'Component',value:r=>r.component},{key:'units',label:'Units',value:r=>r.units},{key:'urgency',label:'Urgency',value:r=>r.urgency},{key:'status',label:'Status',value:r=>r.status},{key:'needed',label:'Needed by',value:r=>r.neededBy}]
 const data=kind.startsWith('donor')?donors.filter(d=>kind!=='donor-review'||d.status==='Review required'):null
 const units=stock.filter(s=>kind==='expired-stock'?s.expiry<dayOffset(0):kind==='expiring-stock'?s.expiry>=dayOffset(0)&&s.expiry<=dayOffset(7):kind==='available-stock'?s.expiry>=dayOffset(0):true)
 const show=(title:string,row:object)=>setDetail({title,fields:Object.entries(row).map(([k,v])=>[k,String(v)])})
 let grid
 if(kind.includes('requests'))grid=<><div className="module-filters"><SegmentedControl label="Request urgency" value={urgency} onChange={setUrgency} options={['All','Urgent','Routine'].map(v=>({value:v,label:v}))}/></div><DataGrid rows={requestRows.filter(r=>urgency==='All'||r.urgency===urgency)} columns={reqCols} rowKey={r=>r.id} initialFilter={initialStatus?'Status':''} initialValue={initialStatus} onOpen={r=>navigate('/blood/requests/'+r.id)} filters={[{label:'Status',values:['submitted','approved','matching','fulfilled','cancelled','rejected'],value:r=>r.status},{label:'Urgency',values:['Urgent','Routine'],value:r=>r.urgency}]}/></>
 else if(data)grid=<DataGrid rows={data} columns={[{key:'id',label:'Donor ID',value:r=>r.id},{key:'name',label:'Name',value:r=>r.name},{key:'group',label:'Group',value:r=>r.group},{key:'status',label:'Review status',value:r=>r.status}]} rowKey={r=>r.id} onOpen={r=>show(r.id,r)} filters={[{label:'Status',values:['Recorded','Review required'],value:r=>r.status}]}/>
 else if(kind.includes('stock'))grid=<DataGrid rows={units} columns={[{key:'id',label:'Unit',value:r=>r.id},{key:'group',label:'Group',value:r=>r.group},{key:'component',label:'Component',value:r=>r.component},{key:'expiry',label:'Expiry',value:r=>r.expiry},{key:'state',label:'Status',value:r=>r.expiry<dayOffset(0)?'Expired':'In date'}]} rowKey={r=>r.id} onOpen={r=>show(r.id,r)} filters={[{label:'Group',values:[...new Set(stock.map(s=>s.group))],value:r=>r.group}]}/>
 else if(kind==='staff')grid=<DataGrid rows={staff} columns={[{key:'name',label:'Staff member',value:r=>r.name},{key:'role',label:'Role',value:r=>r.role},{key:'status',label:'Licence',value:r=>r.status}]} rowKey={r=>r.name+r.role} onOpen={r=>show(r.name,r)} filters={[{label:'Role',values:['Doctor','Blood-bank staff','Facility admin','Privacy officer'],value:r=>r.role}]}/>
 else if(kind==='audit'||kind==='emergency')grid=<DataGrid rows={audits.filter(a=>kind==='audit'||!a.reviewed)} columns={[{key:'event',label:'Event',value:r=>r.event},{key:'patient',label:'Patient ID',value:r=>r.patientId??'—'},{key:'time',label:'Time',value:r=>r.time},{key:'review',label:'Review',value:r=>r.reviewed?'Reviewed':'Pending'}]} rowKey={r=>r.id} onOpen={r=>show(r.event,r)}/>
 else grid=null
 const review=async()=>{if(!detail)return;try{const id=detail.fields.find(([k])=>k==='id')?.[1];if(!id)return;await bloodResourceApi.reviewDonor(id,'Recorded');setDetail(null);onUpdate?.()}catch{setReviewError('Review could not be saved.')}}
 return <>{onUpdate&&(kind.startsWith('donor')||kind.includes('stock'))&&<div className="compare-actions"><BloodResourceForm kind={kind.startsWith('donor')?'donors':'stock'} onUpdate={onUpdate}/></div>}
 {grid}{detail&&<GlassDialog label={detail.title} onClose={()=>{setDetail(null);setReviewError('')}}><h2>{detail.title}</h2>{detail.fields.map(([k,v])=><div className="detail-row" key={k}><strong>{k}</strong><span>{v}</span></div>)}
 {kind.startsWith('donor')&&detail.fields.some(([k,v])=>k==='status'&&v==='Review required')&&<button className="btn primary" onClick={review}>Mark record reviewed</button>}
 {reviewError&&<p role="alert">{reviewError}</p>}<button className="btn secondary" onClick={()=>setDetail(null)}>Close</button></GlassDialog>}</>
}
