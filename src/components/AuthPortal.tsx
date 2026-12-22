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
const icons:Record<Role,string>={'Doctor':'users','Blood-bank staff':'drop','Facility admin':'building','Privacy officer':'shield','Super admin':'grid'}
export function AuthPortal({onSignIn,theme,onTheme}:{onSignIn:(r:Role)=>void;theme:string;onTheme:()=>void}){
 const [selected,setSelected]=useState<Role>('Doctor')
 return <div className="auth-screen"><div className="auth-brand"><span className="auth-mark"><Icon name="activity" size={24}/></span><strong>Hodan Health</strong><button className="auth-theme" onClick={onTheme} aria-label={theme==='dark'?'Switch to day theme':'Switch to night theme'}><Icon name={theme==='dark'?'sun':'moon'} size={18}/></button></div>
 <div className="auth-card"><div className="auth-heading"><span className="auth-kicker">Workspace access</span><h1>Choose your portal</h1><p>Select a staff role to enter the demo workspace.</p></div>
 <div className="role-card-grid">{roles.map((r,i)=><button className={'role-card role-color-'+i+(selected===r?' selected':'')} key={r} onClick={()=>setSelected(r)} aria-pressed={selected===r}>
 <span className="role-card-icon"><Icon name={icons[r]} size={22}/></span><span><strong>{r}</strong><small>{descriptions[r]}</small></span><span className="role-radio">{selected===r&&<Icon name="check" size={13}/>}</span></button>)}</div>
 <div className="auth-footer"><span>{portalsFor(selected).map(p=>portalInfo[p].label).join(' · ')}</span><button className="auth-continue" onClick={()=>onSignIn(selected)}>Enter workspace <Icon name="arrow" size={17}/></button></div>
 </div><p className="auth-note">Demo access · Fictional operational records</p></div>
}
