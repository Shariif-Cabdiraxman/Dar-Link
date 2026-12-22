import {useMemo,useState} from 'react'
import {Icon} from '../lib/icons'
import type {Patient} from '../features/record/schemas'
import type {BloodRequest} from '../features/blood/schemas'
import type {Role} from '../lib/permissions'
import {facilities,dayOffset,demoDate} from '../services/mock/api'
import {ActivityDial,palette} from './ActivityDial'
type Props={patients:Patient[];requests:BloodRequest[];role:Role;navigate:(p:string)=>void;patientTable:()=>React.ReactNode;onRefresh:()=>void}
function Spark({values}:{values:number[]}){
 const max=Math.max(1,...values),points=values.map((v,i)=>[i*250/(values.length-1),36-v/max*30])
 return <svg className="spark" viewBox="0 0 250 40" preserveAspectRatio="none"><path d="M0 24H250" stroke="#555" strokeDasharray="3 4"/><polyline points={points.map(p=>p.join(',')).join(' ')} fill="none" stroke={palette[0]} strokeWidth="2" strokeLinejoin="round"/>{points.slice(-3).map(([x,y],i)=><circle key={i} cx={x} cy={y} r="2.5" fill={palette[i===1?2:0]}/>)}</svg>
}
export function Dashboard({patients,requests,role,navigate,patientTable,onRefresh}:Props){
 const [period,setPeriod]=useState(30),[sources,setSources]=useState(()=>new Set(facilities)),[previous,setPrevious]=useState(true),[pace,setPace]=useState(true),[consent,setConsent]=useState(false),[category,setCategory]=useState('Blood groups'),[refresh,setRefresh]=useState(0),[showSources,setShowSources]=useState(false)
 const active=patients.filter(p=>p.consent).length,open=requests.filter(r=>['submitted','approved','matching'].includes(r.status)).length,urgent=requests.filter(r=>r.urgency==='Urgent'&&['submitted','approved','matching'].includes(r.status)).length
 const range=dayOffset(-period+1),filtered=useMemo(()=>patients.filter(p=>sources.has(p.facility)&&p.updated>=range&&p.updated<=demoDate&&(!consent||p.consent)),[patients,sources,range,consent])
 const prev=patients.filter(p=>sources.has(p.facility)&&p.updated>=dayOffset(-period*2+1)&&p.updated<range&&(!consent||p.consent)).length
 const daily=Array.from({length:24},(_,i)=>{const day=patients.filter(p=>p.updated===dayOffset(-i));return day.length?100*day.filter(p=>p.consent).length/day.length:0}).reverse()
 const submitted=requests.filter(r=>r.status==='submitted').length,approved=requests.filter(r=>r.status==='approved').length
 const groups=Object.entries(patients.reduce<Record<string,number>>((a,p)=>{const k=category==='Blood groups'?p.blood:p.facility;a[k]=(a[k]??0)+1;return a},{})).sort((a,b)=>b[1]-a[1])
 const toggleSource=(f:string)=>setSources(old=>{const n=new Set(old);if(n.has(f))n.delete(f);else n.add(f);return n})
 const toPatients=(params:Record<string,string>)=>navigate('/patients?'+new URLSearchParams(params).toString())
 const cards=[
 {icon:'users',title:'Patient records',sub:facilities.length+' facilities',value:String(patients.length),suffix:'total',kind:0,foot:[active+' active',patients.length-active+' required'],path:'/patients'},
 {icon:'activity',title:'Consent coverage',sub:'Across registered patients',value:(patients.length?100*active/patients.length:0).toFixed(1)+'%',suffix:'',kind:1,foot:['Active consent','Required'],path:'/patients?consent=true'},
 {icon:'clipboard',title:'Open requests',sub:'Blood requests in progress',value:String(open),suffix:'requests',kind:2,foot:['In progress',urgent+' urgent'],path:'/views/open-requests'},
 {icon:'clock',title:'Urgent requests',sub:'Needs staff attention',value:String(urgent),suffix:'open',kind:3,foot:['Review required','Blood search'],path:'/views/urgent-requests'}
 ]
 return <div className="ref-dashboard">
 <div className="ref-cards">{cards.map(c=><button className="ref-card" key={c.title} onClick={()=>navigate(c.path)}>
 <div className="ref-card-title"><span className="ref-icon"><Icon name={c.icon} size={18}/></span><div><strong>{c.title}</strong><small>{c.sub}</small></div></div>
 <div className="ref-value">{c.value} <small>{c.suffix}</small></div>
 <div className="card-graph">{c.kind===0?<div className="tick-bar">{Array.from({length:38},(_,i)=><i key={i} style={{background:palette[i/38<active/patients.length?0:3]}}/>)}</div>:c.kind===1?<Spark values={daily}/>:c.kind===2?<div className="split-bar"><i style={{width:(open?submitted/open*100:0)+'%',background:palette[0]}}/><i style={{width:(open?approved/open*100:0)+' %',background:palette[2]}}/><i style={{background:palette[1]}}/></div>:<div className="delivery-line"><span className="ref-badge danger">Urgent</span><div className="progress"><i style={{width:(open?urgent/open*100:0)+'%',background:palette[3]}}/></div></div>}</div>
 <div className="ref-card-foot"><span><i style={{background:palette[0]}}/>{c.foot[0]}</span><span><i style={{background:palette[3]}}/>{c.foot[1]}</span></div>
 </button>)}</div>
 <div className="ref-middle"><section className="ref-panel activity-panel">
 <div className="ref-panel-head"><div><h2>Record activity</h2><p>{sources.size} of {facilities.length} facilities, last {period} days</p></div><div className="ref-controls">
 <select aria-label="Activity period" value={period} onChange={e=>setPeriod(Number(e.target.value))}><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select>
 <details className="chart-menu"><summary aria-label="Chart display options" title="Display options"><Icon name="sliders" size={16}/></summary><div className="chart-popover"><strong>Sources</strong>{facilities.map((f,i)=><label key={f}><input type="checkbox" checked={sources.has(f)} onChange={()=>toggleSource(f)}/><i style={{background:palette[i]}}/>{f.replace(' Hospital','')}</label>)}<strong>Layers</strong><label><input type="checkbox" checked={previous} onChange={e=>setPrevious(e.target.checked)}/>Previous period</label><label><input type="checkbox" checked={pace} onChange={e=>setPace(e.target.checked)}/>Pace marker</label><label><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>Active consent only</label><button onClick={()=>{setSources(new Set(facilities));setPrevious(true);setPace(true);setConsent(false)}}>Reset display</button></div></details>
 <button aria-label="Refresh activity" title="Refresh activity" onClick={()=>{setRefresh(refresh+1);onRefresh()}}><Icon name="refresh" size={16}/></button></div></div>
 <div className="activity-content"><div className="chart-holder" key={period+':'+refresh}><ActivityDial patients={patients} period={period} sources={sources} previous={previous} pace={pace} consent={consent} onSelect={(from,to)=>toPatients({from,to,sources:[...sources].join('|'),...(consent?{consent:'true'}:{})})}/></div>
 <div className="activity-summary"><div className="summary-stats">
 <div><small>Records</small><strong>{filtered.length}</strong><span>Selected period</span></div>
 <div><small>Previous</small><strong>{prev}</strong><span>Prior period</span></div>
 <div><small>Change</small><strong className={filtered.length>=prev?'positive':'negative'}>{prev?((filtered.length-prev)/prev*100).toFixed(1)+'%':'—'}</strong><span>Period over period</span></div></div>
 <div className="summary-heading"><span>Facility source</span><span>Records</span></div>
 {facilities.map((f,i)=>({f,i,n:filtered.filter(p=>p.facility===f).length})).sort((a,b)=>b.n-a.n).slice(0,showSources?undefined:4).map(({f,i,n})=><div className={'summary-source '+(!sources.has(f)?'muted-source':'')} key={f}>
 <button className="summary-row" onClick={()=>toPatients({facility:f,from:range,to:demoDate,...(consent?{consent:'true'}:{})})}><span className="summary-icon" style={{color:palette[i]}}><Icon name="building" size={17}/></span><span><strong>{f.replace(' Hospital','')}</strong><small>{filtered.length?Math.round(n/filtered.length*100):0}% of records</small></span><b>{n}</b></button>
 <button className="source-toggle" title={(sources.has(f)?'Hide ':'Show ')+f} aria-label={(sources.has(f)?'Hide ':'Show ')+f} onClick={()=>toggleSource(f)} style={{color:palette[i]}}>{sources.has(f)?'✓':'+'}</button></div>)}
 <button className="show-sources" onClick={()=>setShowSources(!showSources)}>{showSources?'Show fewer facilities':'Show all '+facilities.length+' facilities'} <Icon name={showSources?'down':'chevron'} size={14}/></button>
 </div></div><div className="ref-panel-foot"><span>Demo records · select a slice to explore</span><span>As of 22 Dec 2026</span></div>
 </section>
 <section className="ref-panel categories-panel"><div className="ref-panel-head"><div><h2>Top {category.toLowerCase()}</h2><p>Registered patient distribution</p></div><select aria-label="Category breakdown" className="category-select" value={category} onChange={e=>setCategory(e.target.value)}><option>Blood groups</option><option>Facilities</option></select></div>
 <div className="category-list">{groups.map(([g,n],i)=><button key={g} className="category-row" onClick={()=>toPatients(category==='Blood groups'?{group:g}:{facility:g})}><span className="category-icon" style={{background:palette[i%8]+'25',color:palette[i%8]}}><Icon name={category==='Blood groups'?'drop':'building'} size={17}/></span><span><strong>{g}</strong><small>{n.toLocaleString()} records</small></span><b style={{color:palette[i%8],background:palette[i%8]+'19'}}>{(n/patients.length*100).toFixed(1)}%</b></button>)}</div>
 <div className="ref-panel-foot"><span>{groups.length} categories</span><span>{patients.length.toLocaleString()} records</span></div></section></div>
 {role==='Doctor'&&<section className="ref-panel registry-panel"><div className="ref-panel-head"><div><h2>Patient registry</h2><p>Search, filter and explore records</p></div><button onClick={()=>navigate('/patients')}>View all</button></div>{patientTable()}</section>}
 </div>
}
