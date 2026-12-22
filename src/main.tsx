import React,{useEffect,useState,type FormEvent,type ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import {Icon} from './lib/icons'
import {can,type Role,type Action} from './lib/permissions'
import {recordApi,bloodApi,facilities,audits} from './services/mock/api'
import type {Patient} from './features/record/schemas'
import type {BloodRequest} from './features/blood/schemas'
import './style.css'
import {Dashboard} from './components/Dashboard'
import {PatientGrid} from './components/PatientGrid'
import {OperationalViews} from './components/OperationalViews'
import {PublicInsights} from './components/PublicInsights'
import {DuplicateReview} from './components/DuplicateReview'
import {EmergencyView} from './components/EmergencyView'
import {RequestDetail} from './components/RequestDetail'
import {navGroups,allViews} from './lib/navigation'
import './explore.css'
import './reference.css'
const roles:Role[]=['Doctor','Blood-bank staff','Facility admin','Privacy officer']
const initials=(s:string)=>s.replace(/^Dr\. /,'').split(' ').slice(0,2).map(x=>x[0]).join('')
function App(){
 const [path,setPath]=useState(location.pathname),[role,setRole]=useState<Role>('Doctor'),[theme,setTheme]=useState('dark'),[menu,setMenu]=useState(''),[mobile,setMobile]=useState(false),[collapsed,setCollapsed]=useState(false),[verified,setVerified]=useState(true),[online,setOnline]=useState(navigator.onLine)
 const [patients,setPatients]=useState<Patient[]>([]),[requests,setRequests]=useState<BloodRequest[]>([]),[error,setError]=useState(''),[notice,setNotice]=useState(''),[query,setQuery]=useState(''),[modal,setModal]=useState(''),[loading,setLoading]=useState(true)
 const [facility,setFacility]=useState(facilities[0]),[locationSearch,setLocationSearch]=useState(location.search)
 const [pinned,setPinned]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem('hodan-pinned-views')||'null')??['/patients','/views/urgent-requests','/insights/public']}catch{return ['/patients']}})
 const togglePin=()=>setPinned(old=>{const next=old.includes(path)?old.filter(x=>x!==path):[...old,path];localStorage.setItem('hodan-pinned-views',JSON.stringify(next));return next})
 const navigate=(p:string)=>{history.pushState({},'',p);setPath(p.split('?')[0]);setLocationSearch(location.search);setMenu('');setMobile(false);setModal('');setQuery('');setError('');window.scrollTo(0,0)}
 const refresh=()=>{setLoading(true);Promise.all([recordApi.list(),bloodApi.requests()]).then(([p,r])=>{setPatients(p);setRequests(r);setError('')}).catch(()=>setError('Unable to load data. Please retry.')).finally(()=>setLoading(false))}
 useEffect(()=>{refresh();const pop=()=>{setPath(location.pathname);setLocationSearch(location.search);setMenu('');setModal('')};const on=()=>setOnline(true),off=()=>setOnline(false);window.addEventListener('popstate',pop);window.addEventListener('online',on);window.addEventListener('offline',off);return()=>{window.removeEventListener('popstate',pop);window.removeEventListener('online',on);window.removeEventListener('offline',off)}},[])
 useEffect(()=>{document.documentElement.dataset.theme=theme},[theme])
 useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(''),3500);return()=>clearTimeout(t)},[notice])
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setModal('search')}if(e.key==='Escape'){setModal('');setMenu('');setMobile(false)}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[])
 const allowed=(a?:Action)=>!a||can(role,a,verified)||(a==='bloodRequest'&&role==='Blood-bank staff')
 const all=allViews
 const item=all.find(x=>x.path===path)
 let required=item?.action
 if(path.startsWith('/patients/')&&path!=='/patients/new')required=path.endsWith('/emergency')?'emergency':'records'
 if(path==='/blood/requests/new')required='register'
 if(path.startsWith('/blood/requests/')&&path!=='/blood/requests/new')required='bloodRequest'
 const permitted=allowed(required)
 const current=patients.find(p=>path.split('/')[2]===p.id)
 const req=requests.find(r=>path.split('/')[3]===r.id)
 const notify=(s:string)=>{setNotice(s);refresh()}
 const link=(p:string,children:ReactNode,cls='')=><a className={cls} href={p} onClick={e=>{e.preventDefault();navigate(p)}}>{children}</a>
 const button=(label:string,icon:string,p:string,secondary=false)=>link(p,<><Icon name={icon} size={17}/>{label}</>,'btn '+(secondary?'secondary':'primary'))
 const title=(name:string,sub:string,action?:ReactNode)=><div className="page-title"><div><div className="eyebrow"><span/> {role==='Doctor'?'Clinical workspace':'Staff workspace'}</div><h1>{name}</h1><p>{sub}</p></div>{action}</div>
 const status=(s:string)=><span className={'status '+(['Urgent','rejected','Expired'].includes(s)?'red':['Pending','submitted','Review required'].includes(s)?'amber':['matching','approved'].includes(s)?'blue':'green')}><i/>{s}</span>
 const submitRegister=async(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();const f=new FormData(e.currentTarget);const name=String(f.get('name')).trim();if(!name)return;const match=patients.find(p=>p.name.toLowerCase()===name.toLowerCase());if(match&&!f.get('confirm')){setError('Possible duplicate: '+match.name+'. Confirm this is a different patient to continue.');return}const p:Patient={id:'HR-'+(10428+patients.length),name,age:Number(f.get('age')),sex:f.get('sex') as Patient['sex'],blood:'Not recorded',allergies:'Not recorded',consent:!!f.get('consent'),facility,updated:'2026-12-22',medicines:'Not recorded',diagnoses:'Not recorded'};try{await recordApi.register(p);notify('Patient registered');navigate('/patients/'+p.id)}catch{setError('Registration failed. Please retry.')}}
 const register=()=> <>{title('Register patient','Enter identity details and record consent.')}<form className="panel form" onSubmit={submitRegister}><h2>Patient details</h2><label>Full name<input name="name" required placeholder="Enter full name"/></label><div className="form-grid"><label>Age<input name="age" type="number" min="0" max="120" required/></label><label>Sex<select name="sex"><option>Female</option><option>Male</option></select></label></div><label className="check"><input name="consent" type="checkbox"/> Consent recorded</label><label className="check"><input name="confirm" type="checkbox"/> I have reviewed any possible duplicate</label>{error&&<p className="error">{error}</p>}<button className="btn primary">Register patient</button></form></>
 const createRequest=async(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();const f=new FormData(e.currentTarget);const r:BloodRequest={id:'BR-'+Date.now(),patientId:String(f.get('patient')),group:String(f.get('group')),component:'Red blood cells',units:Number(f.get('units')),urgency:f.get('urgency') as BloodRequest['urgency'],status:'submitted',neededBy:String(f.get('date'))};try{await bloodApi.create(r);notify('Request submitted');navigate('/blood/requests/'+r.id)}catch{setError('Unable to submit request')}}
 const requestForm=()=> <>{title('New blood request','Submit a request for blood-bank staff review.')}<form className="panel form" onSubmit={createRequest}><label>Patient<select name="patient">{patients.map(p=><option value={p.id} key={p.id}>{p.name} · {p.id}</option>)}</select></label><label>Recorded blood group<select name="group">{['O+','O−','A+','A−','B+','B−','AB+','AB−'].map(g=><option key={g}>{g}</option>)}</select></label><div className="form-grid"><label>Units<input name="units" type="number" min="1" required defaultValue="1"/></label><label>Urgency<select name="urgency"><option>Routine</option><option>Urgent</option></select></label></div><label>Needed by<input type="date" name="date" required/></label><button className="btn primary" disabled={!online}>Submit request</button></form></>
 const detail=(p:Patient)=> <>{title('Patient record','Clinical record and access information.')}<div className="identity"><span className="avatar a0">{initials(p.name)}</span><div><h2>{p.name}</h2><p>{p.age} years · {p.sex} · {p.id}</p></div><span className="blood-tag">{p.blood}</span>{status(p.consent?'Active':'Required')}</div>{!p.consent?<div className="panel form"><h2>Consent required</h2><p>Access to the clinical summary is restricted.</p><div className="compare-actions"><button className="btn secondary" disabled={!online} onClick={()=>setModal('consent')}>Record consent</button>{button('Emergency access','lock','/patients/'+p.id+'/emergency')}</div></div>:<div className="panel form"><h2>Medical summary</h2>{[['Allergies',p.allergies],['Medicines',p.medicines],['Diagnoses',p.diagnoses],['Facility',p.facility]].map(([k,v])=><div className="detail-row" key={k}><strong>{k}</strong><span>{v}</span></div>)}<h2>Consent and access</h2><button className="btn secondary" disabled={!online} onClick={()=>setModal('consent')}>Revoke consent</button></div>}</>
 const content=()=>{
 if(!permitted)return <div className="ref-panel form"><Icon name="lock"/><h2>Access restricted</h2><p>This view requires a different staff role.</p><div className="role-options">{roles.filter(r=>!required||can(r,required)||r==='Blood-bank staff'&&required==='bloodRequest').map(r=><button className="btn secondary" key={r} onClick={()=>{setRole(r);setVerified(true)}}>Switch demo to {r}</button>)}</div></div>
 if(loading&&!patients.length)return <div className="panel form">Loading workspace…</div>
 if(error&&error.includes('Unable to load'))return <div className="panel form"><p>{error}</p><button className="btn primary" onClick={refresh}>Retry</button></div>
 if(path==='/')return <Dashboard patients={patients} requests={requests} role={role} navigate={navigate} onRefresh={refresh} patientTable={()=> <PatientGrid patients={patients} navigate={navigate} compact/>}/>
 if(path==='/patients')return <>{title('Patient registry','Search and explore registered patient records.')}<section className="ref-panel"><PatientGrid patients={patients} navigate={navigate} params={locationSearch}/></section></>
 if(path==='/insights/public')return <>{title('Public health indicators','Explore published national health statistics.')}<PublicInsights/></>
 if(item?.kind){
  if(['active-consent','consent-required','recent','facilities'].includes(item.kind)){
   const list=item.kind==='recent'?patients.filter(p=>p.updated>='2026-12-16'):patients
   if(item.kind==='facilities')return <>{title('Facility directory','Explore records by facility.')}<div className="facility-grid">{facilities.map(f=><button className="ref-panel facility-tile" key={f} onClick={()=>navigate('/patients?'+new URLSearchParams({facility:f}))}><Icon name="building"/><strong>{f}</strong><span>{patients.filter(p=>p.facility===f).length} patient records →</span></button>)}</div></>
   return <>{title(item.label,'Explore the filtered patient registry.')}<section className="ref-panel"><PatientGrid patients={list} navigate={navigate} params={item.kind==='active-consent'?'consent=true':item.kind==='consent-required'?'consent=false':''}/></section></>
  }
  return <>{title(item.label,'Search, sort and review workspace records.')}<section className="ref-panel"><OperationalViews key={item.kind} kind={item.kind} requests={requests} navigate={navigate}/></section></>
 }
 if(path==='/patients/new')return register()
 if(path.endsWith('/emergency')&&current)return <>{title('Emergency access','Access is logged for privacy review.')}<form className="panel form" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);await recordApi.emergency(current.id,String(f.get('reason')));setNotice('Emergency access logged');navigate('/patients/'+current.id);setModal('emergency-record')}}><h2>{current.name} · {current.id}</h2><label>Reason<select name="reason"><option>Immediate clinical need</option><option>Urgent care coordination</option></select></label><button className="btn primary" disabled={!online}>Confirm emergency access</button></form></>
 if(current&&path.startsWith('/patients/'))return modal==='emergency-record'?<EmergencyView patient={current} onClose={()=>setModal('')}/>:detail(current)
 if(path==='/matches')return <>{title('Duplicate review','Compare possible matches before recording a decision.')}<DuplicateReview patients={patients} navigate={navigate}/></>
 if(path==='/blood/requests')return <>{title('Blood requests','Track and review requests.',role==='Doctor'?button('New request','plus','/blood/requests/new'):undefined)}<section className="ref-panel"><OperationalViews kind="all-requests" requests={requests} navigate={navigate}/></section></>
 if(path==='/blood/requests/new')return requestForm()
 if(req&&path.startsWith('/blood/requests/'))return <>{title('Request '+req.id,'Request status and activity history.')}<RequestDetail key={req.id} request={req} role={role} online={online} onUpdate={()=>notify('Request updated')}/></>
 if(['/blood/donors','/blood/stock','/admin/staff'].includes(path)){
  const kind=path==='/blood/donors'?'donors':path==='/blood/stock'?'all-stock':'staff'
  return <>{title(item?.label??'Records','Search and review workspace records.')}<section className="ref-panel"><OperationalViews key={kind} kind={kind} requests={requests} navigate={navigate}/></section></>
 }
 if(path.startsWith('/admin/'))return <>{title(path.endsWith('audit')?'Audit log':'Emergency reviews','Review recorded access events.')}<div className="panel form">{audits.length?audits.filter(a=>path.endsWith('audit')||!a.reviewed).map(a=><div className="detail-row" key={a.id}><span>{a.event} · {a.patientId}</span>{!a.reviewed&&<button className="btn secondary" onClick={()=>{a.reviewed=true;setNotice('Review completed')}}>Mark reviewed</button>}</div>):<p>No access events recorded.</p>}</div></>
 if(path==='/sign-in'||path==='/licence-status')return <div className="panel form"><h2>{path==='/sign-in'?'Sign in':'Licence status'}</h2><p>{path==='/sign-in'?'Choose a fictional staff role to enter the demo.':'A verified licence is required for clinical access.'}</p>{path==='/sign-in'&&roles.map(r=><button key={r} className="btn secondary" onClick={()=>{setRole(r);setVerified(true);navigate('/')}}>{r}</button>)}</div>
 return <div className="panel form"><h2>Page not found</h2>{button('Return to overview','grid','/')}</div>
 }
 return <div className={collapsed?"app ref-shell sidebar-collapsed":"app ref-shell"}>
 {mobile&&<div className="scrim" onClick={()=>setMobile(false)}/>}
 <aside className={mobile?'sidebar open':'sidebar'}>
 <button className="collapse-sidebar" aria-label={collapsed?"Expand sidebar":"Collapse sidebar"} onClick={()=>setCollapsed(!collapsed)}><Icon name="chevron" size={14}/></button>
 <div className="brand"><div className="brand-mark"><Icon name="activity" size={23}/></div><strong>Hodan Health</strong><button className="icon-btn brand-more" aria-label="Workspace options" onClick={()=>setMenu(menu==='account'?'':'account')}><Icon name="more" size={18}/></button></div>
 <div className="side-nav"><div className="nav-label">Workspace</div>
 {link('/',<><Icon name="grid" size={18}/><span>Home</span></>,path==='/'?'nav active':'nav')}
 {navGroups.map(g=>{const views=g.views.filter(v=>v.path!=='/');return views.length>0&&<details className="nav-group" key={g.label} open={undefined}><summary onClick={()=>{if(collapsed)setCollapsed(false)}}><Icon name={g.icon} size={18}/><span>{g.label}</span><Icon name="chevron" size={15}/></summary><div className="sub-nav">{views.map(v=>link(v.path,<><Icon name={allowed(v.action)?v.icon:'lock'} size={15}/>{v.label}</>,path===v.path?'nav active':allowed(v.action)?'nav':'nav locked'))}</div></details>})}
 <details className="pinned" open><summary className="nav-label">Pinned views <Icon name="down" size={14}/></summary>
 {pinned.map(p=>all.find(v=>v.path===p)).filter((v):v is NonNullable<typeof v>=>!!v&&allowed(v.action)).map((v,i)=>link(v.path,<><i style={{background:['#16bba5','#a477ef','#efb71a'][i%3]}}/><span>{v.label}</span></>,'pinned-link'))}</details>
 </div>
 <div className="side-bottom"><button className="settings-link" onClick={()=>setMenu(menu==='account'?'':'account')}><Icon name="shield" size={17}/> Settings</button>
 <div className="profile"><span className="profile-avatar">AY</span><span><strong>{role==='Doctor'?'Dr. Amina Yusuf':role}</strong></span><button className="icon-btn" aria-label="Account options" onClick={()=>setMenu(menu==='account'?'':'account')}><Icon name="more" size={17}/></button></div>
 {menu==='account'&&<div className="account-menu"><strong>Demo role</strong>{roles.map(r=><button key={r} onClick={()=>{setRole(r);setVerified(true);navigate('/')}}>{r}</button>)}<button onClick={()=>{setVerified(!verified);navigate('/licence-status')}}>Toggle licence status</button><button onClick={()=>navigate('/sign-in')}>Sign out</button></div>}</div></aside>
 <div className="main-shell"><header className="topbar"><div className="top-left"><button className="icon-btn mobile-menu" aria-label="Open navigation" onClick={()=>setMobile(true)}><Icon name="menu"/></button><span className="breadcrumb">{path==='/'?'Home':item?.label??'Details'}</span></div>
 <div className="top-actions">{role==='Doctor'&&<button className="header-primary" onClick={()=>navigate('/patients/new')}><Icon name="plus" size={16}/> New patient</button>}
 <button className="header-more" aria-label="More actions" onClick={()=>setMenu(menu==='tools'?'':'tools')}><Icon name="more" size={18}/></button>
 <button className="icon-btn" aria-label="Notifications" onClick={()=>setMenu(menu==='notifications'?'':'notifications')}><Icon name="bell" size={19}/></button>
 {menu==='tools'&&<div className="facility-menu">{item&&<button onClick={()=>{togglePin();setMenu('')}}>{pinned.includes(path)?'Unpin this view':'Pin this view'}</button>}<button onClick={()=>{setModal('search');setMenu('')}}>Search workspace</button><button onClick={()=>{setTheme(theme==='dark'?'light':'dark');setMenu('')}}>Toggle theme</button><button onClick={()=>{setMenu('facility')}}>Select facility</button></div>}
 {menu==='facility'&&<div className="facility-menu">{facilities.map(f=><button key={f} onClick={()=>{setFacility(f);setMenu('')}}>{f}</button>)}</div>}
 {menu==='notifications'&&<div className="facility-menu"><strong>Notifications</strong><p>{requests.filter(r=>r.urgency==='Urgent'&&r.status!=='fulfilled').length} urgent requests</p><button onClick={()=>navigate('/blood/requests')}>View requests</button></div>}
 </div></header>
 {!online&&<div className="offline">Offline · Some actions are unavailable.</div>}<main className="main-content">{content()}</main></div>
 {notice&&<div role="status" className="toast">{notice}</div>}
 {(modal==='search'||modal==='consent')&&<div className="modal-backdrop" onClick={()=>setModal('')}><div className="modal panel" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}><button className="icon-btn close" onClick={()=>setModal('')}><Icon name="x"/></button>{modal==='search'?<><h2>Search workspace</h2><input autoFocus className="search-input" placeholder="Search pages or patients" value={query} onChange={e=>setQuery(e.target.value)}/>{all.filter(x=>allowed(x.action)&&x.label.toLowerCase().includes(query.toLowerCase())).map(x=><button className="search-result" key={x.path} onClick={()=>navigate(x.path)}>{x.label}</button>)}{role==='Doctor'&&verified&&query&&patients.filter(p=>p.name.toLowerCase().includes(query.toLowerCase())).slice(0,5).map(p=><button className="search-result" key={p.id} onClick={()=>navigate('/patients/'+p.id)}>{p.name} · {p.id}</button>)}</>:<><h2>{current?.consent?'Revoke consent for':'Record consent for'} {current?.name}?</h2><p>{current?.consent?'Clinical access will be restricted.':'Confirm that patient consent has been recorded.'}</p><button className="btn primary" onClick={async()=>{if(current){await recordApi.consent(current.id,!current.consent);notify('Consent updated')}setModal('')}}>Confirm</button></>}</div></div>}
 </div>
}
createRoot(document.getElementById('root')!).render(<App/>)
