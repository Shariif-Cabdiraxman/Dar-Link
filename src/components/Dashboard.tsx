import {useMemo,useState} from 'react'
import {Icon} from '../lib/icons'
import type {Patient} from '../features/record/schemas'
import type {BloodRequest} from '../features/blood/schemas'
import type {Role} from '../lib/permissions'
import {facilities,dayOffset,demoDate} from '../services/mock/api'
import {ActivityDial,palette} from './ActivityDial'
import {SelectMenu} from './SelectMenu'
import {SegmentedControl} from './glass/SegmentedControl'
import {GlassSwitch} from './glass/GlassSwitch'
import {AnimatedNumber} from './glass/AnimatedNumber'
import {MiniGraph,type GraphPoint} from './MiniGraph'
type Props={patients:Patient[];requests:BloodRequest[];role:Role;navigate:(p:string)=>void;patientTable:()=>React.ReactNode;onRefresh:()=>void}
export function Dashboard({patients,requests,role,navigate,patientTable,onRefresh}:Props){
 const [period,setPeriod]=useState(30),[sources,setSources]=useState(()=>new Set(facilities)),[previous,setPrevious]=useState(true),[pace,setPace]=useState(true),[consent,setConsent]=useState(false),[category,setCategory]=useState('Blood groups'),[refresh,setRefresh]=useState(0),[showSources,setShowSources]=useState(false)
 const active=patients.filter(p=>p.consent).length,open=requests.filter(r=>['submitted','approved','matching'].includes(r.status)).length,urgent=requests.filter(r=>r.urgency==='Urgent'&&['submitted','approved','matching'].includes(r.status)).length
 const range=dayOffset(-period+1),filtered=useMemo(()=>patients.filter(p=>sources.has(p.facility)&&p.updated>=range&&p.updated<=demoDate&&(!consent||p.consent)),[patients,sources,range,consent])
 const prev=patients.filter(p=>sources.has(p.facility)&&p.updated>=dayOffset(-period*2+1)&&p.updated<range&&(!consent||p.consent)).length
 const days=Array.from({length:24},(_,i)=>dayOffset(i-23))
 const dayCounts=new Map<string,{total:number;active:number}>()
 for(const p of patients){const d=dayCounts.get(p.updated)??{total:0,active:0};d.total++;if(p.consent)d.active++;dayCounts.set(p.updated,d)}
 const dayLabel=(d:string)=>new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})
 const dayPath=(d:string,consentOnly=false)=>'/patients?'+new URLSearchParams({from:d,to:d,...(consentOnly?{consent:'true'}:{})})
 const recordPoints:GraphPoint[]=[{label:'Active consent',value:active,detail:active+' records',color:palette[0],path:'/patients?consent=true'},{label:'Consent required',value:patients.length-active,detail:(patients.length-active)+' records',color:palette[2],path:'/patients?consent=false'}]
 const consentPoints:GraphPoint[]=days.map(d=>{const n=dayCounts.get(d),rate=n?.total?100*n.active/n.total:0;return {label:dayLabel(d),value:rate,detail:rate.toFixed(1)+'% active consent',color:palette[0],path:dayPath(d,true)}})
 const statusPoints:GraphPoint[]=(['submitted','approved','matching'] as const).map((s,i)=>{const n=requests.filter(r=>r.status===s).length;return {label:s,value:n,detail:n+' requests',color:[palette[2],palette[0],palette[1]][i],path:'/blood/requests?status='+s}})
 const urgencyPoints:GraphPoint[]=[{label:'Urgent',value:urgent,detail:urgent+' urgent requests',color:'var(--system-red)',path:'/views/urgent-requests'},{label:'Routine',value:open-urgent,detail:(open-urgent)+' routine requests',color:palette[0],path:'/views/open-requests'}]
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
 <div className="ref-cards">{cards.map(c=><section className="ref-card" key={c.title}>
 <button className="metric-card-link" onClick={()=>navigate(c.path)}>
 <div className="ref-card-title"><span className="ref-icon"><Icon name={c.icon} size={18}/></span><div><strong>{c.title}</strong><small>{c.sub}</small></div></div>
 <div className="ref-value">{c.value.endsWith('%')?c.value:<AnimatedNumber value={Number(c.value)}/>} <small>{c.suffix}</small></div></button>
 <div className="card-graph"><MiniGraph label={c.title+' chart'} mode={c.kind===0?'ticks':c.kind===1?'line':'segments'} points={[recordPoints,consentPoints,statusPoints,urgencyPoints][c.kind]} onOpen={navigate}/></div>
 <div className="ref-card-foot"><span><i style={{background:palette[0]}}/>{c.foot[0]}</span><span><i style={{background:c.kind===3?'var(--system-red)':'var(--system-orange)'}}/>{c.foot[1]}</span></div>
 </section>)}</div>
 <div className="ref-middle"><section className="ref-panel activity-panel">
 <div className="ref-panel-head"><div><h2>Record activity</h2><p>{sources.size} of {facilities.length} facilities, last {period} days</p></div><div className="ref-controls">
 <SegmentedControl label="Activity period" value={String(period)} onChange={v=>setPeriod(Number(v))} options={[7,30,90].map(n=>({value:String(n),label:n+'d'}))}/>
 <details className="chart-menu"><summary aria-label="Chart display options" title="Display options"><Icon name="sliders" size={16}/></summary><div className="chart-popover"><strong>Sources</strong>{facilities.map((f,i)=><label key={f}><input type="checkbox" checked={sources.has(f)} onChange={()=>toggleSource(f)}/><i style={{background:palette[i]}}/>{f.replace(' Hospital','')}</label>)}<strong>Layers</strong><GlassSwitch checked={previous} onChange={setPrevious}>Previous period</GlassSwitch><GlassSwitch checked={pace} onChange={setPace}>Pace marker</GlassSwitch><GlassSwitch checked={consent} onChange={setConsent}>Active consent only</GlassSwitch><button onClick={()=>{setSources(new Set(facilities));setPrevious(true);setPace(true);setConsent(false)}}>Reset display</button></div></details>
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
 <section className="ref-panel categories-panel"><div className="ref-panel-head"><div><h2>Top {category.toLowerCase()}</h2><p>Registered patient distribution</p></div><SelectMenu label="Category breakdown" value={category} onChange={setCategory} options={['Blood groups','Facilities'].map(v=>({value:v,label:v}))}/></div>
 <div className="category-list">{groups.map(([g,n],i)=><button key={g} className="category-row" onClick={()=>toPatients(category==='Blood groups'?{group:g}:{facility:g})}><span className="category-icon" style={{background:palette[i%8]+'25',color:palette[i%8]}}><Icon name={category==='Blood groups'?'drop':'building'} size={17}/></span><span><strong>{g}</strong><small>{n.toLocaleString()} records</small></span><b style={{color:palette[i%8],background:palette[i%8]+'19'}}>{(n/patients.length*100).toFixed(1)}%</b></button>)}</div>
 <div className="ref-panel-foot"><span>{groups.length} categories</span><span>{patients.length.toLocaleString()} records</span></div></section></div>
 {(role==='Doctor'||role==='Super admin')&&<section className="ref-panel registry-panel"><div className="ref-panel-head"><div><h2>Patient registry</h2><p>Search, filter and explore records</p></div><button onClick={()=>navigate('/patients')}>View all</button></div>{patientTable()}</section>}
 </div>
}
