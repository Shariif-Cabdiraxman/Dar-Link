import {Icon} from '../lib/icons'
import {AnimatedNumber} from './glass/AnimatedNumber'
import {StatusPill} from './StatusPill'
import {MiniGraph,type GraphPoint} from './MiniGraph'
import type {Role,Portal} from '../lib/permissions'
import type {BloodRequest} from '../features/blood/schemas'
import {stock,donors,staff,audits,dayOffset} from '../services/mock/api'
export function PortalHome({portal,role,requests,navigate}:{portal:Exclude<Portal,'records'>;role:Role;requests:BloodRequest[];navigate:(p:string)=>void}){
 const blood=portal==='blood',manage=role==='Blood-bank staff'||role==='Super admin',admin=role==='Facility admin'||role==='Super admin',privacy=role==='Privacy officer'||role==='Super admin'
 const open=requests.filter(r=>['submitted','approved','matching'].includes(r.status)),urgent=open.filter(r=>r.urgency==='Urgent')
 const cards=blood?[
 {label:'Open requests',value:open.length,icon:'clipboard',path:'/views/open-requests',tone:'ocean'},
 {label:'Urgent queue',value:urgent.length,icon:'alert',path:'/views/urgent-requests',tone:'coral'},
 ...(manage?[{label:'Donor reviews',value:donors.filter(d=>d.status==='Review required').length,icon:'users',path:'/views/donor-review',tone:'violet'},{label:'Expiring units',value:stock.filter(s=>s.expiry>=dayOffset(0)&&s.expiry<=dayOffset(7)).length,icon:'box',path:'/views/expiring-stock',tone:'amber'}]:[])
 ]:[
 ...(admin?[{label:'Staff accounts',value:staff.length,icon:'users',path:'/admin/staff',tone:'ocean'},{label:'Pending licences',value:staff.filter(s=>s.status==='Pending').length,icon:'shield',path:'/admin/staff',tone:'amber'}]:[]),
 ...(privacy?[{label:'Audit events',value:audits.length,icon:'file',path:'/admin/audit',tone:'violet'},{label:'Emergency reviews',value:audits.filter(a=>!a.reviewed).length,icon:'alert',path:'/admin/emergency-reviews',tone:'coral'}]:[])
 ]
 const states=['submitted','approved','matching','fulfilled','rejected','cancelled'] as const
 const colors=['#ff9500','#007aff','#5856d6','#34c759','#ff3b30','#8e8e93']
 const graph=(label:string,path:string):GraphPoint[]=>{
  if(label==='Open requests')return ['submitted','approved','matching'].map((s,i)=>{const n=requests.filter(r=>r.status===s).length;return {label:s,value:n,detail:n+' requests',color:colors[i],path:'/blood/requests?status='+s}})
  if(label==='Urgent queue')return ['Urgent','Routine'].map((s,i)=>{const n=open.filter(r=>r.urgency===s).length;return {label:s,value:n,detail:n+' open requests',color:[colors[4],colors[0]][i],path:i===0?'/views/urgent-requests':'/views/open-requests'}})
  if(label==='Donor reviews')return ['Review required','Recorded'].map((s,i)=>{const n=donors.filter(d=>d.status===s).length;return {label:s,value:n,detail:n+' donors',color:[colors[0],colors[3]][i],path:i===0?path:'/blood/donors'}})
  if(label==='Expiring units')return ['Expiring soon','In date','Expired'].map((s,i)=>{const n=stock.filter(x=>i===0?x.expiry>=dayOffset(0)&&x.expiry<=dayOffset(7):i===1?x.expiry>dayOffset(7):x.expiry<dayOffset(0)).length;return {label:s,value:n,detail:n+' units',color:[colors[0],colors[3],colors[4]][i],path:['/views/expiring-stock','/views/available-stock','/views/expired-stock'][i]}})
  if(label==='Staff accounts'||label==='Pending licences')return [...new Set(staff.map(s=>s.status))].map((status,i)=>{const n=staff.filter(s=>s.status===status).length;return {label:status,value:n,detail:n+' accounts',color:colors[i%colors.length],path}})
  if(label==='Audit events'||label==='Emergency reviews')return ['Reviewed','Pending'].map((status,i)=>{const n=audits.filter(a=>a.reviewed===(i===0)).length;return {label:status,value:n,detail:n+' events',color:colors[i%colors.length],path}})
  return []
 }
 return <div className={'portal-home '+(blood?'blood-home':'admin-home')}>
 <div className="portal-intro"><span className="portal-emblem"><Icon name={blood?'drop':'shield'} size={27}/></span><div><span className="portal-kicker">{blood?'Blood Search portal':'Administration portal'}</span><h1>{blood?'Blood operations':'Workspace administration'}</h1><p>{blood?'Monitor requests, review queues and stock inventory.':'Review staff access and workspace activity.'}</p></div></div>
 <div className="portal-metrics">{cards.map(c=><section key={c.label} className={'portal-metric '+c.tone}><button className="portal-metric-link" onClick={()=>navigate(c.path)}><span className="portal-metric-icon"><Icon name={c.icon}/></span><span><small>{c.label}</small><strong><AnimatedNumber value={c.value}/></strong></span><Icon name="arrow" size={17}/></button><MiniGraph label={c.label+' chart'} mode="segments" points={graph(c.label,c.path)} onOpen={navigate}/></section>)}</div>
 {blood&&<><section className="ref-panel portal-distribution"><div className="ref-panel-head"><div><h2>Request status</h2><p>{requests.length} requests across the workspace</p></div><button onClick={()=>navigate('/blood/requests')}>View requests</button></div>
 <div className="distribution-bar">{states.map((s,i)=><button title={s} aria-label={s+' requests'} key={s} style={{background:colors[i],flex:requests.filter(r=>r.status===s).length||.1}} onClick={()=>navigate(s==='matching'?'/views/matching-requests':s==='fulfilled'?'/views/fulfilled-requests':'/blood/requests?status='+s)}/>)}</div>
 <div className="distribution-legend">{states.map((s,i)=><div key={s}><i style={{background:colors[i]}}/><span>{s}</span><strong>{requests.filter(r=>r.status===s).length}</strong></div>)}</div></section>
 <section className="ref-panel"><div className="ref-panel-head"><div><h2>Urgent request queue</h2><p>Open requests marked urgent</p></div><button onClick={()=>navigate('/views/urgent-requests')}>View queue</button></div>
 {urgent.slice(0,6).map(r=><button className="portal-queue-row" key={r.id} onClick={()=>navigate('/blood/requests/'+r.id)}><span className="queue-icon"><Icon name="drop" size={17}/></span><span><strong>{r.id}</strong><small>{r.component} · {r.units} units</small></span><span className="queue-status"><StatusPill value={r.status}/></span><Icon name="chevron" size={16}/></button>)}</section></>}
 {!blood&&<section className="ref-panel form"><h2>Administration tools</h2><div className="compare-actions">{cards.map(c=><button className="btn secondary" key={c.label} onClick={()=>navigate(c.path)}>{c.label}</button>)}</div></section>}
 </div>
}
