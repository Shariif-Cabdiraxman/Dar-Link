import React,{useEffect,useState,type FormEvent,type ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import {Icon} from './lib/icons'
import {can,roles,portalsFor,defaultPortal,portalFor,portalInfo,type Role,type Action,type Portal} from './lib/permissions'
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
import {AuthPortal} from './components/AuthPortal'
import {PortalHome} from './components/PortalHome'
import {SelectMenu,FormSelect} from './components/SelectMenu'
import './explore.css'
import './reference.css'
import './portals.css'
function savedRole():Role|null {try{const r=sessionStorage.getItem('hodan-demo-role');return roles.includes(r as Role)?r as Role:null}catch{return null}}
function savedTheme(){try{return localStorage.getItem('hodan-theme')==='light'?'light':'dark'}catch{return 'dark'}}
const initials=(s:string)=>s.replace(/^Dr\. /,'').split(' ').slice(0,2).map(x=>x[0]).join('')
function App(){
 const [path,setPath]=useState(location.pathname),[role,setRole]=useState<Role>(()=>savedRole()??'Doctor'),[authenticated,setAuthenticated]=useState(()=>!!savedRole()),[theme,setTheme]=useState(savedTheme),[menu,setMenu]=useState(''),[mobile,setMobile]=useState(false),[verified,setVerified]=useState(true),[online,setOnline]=useState(navigator.onLine)
 const [patients,setPatients]=useState<Patient[]>([]),[requests,setRequests]=useState<BloodRequest[]>([]),[error,setError]=useState(''),[notice,setNotice]=useState(''),[query,setQuery]=useState(''),[modal,setModal]=useState(''),[loading,setLoading]=useState(true)
 const facility=facilities[0]
 const [locationSearch,setLocationSearch]=useState(location.search)
 const navigate=(p:string)=>{history.pushState({},'',p);setPath(p.split('?')[0]);setLocationSearch(location.search);setMenu('');setMobile(false);setModal('');setQuery('');setError('');window.scrollTo(0,0)}
 const refresh=()=>{setLoading(true);Promise.all([can(role,'records',verified)?recordApi.list():Promise.resolve([]),can(role,'bloodRequest',verified)?bloodApi.requests():Promise.resolve([])]).then(([p,r])=>{setPatients(p);setRequests(r);setError('')}).catch(()=>setError('Unable to load data. Please retry.')).finally(()=>setLoading(false))}
 useEffect(()=>{const pop=()=>{setPath(location.pathname);setLocationSearch(location.search);setMenu('');setModal('')};const on=()=>setOnline(true),off=()=>setOnline(false);window.addEventListener('popstate',pop);window.addEventListener('online',on);window.addEventListener('offline',off);return()=>{window.removeEventListener('popstate',pop);window.removeEventListener('online',on);window.removeEventListener('offline',off)}},[])
 useEffect(()=>{if(authenticated)refresh()},[authenticated,role,verified])
 useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem('hodan-theme',theme)},[theme])
 useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(''),3500);return()=>clearTimeout(t)},[notice])
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setModal('search')}if(e.key==='Escape'){setModal('');setMenu('');setMobile(false)}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[])
 const allowed=(a?:Action)=>!a||can(role,a,verified)
 const all=allViews
 const item=all.find(x=>x.path===path)
 const portal=portalFor(path,role)
 const signIn=(r:Role)=>{sessionStorage.setItem('hodan-demo-role',r);setRole(r);setVerified(true);setAuthenticated(true);navigate(portalInfo[defaultPortal(r)].home)}
 const signOut=()=>{sessionStorage.removeItem('hodan-demo-role');setAuthenticated(false);setPatients([]);setRequests([]);setLoading(true);navigate('/sign-in')}
 let required=item?.action
 if(path==='/')required='records'
 if(path==='/admin/home')required=role==='Privacy officer'?'audit':'admin'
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
 const register=()=> <>{title('Register patient','Enter identity details and record consent.')}<form className="panel form" onSubmit={submitRegister}><h2>Patient details</h2><label>Full name<input name="name" required placeholder="Enter full name"/></label><div className="form-grid"><label>Age<input name="age" type="number" min="0" max="120" required/></label><label>Sex<FormSelect name="sex" options={['Female','Male'].map(v=>({value:v,label:v}))}/></label></div><label className="check"><input name="consent" type="checkbox"/> Consent recorded</label><label className="check"><input name="confirm" type="checkbox"/> I have reviewed any possible duplicate</label>{error&&<p className="error">{error}</p>}<button className="btn primary">Register patient</button></form></>
 const createRequest=async(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();const f=new FormData(e.currentTarget);const r:BloodRequest={id:'BR-'+Date.now(),patientId:String(f.get('patient')),group:String(f.get('group')),component:'Red blood cells',units:Number(f.get('units')),urgency:f.get('urgency') as BloodRequest['urgency'],status:'submitted',neededBy:String(f.get('date'))};try{await bloodApi.create(r);notify('Request submitted');navigate('/blood/requests/'+r.id)}catch{setError('Unable to submit request')}}
 const requestForm=()=> <>{title('New blood request','Submit a request for blood-bank staff review.')}<form className="panel form" onSubmit={createRequest}><label>Patient<FormSelect name="patient" searchable options={patients.map(p=>({value:p.id,label:p.name+' · '+p.id}))}/></label><label>Recorded blood group<FormSelect name="group" options={['O+','O−','A+','A−','B+','B−','AB+','AB−'].map(v=>({value:v,label:v}))}/></label><div className="form-grid"><label>Units<input name="units" type="number" min="1" required defaultValue="1"/></label><label>Urgency<FormSelect name="urgency" options={['Routine','Urgent'].map(v=>({value:v,label:v}))}/></label></div><label>Needed by<input type="date" name="date" required/></label><button className="btn primary" disabled={!online}>Submit request</button></form></>
 const detail=(p:Patient)=> <>{title('Patient record','Clinical record and access information.')}<div className="identity"><span className="avatar a0">{initials(p.name)}</span><div><h2>{p.name}</h2><p>{p.age} years · {p.sex} · {p.id}</p></div><span className="blood-tag">{p.blood}</span>{status(p.consent?'Active':'Required')}</div>{!p.consent?<div className="panel form"><h2>Consent required</h2><p>Access to the clinical summary is restricted.</p><div className="compare-actions"><button className="btn secondary" disabled={!online} onClick={()=>setModal('consent')}>Record consent</button>{button('Emergency access','lock','/patients/'+p.id+'/emergency')}</div></div>:<div className="panel form"><h2>Medical summary</h2>{[['Allergies',p.allergies],['Medicines',p.medicines],['Diagnoses',p.diagnoses],['Facility',p.facility]].map(([k,v])=><div className="detail-row" key={k}><strong>{k}</strong><span>{v}</span></div>)}<h2>Consent and access</h2><button className="btn secondary" disabled={!online} onClick={()=>setModal('consent')}>Revoke consent</button></div>}</>
 const content=()=>{
 if(!permitted||(path==='/admin/home'&&!['Facility admin','Privacy officer','Super admin'].includes(role)))return <div className="ref-panel form"><Icon name="lock"/><h2>Access restricted</h2><p>This view is outside your current staff role.</p><div className="role-options"><button className="btn secondary" onClick={()=>navigate(portalInfo[defaultPortal(role)].home)}>Return to your portal</button><button className="btn secondary" onClick={signOut}>Sign out</button></div></div>
 if(loading&&!patients.length)return <div className="panel form">Loading workspace…</div>
 if(error&&error.includes('Unable to load'))return <div className="panel form"><p>{error}</p><button className="btn primary" onClick={refresh}>Retry</button></div>
 if(path==='/blood/home')return <PortalHome portal="blood" role={role} requests={requests} navigate={navigate}/>
 if(path==='/admin/home')return <PortalHome portal="administration" role={role} requests={requests} navigate={navigate}/>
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
 if(path.endsWith('/emergency')&&current)return <>{title('Emergency access','Access is logged for privacy review.')}<form className="panel form" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);await recordApi.emergency(current.id,String(f.get('reason')));setNotice('Emergency access logged');navigate('/patients/'+current.id);setModal('emergency-record')}}><h2>{current.name} · {current.id}</h2><label>Reason<FormSelect name="reason" options={['Immediate clinical need','Urgent care coordination'].map(v=>({value:v,label:v}))}/></label><button className="btn primary" disabled={!online}>Confirm emergency access</button></form></>
 if(current&&path.startsWith('/patients/'))return modal==='emergency-record'?<EmergencyView patient={current} onClose={()=>setModal('')}/>:detail(current)
 if(path==='/matches')return <>{title('Duplicate review','Compare possible matches before recording a decision.')}<DuplicateReview patients={patients} navigate={navigate}/></>
 if(path==='/blood/requests')return <>{title('Blood requests','Track and review requests.',allowed('register')?button('New request','plus','/blood/requests/new'):undefined)}<section className="ref-panel"><OperationalViews key={locationSearch} kind="all-requests" requests={requests} navigate={navigate} initialStatus={new URLSearchParams(locationSearch).get('status')??''}/></section></>
 if(path==='/blood/requests/new')return requestForm()
 if(req&&path.startsWith('/blood/requests/'))return <>{title('Request '+req.id,'Request status and activity history.')}<RequestDetail key={req.id} request={req} role={role} online={online} onUpdate={()=>notify('Request updated')}/></>
 if(['/blood/donors','/blood/stock','/admin/staff'].includes(path)){
  const kind=path==='/blood/donors'?'donors':path==='/blood/stock'?'all-stock':'staff'
  return <>{title(item?.label??'Records','Search and review workspace records.')}<section className="ref-panel"><OperationalViews key={kind} kind={kind} requests={requests} navigate={navigate}/></section></>
 }
 if(['/admin/audit','/admin/emergency-reviews'].includes(path))return <>{title(path.endsWith('audit')?'Audit log':'Emergency reviews','Review recorded access events.')}<div className="panel form">{audits.length?audits.filter(a=>path.endsWith('audit')||!a.reviewed).map(a=><div className="detail-row" key={a.id}><span>{a.event} · {a.patientId}</span>{!a.reviewed&&<button className="btn secondary" onClick={()=>{a.reviewed=true;setNotice('Review completed')}}>Mark reviewed</button>}</div>):<p>No access events recorded.</p>}</div></>
 if(path==='/sign-in'||path==='/licence-status')return <div className="panel form"><h2>{path==='/sign-in'?'Sign in':'Licence status'}</h2><p>{path==='/sign-in'?'Choose a fictional staff role to enter the demo.':'A verified licence is required for clinical access.'}</p>{path==='/sign-in'&&roles.map(r=><button key={r} className="btn secondary" onClick={()=>{setRole(r);setVerified(true);navigate('/')}}>{r}</button>)}</div>
 return <div className="panel form"><h2>Page not found</h2>{button('Return to overview','grid','/')}</div>
 }
 if(!authenticated||path==='/sign-in')return <AuthPortal onSignIn={signIn} theme={theme} onTheme={()=>setTheme(theme==='dark'?'light':'dark')}/>
 const groupInPortal=(label:string)=>portal==='blood'?['Blood requests','Donor management','Stock inventory'].includes(label):portal==='administration'?label==='Administration':['Patient records','Analytics'].includes(label)
 const home=portalInfo[portal].home
 const allowedGroups=navGroups.filter(g=>groupInPortal(g.label)).map(g=>({...g,views:g.views.filter(v=>allowed(v.action)&&v.path!==home&&v.path!=='/')})).filter(g=>g.views.length)
 return <div className={'app ref-shell portal-'+portal}>
 {mobile&&<div className="scrim" onClick={()=>setMobile(false)}/>}
 <aside className={mobile?'sidebar open':'sidebar'}>
 <div className="brand"><div className="brand-mark"><Icon name="activity" size={23}/></div><strong>Hodan Health</strong></div>
 <div className="portal-side-label"><span className="portal-side-icon"><Icon name={portalInfo[portal].icon} size={19}/></span><span><small>Current portal</small><strong>{portalInfo[portal].label}</strong></span></div>
 <div className="side-nav"><div className="nav-label">Navigation</div>
 {link(home,<><Icon name="grid" size={18}/><span>Overview</span></>,path===home?'nav active':'nav')}
 {allowedGroups.map((g,i)=><details className={'nav-group nav-tone-'+(i%5)} key={g.label} open={g.views.some(v=>v.path===path)||undefined}><summary><span className="nav-group-icon"><Icon name={g.icon} size={17}/></span><span>{g.label}</span><Icon name="chevron" size={15}/></summary><div className="sub-nav">{g.views.map(v=>link(v.path,<><span className="sub-icon" style={{'--item-color':['#32b6a1','#8e83ef','#e5a645','#df7389','#4aa7d8'][g.views.indexOf(v)%5]} as React.CSSProperties}><Icon name={v.icon} size={15}/></span><span>{v.label}</span></>,path===v.path?'nav active':'nav'))}</div></details>)}
 </div>
 <div className="side-bottom">
 <button className="profile-card" onClick={()=>setMenu(menu==='account'?'':'account')} aria-expanded={menu==='account'}><span className="profile-avatar">{role==='Doctor'?'AY':role.split(' ').map(x=>x[0]).slice(0,2).join('').toUpperCase()}</span><span><strong>{role==='Doctor'?'Dr. Amina Yusuf':role}</strong><small>Staff workspace</small></span><Icon name="more" size={17}/></button>
 {menu==='account'&&<div className="account-menu modern-menu"><strong>Signed in as {role}</strong><button onClick={signOut}><Icon name="logout" size={16}/> Sign out</button></div>}
 </div></aside>
 <div className="main-shell"><header className="topbar"><div className="top-left"><button className="icon-btn mobile-menu" aria-label="Open navigation" onClick={()=>setMobile(true)}><Icon name="menu"/></button>
 {portalsFor(role).length>1?<SelectMenu label="Switch portal" icon={portalInfo[portal].icon} value={portal} options={portalsFor(role).map(p=>({value:p,label:portalInfo[p].label}))} onChange={p=>navigate(portalInfo[p as Portal].home)}/>:<span className="fixed-portal"><Icon name={portalInfo[portal].icon} size={16}/>{portalInfo[portal].label}</span>}
 <span className="breadcrumb"><Icon name="chevron" size={13}/><strong>{path===home?'Overview':item?.label??'Details'}</strong></span></div>
 <div className="top-actions">
 <button className="header-search" aria-label="Search workspace" onClick={()=>setModal('search')}><Icon name="search" size={17}/><span>Search workspace</span><kbd>⌘ K</kbd></button>
 <button className="header-action" aria-label={theme==='dark'?'Switch to day theme':'Switch to night theme'} title={theme==='dark'?'Day theme':'Night theme'} onClick={()=>setTheme(theme==='dark'?'light':'dark')}><Icon name={theme==='dark'?'sun':'moon'} size={18}/></button>
 {portal==='records'&&allowed('register')&&<button className="header-primary" onClick={()=>navigate('/patients/new')}><Icon name="plus" size={16}/> New patient</button>}
 {portal==='blood'&&allowed('register')&&<button className="header-primary" onClick={()=>navigate('/blood/requests/new')}><Icon name="plus" size={16}/> New request</button>}
 <button className="header-user" aria-label="Account menu" aria-expanded={menu==='header-account'} onClick={()=>setMenu(menu==='header-account'?'':'header-account')}>{role==='Doctor'?'AY':role.split(' ').map(x=>x[0]).slice(0,2).join('').toUpperCase()}</button>
 {menu==='header-account'&&<div className="facility-menu modern-menu"><strong>{role==='Doctor'?'Dr. Amina Yusuf':role}</strong><button onClick={signOut}><Icon name="logout" size={16}/> Sign out</button></div>}
 <button className="header-action" aria-label="Notifications" onClick={()=>setMenu(menu==='notifications'?'':'notifications')}><Icon name="bell" size={18}/></button>
 {menu==='notifications'&&<div className="facility-menu modern-menu"><strong>Notifications</strong>{allowed('bloodRequest')?<><p>{requests.filter(r=>r.urgency==='Urgent'&&['submitted','approved','matching'].includes(r.status)).length} urgent requests</p><button onClick={()=>navigate('/blood/home')}>View Blood Search</button></>:<p>No notifications for this role.</p>}</div>}
 </div></header>
 {!online&&<div className="offline">Offline · Some actions are unavailable.</div>}<main className="main-content">{content()}</main></div>
 {notice&&<div role="status" className="toast">{notice}</div>}
 {(modal==='search'||modal==='consent')&&<div className="modal-backdrop" onClick={()=>setModal('')}><div className="modal panel" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}><button className="icon-btn close" onClick={()=>setModal('')}><Icon name="x"/></button>{modal==='search'?<><h2>Search workspace</h2><div className="modal-search"><Icon name="search" size={18}/><input autoFocus className="search-input" placeholder="Search pages or patients" value={query} onChange={e=>setQuery(e.target.value)}/></div>{all.filter(x=>allowed(x.action)&&!(x.path==='/admin/home'&&!['Facility admin','Privacy officer','Super admin'].includes(role))&&x.label.toLowerCase().includes(query.toLowerCase())).map(x=><button className="search-result" key={x.path} onClick={()=>navigate(x.path)}>{x.label}</button>)}{can(role,'records',verified)&&query&&patients.filter(p=>p.name.toLowerCase().includes(query.toLowerCase())).slice(0,5).map(p=><button className="search-result" key={p.id} onClick={()=>navigate('/patients/'+p.id)}>{p.name} · {p.id}</button>)}</>:<><h2>{current?.consent?'Revoke consent for':'Record consent for'} {current?.name}?</h2><p>{current?.consent?'Clinical access will be restricted.':'Confirm that patient consent has been recorded.'}</p><button className="btn primary" onClick={async()=>{if(current){await recordApi.consent(current.id,!current.consent);notify('Consent updated')}setModal('')}}>Confirm</button></>}</div></div>}
 </div>
}
createRoot(document.getElementById('root')!).render(<App/>)
