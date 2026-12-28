import {useState,type FormEvent} from 'react'
import {bloodResourceApi} from '../services/api'
import {GlassDialog} from './glass/GlassDialog'
const groups=['O+','O−','A+','A−','B+','B−','AB+','AB−']
export function BloodResourceForm({kind,onUpdate}:{kind:'donors'|'stock';onUpdate:()=>void}){
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const submit=async(e:FormEvent<HTMLFormElement>)=>{
  e.preventDefault();const f=new FormData(e.currentTarget);setBusy(true);setError('')
  try{
   if(kind==='donors')await bloodResourceApi.addDonor({name:String(f.get('name')),group:String(f.get('group'))})
   else await bloodResourceApi.addStock({group:String(f.get('group')),component:String(f.get('component')),expiry:String(f.get('expiry'))})
   setOpen(false);onUpdate()
  }catch(err){setError(err instanceof Error?err.message:'Unable to save')}finally{setBusy(false)}
 }
 return <><button className="btn primary" onClick={()=>{setError('');setOpen(true)}}>{kind==='donors'?'Add donor record':'Record stock unit'}</button>
 {open&&<GlassDialog label={kind==='donors'?'Add donor record':'Record stock unit'} onClose={()=>setOpen(false)}>
  <form className="form" onSubmit={submit}><h2>{kind==='donors'?'Add donor record':'Record stock unit'}</h2>
   {kind==='donors'&&<label>Donor name<input name="name" minLength={2} maxLength={120} required/></label>}
   <label>Recorded blood group<select name="group">{groups.map(g=><option key={g}>{g}</option>)}</select></label>
   {kind==='stock'&&<><label>Component<select name="component">{['Red blood cells','Platelets','Plasma'].map(c=><option key={c}>{c}</option>)}</select></label>
    <label>Expiry date<input name="expiry" type="date" required/></label></>}
   {error&&<p role="alert">{error}</p>}<button disabled={busy} className="btn primary">Save record</button>
  </form></GlassDialog>}
 </>
}
