import {useState,type FormEvent} from 'react'
import {staff,staffApi,type Staff} from '../services/api'
import {roles,type Role} from '../lib/permissions'
import {GlassDialog} from './glass/GlassDialog'

export function StaffManagement({role,onUpdate}:{role:Role;onUpdate:()=>void}){
 const [creating,setCreating]=useState(false),[selected,setSelected]=useState<Staff|null>(null)
 const [error,setError]=useState(''),[busy,setBusy]=useState(false)
 const assignable=role==='Super admin'?roles:['Doctor','Blood-bank staff'] as Role[]
 const create=async(e:FormEvent<HTMLFormElement>)=>{
  e.preventDefault();const f=new FormData(e.currentTarget);setBusy(true);setError('')
  try{await staffApi.create({name:String(f.get('name')),email:String(f.get('email')),role:f.get('role') as Role,password:String(f.get('password'))});setCreating(false);onUpdate()}
  catch(err){setError(err instanceof Error?err.message:'Account creation failed')}finally{setBusy(false)}
 }
 const change=async(status:'Verified'|'Disabled')=>{
  if(!selected)return;setBusy(true);setError('')
  try{await staffApi.status(selected.id,status);setSelected(null);onUpdate()}
  catch(err){setError(err instanceof Error?err.message:'Update failed')}finally{setBusy(false)}
 }
 return <section className="ref-panel form">
  <div className="compare-actions"><h2>Staff accounts</h2><button className="btn primary" onClick={()=>{setError('');setCreating(true)}}>Add staff account</button></div>
  {staff.map(s=><div className="detail-row" key={s.id}><span><strong>{s.name}</strong><br/>{s.email} · {s.role} · {s.status}</span>
   {assignable.includes(s.role)&&<button className="btn secondary" onClick={()=>{setError('');setSelected(s)}}>Manage</button>}</div>)}
  {creating&&<GlassDialog label="Add staff account" onClose={()=>setCreating(false)}>
   <form className="form" onSubmit={create}><h2>Add staff account</h2>
    <label>Name<input name="name" required minLength={2} maxLength={120}/></label>
    <label>Email<input name="email" type="email" required/></label>
    <label>Role<select name="role">{assignable.map(r=><option key={r}>{r}</option>)}</select></label>
    <label>Initial password<input name="password" type="password" autoComplete="new-password" minLength={12} required/></label>
    {error&&<p role="alert">{error}</p>}<button className="btn primary" disabled={busy}>Create account</button>
   </form></GlassDialog>}
  {selected&&<GlassDialog label="Manage staff account" onClose={()=>setSelected(null)}>
   <h2>{selected.name}</h2><p>Verify credentials before approving clinical access.</p>
   {error&&<p role="alert">{error}</p>}
   <div className="compare-actions"><button disabled={busy} className="btn primary" onClick={()=>change('Verified')}>Verify and enable</button>
   <button disabled={busy} className="btn secondary" onClick={()=>change('Disabled')}>Disable account</button></div>
  </GlassDialog>}
 </section>
}
