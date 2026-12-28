import {useState} from 'react'
import {Icon} from '../lib/icons'
import {roles,portalsFor,portalInfo,type Role} from '../lib/permissions'
const descriptions:Record<Role,string>={
 Doctor:'Patient records, consent and blood requests',
 'Blood-bank staff':'Blood requests, donor registry and stock',
 'Facility admin':'Staff accounts and licence reviews',
 'Privacy officer':'Audit logs and emergency reviews',
 'Super admin':'All portals and staff permissions'
}
export function AuthPortal({onSignIn,theme,onTheme}:{onSignIn:(email:string,password:string)=>Promise<void>;theme:string;onTheme:()=>void}){
 const [selected,setSelected]=useState<Role>('Doctor')
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const demoEmails:Record<Role,string>={'Doctor':'doctor@dar-link.test','Blood-bank staff':'blood@dar-link.test','Facility admin':'admin@dar-link.test','Privacy officer':'privacy@dar-link.test','Super admin':'super@dar-link.test'}
 return <div className="auth-screen">
  <header className="auth-topbar">
   <div className="auth-header-brand"><span className="brand-mark"><Icon name="activity" size={23}/></span><strong>Hodan Health</strong></div>
   <div className="auth-header-actions"><span className="auth-header-label">Workspace access</span><button className="header-action" onClick={onTheme} aria-label={theme==='dark'?'Switch to day theme':'Switch to night theme'} title={theme==='dark'?'Day theme':'Night theme'}><Icon name={theme==='dark'?'sun':'moon'} size={18}/></button></div>
  </header>
  <div className="auth-body">
   <div className="auth-layout">
    <aside className="auth-story">
     <div className="auth-photo"><img src="/images/clinical-workspace.webp" alt="Medical professional holding a phone with a stethoscope"/></div>
     <div className="auth-story-content">
      <span className="auth-story-label">Hodan Health</span>
      <h2>Clinical workspace</h2>
      <p>Patient records, blood services and facility operations.</p>
     </div>
    </aside>
    <main className="auth-form">
     <div className="auth-heading"><span className="auth-kicker">Staff access</span><h1>Sign in</h1><p>Use your staff account to continue to your workspace.</p></div>
     <form className="form" onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{await onSignIn(email,password)}catch(err){setError(err instanceof Error?err.message:'Sign in failed')}finally{setBusy(false)}}}>
      <label>Email<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
      <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>
      {error&&<p role="alert" className="error">{error}</p>}
      <button disabled={busy} className="auth-continue">{busy?'Signing in…':'Sign in'} <Icon name="arrow" size={17}/></button>
     </form>
     {import.meta.env.VITE_DEMO_ACCOUNTS==='true'&&<>
     <p>Local demo accounts</p>
     <div className="auth-role-list" role="group" aria-label="Demo account">
      {roles.map(r=><button type="button" className={'auth-role-option'+(selected===r?' selected':'')} key={r} onClick={()=>{setSelected(r);setEmail(demoEmails[r]);setPassword('DarLinkDemo!2026')}} aria-pressed={selected===r}>
       <span><strong>{r}</strong><small>{descriptions[r]}</small></span><span className="auth-radio" aria-hidden="true"/>
      </button>)}
     </div>
     <div className="auth-form-action"><p>{portalsFor(selected).map(p=>portalInfo[p].label).join(' · ')} access</p></div>
     </>}
    </main>
   </div>
   <p className="auth-note">Staff workspace · Authorized access only</p>
  </div>
 </div>
}
