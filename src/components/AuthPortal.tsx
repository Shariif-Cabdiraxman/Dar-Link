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
export function AuthPortal({onSignIn,theme,onTheme}:{onSignIn:(r:Role)=>void;theme:string;onTheme:()=>void}){
 const [selected,setSelected]=useState<Role>('Doctor')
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
     <div className="auth-heading"><span className="auth-kicker">Staff access</span><h1>Sign in</h1><p>Select your staff role to continue to your workspace.</p></div>
     <div className="auth-role-list" role="group" aria-label="Staff role">
      {roles.map(r=><button type="button" className={'auth-role-option'+(selected===r?' selected':'')} key={r} onClick={()=>setSelected(r)} aria-pressed={selected===r}>
       <span><strong>{r}</strong><small>{descriptions[r]}</small></span><span className="auth-radio" aria-hidden="true"/>
      </button>)}
     </div>
     <div className="auth-form-action"><button className="auth-continue" onClick={()=>onSignIn(selected)}>Enter workspace <Icon name="arrow" size={17}/></button>
      <p>{portalsFor(selected).map(p=>portalInfo[p].label).join(' · ')} access</p>
     </div>
    </main>
   </div>
   <p className="auth-note">Demo access · Fictional operational records</p>
  </div>
 </div>
}
