import {useState} from 'react'
import {Icon} from '../lib/icons'
import type {Patient} from '../features/record/schemas'
import type {BloodRequest} from '../features/blood/schemas'
import type {Role} from '../lib/permissions'
type Props={patients:Patient[];requests:BloodRequest[];role:Role;navigate:(p:string)=>void;patientTable:()=>React.ReactNode}
const colors=['#19bba5','#8492f5','#f5b916','#ef5477','#32c2ce','#a477ef']
function Spark({variant=0}:{variant?:number}){
 const lines=['M0 26 C22 29 30 13 47 18 S75 25 91 15 S119 12 133 19 S151 28 169 15 S195 7 212 13 S231 25 250 21','M0 25 C20 23 30 19 47 20 S70 12 86 17 S108 24 127 15 S151 8 169 14 S191 25 210 22 S231 11 250 9']
 return <svg className="spark" viewBox="0 0 250 40" preserveAspectRatio="none"><path d="M0 24H250" stroke="#555" strokeDasharray="3 4" fill="none"/><path d={lines[variant%2]} fill="none" stroke="#17bea4" strokeWidth="2"/>{[211,228,245].map((x,i)=><circle key={x} cx={x} cy={[13,22,20][i]} r="2.5" fill={colors[i===1?2:0]}/>)}</svg>
}
function Radial({total,period}:{total:number;period:string}){
 const count=period==='This week'?7:30
 const values=Array.from({length:count},(_,i)=>2+((i*7+3)%11))
 const sum=values.reduce((a,b)=>a+b,0)
 const received=Math.round(total*.82)
 const point=(r:number,a:number)=>[180+r*Math.cos(a*Math.PI/180),180+r*Math.sin(a*Math.PI/180)]
 const arc=(r:number,a:number,b:number)=>{const [x,y]=point(r,a),[u,v]=point(r,b);return 'M'+x+' '+y+' A'+r+' '+r+' 0 '+(b-a>180?1:0)+' 1 '+u+' '+v}
 return <svg className="radial" viewBox="0 0 360 360" role="img" aria-label={total+' patient records, activity distribution'}>
 <defs><pattern id="chartdots" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".55" fill="#464646"/></pattern></defs>
 {[68,99,139,158].map(r=><circle key={r} cx="180" cy="180" r={r} fill="none" stroke="#333" strokeWidth="1"/>)}
 <circle cx="180" cy="180" r="138" fill="url(#chartdots)" opacity=".35"/>
 {values.map((v,i)=>{const a=-90+i*360/count;const [x,y]=point(79,a),[u,w]=point(79+v*4,a);return <g key={i}><path d={arc(158,a+1,a+360/count-2)} stroke={colors[Math.floor(i*6/count)]} strokeWidth="5" fill="none" strokeLinecap="round"/><line x1={x} y1={y} x2={u} y2={w} stroke={colors[Math.floor(i*6/count)]} strokeWidth={count===30?8:14} strokeLinecap="round" opacity={.8+(v%3)*.07}/></g>})}
 <g textAnchor="middle" fill="currentColor"><text x="180" y="158" fontSize="12" opacity=".65">Patient records</text><text x="180" y="187" fontSize="28" fontWeight="700">{total}</text><text x="180" y="207" fontSize="11" opacity=".7">{received} with active care</text></g>
 <g fill="#aaa" fontSize="11"><text x="184" y="14">1</text><text x="15" y="167">{count}</text><text x="336" y="187">{Math.round(count/4)}</text></g>
 <title>{'Illustrative activity distribution across '+count+' days, weight '+sum}</title>
 </svg>
}
export function Dashboard({patients,requests,role,navigate,patientTable}:Props){
 const [period,setPeriod]=useState('This month'),[display,setDisplay]=useState('Activity'),[refresh,setRefresh]=useState(0)
 const active=patients.filter(p=>p.consent).length,open=requests.filter(r=>!['fulfilled','cancelled','rejected'].includes(r.status)).length,urgent=requests.filter(r=>r.urgency==='Urgent'&&r.status!=='fulfilled').length
 const groups=Object.entries(patients.reduce<Record<string,number>>((a,p)=>{a[p.blood]=(a[p.blood]??0)+1;return a},{})).sort((a,b)=>b[1]-a[1])
 const cards=[
 {icon:'users',title:'Patient records',sub:active+' with active consent',value:String(patients.length),suffix:'total',kind:0,foot:['Active consent','Consent required']},
 {icon:'activity',title:'Consent coverage',sub:'Across registered patients',value:(patients.length?100*active/patients.length:0).toFixed(1)+'%',suffix:'',kind:1,foot:['Active','Required']},
 {icon:'clipboard',title:'Open requests',sub:'Blood requests in progress',value:String(open),suffix:'requests',kind:2,foot:['In progress','Urgent']},
 {icon:'clock',title:'Urgent requests',sub:'Needs staff attention',value:String(urgent),suffix:'open',kind:3,foot:['Review required','Blood search']}
 ]
 return <div className="ref-dashboard">
 <div className="ref-cards">{cards.map(c=><section className="ref-card" key={c.title}>
 <div className="ref-card-title"><span className="ref-icon"><Icon name={c.icon} size={18}/></span><div><strong>{c.title}</strong><small>{c.sub}</small></div></div>
 <div className="ref-value">{c.value} <small>{c.suffix}</small>{c.kind===1&&<span className="ref-badge">Active</span>}</div>
 <div className="card-graph">{c.kind===0?<div className="tick-bar">{Array.from({length:38},(_,i)=><i key={i} style={{background:colors[i<29?0:i<34?2:3]}}/>)}</div>:c.kind===1?<Spark/>:c.kind===2?<div className="split-bar"><i/><i/></div>:<div className="delivery-line"><span className="ref-badge danger">Urgent</span><div className="progress"><i/></div></div>}</div>
 <div className="ref-card-foot"><span><i style={{background:colors[0]}}/>{c.foot[0]}</span><span><i style={{background:colors[c.kind===0?2:3]}}/>{c.foot[1]}</span></div>
 </section>)}</div>
 <div className="ref-middle"><section className="ref-panel activity-panel">
 <div className="ref-panel-head"><div><h2>Record activity</h2><p>All facilities, {period.toLowerCase()}</p></div><div className="ref-controls">
 <select aria-label="Activity period" value={period} onChange={e=>setPeriod(e.target.value)}><option>This month</option><option>This week</option></select>
 <select className="display-select" aria-label="Chart display" value={display} onChange={e=>setDisplay(e.target.value)}><option>Activity</option><option>Summary</option></select>
 <button aria-label="Refresh activity" onClick={()=>setRefresh(refresh+1)}><Icon name="activity" size={16}/></button></div></div>
 <div className="activity-content"><div className="chart-holder" key={refresh}><Radial total={patients.length} period={period}/></div>
 <div className="activity-summary"><div className="summary-stats">
 <div><small>Registered</small><strong>{patients.length}</strong><span>Patient records</span></div>
 <div><small>Consent</small><strong>{active}</strong><span>Active records</span></div>
 <div><small>Requests</small><strong>{open}</strong><span>Open now</span></div></div>
 <div className="summary-heading"><span>{display==='Activity'?'Facilities':'Record breakdown'}</span><span>Records</span></div>
 {Array.from(new Set(patients.map(p=>p.facility))).map((f,i)=><button className="summary-row" key={f} onClick={()=>navigate('/patients')}><span className="summary-icon" style={{color:colors[i]}}><Icon name="building" size={17}/></span><span><strong>{f.replace(' Hospital','')}</strong><small>Facility records</small></span><b>{patients.filter(p=>p.facility===f).length}</b></button>)}
 </div></div><div className="ref-panel-foot"><span>Demo activity visualization</span><span>Updated just now</span></div>
 </section>
 <section className="ref-panel categories-panel"><div className="ref-panel-head"><div><h2>Blood groups</h2><p>Registered patient distribution</p></div>{role==='Doctor'&&<button onClick={()=>navigate('/patients')}>View all</button>}</div>
 <div className="category-list">{groups.map(([g,n],i)=><button key={g} className="category-row" onClick={()=>navigate('/patients')}><span className="category-icon" style={{background:colors[i%6]+'25',color:colors[i%6]}}><Icon name="drop" size={17}/></span><span><strong>{g}</strong><small>{n} records</small></span><b style={{color:colors[i%6],background:colors[i%6]+'19'}}>{Math.round(n/patients.length*100)}%</b></button>)}</div>
 <div className="ref-panel-foot"><span>{groups.length} blood groups</span><span>{patients.length} records</span></div>
 </section></div>
 {role==='Doctor'&&<section className="ref-panel registry-panel"><div className="ref-panel-head"><div><h2>Patient registry</h2><p>Recently registered patient records</p></div><button onClick={()=>navigate('/patients')}>View all</button></div>{patientTable()}</section>}
 </div>
}
