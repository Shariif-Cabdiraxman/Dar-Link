import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase } from '../server/db.mjs'
import { createApp } from '../server/app.mjs'

test('authenticated workflows, access controls and persistence',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'dar-link-test-')),path=join(dir,'test.sqlite')
 let db=openDatabase(path,{demo:true}),server=createApp({db})
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 let base='http://127.0.0.1:'+server.address().port
 const call=async(path,{cookie,body,origin=base}={})=>{
  const response=await fetch(base+'/api'+path,{method:body===undefined?'GET':'POST',
   headers:{...(cookie?{Cookie:cookie}:{}),...(body===undefined?{}:{'Content-Type':'application/json',Origin:origin})},
   body:body===undefined?undefined:JSON.stringify(body)})
  return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0],headers:response.headers}
 }
 const login=async name=>{
  const result=await call('/login',{body:{email:name+'@dar-link.test',password:'DarLinkDemo!2026'}})
  assert.equal(result.status,200);assert.match(result.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/)
  return result.cookie
 }
 try {
  assert.equal((await call('/patients')).status,401)
  assert.equal((await call('/login',{body:{email:'doctor@dar-link.test',password:'wrong'}})).status,401)
  assert.equal((await call('/login',{body:{email:'doctor@dar-link.test',password:'DarLinkDemo!2026'},origin:'https://evil.example'})).status,403)
  const doctor=await login('doctor'),blood=await login('blood'),privacy=await login('privacy'),admin=await login('admin')
  assert.equal((await call('/patients',{cookie:blood})).status,403)
  assert.equal((await call('/audits',{cookie:doctor})).status,403)
  const patients=(await call('/patients',{cookie:doctor})).data
  const restricted=patients.find(p=>!p.consent)
  assert.equal(restricted.diagnoses,'Restricted')
  const emergency=await call('/patients/'+restricted.id+'/emergency',{cookie:doctor,body:{reason:'Immediate clinical need'}})
  assert.equal(emergency.status,200);assert.notEqual(emergency.data.diagnoses,'Restricted')
  const summary={blood:'O+',allergies:'Recorded',medicines:'Recorded',diagnoses:'Recorded'}
  assert.equal((await call('/patients/'+restricted.id+'/summary',{cookie:doctor,body:summary})).status,403)
  assert.equal((await call('/patients/'+patients.find(p=>p.consent).id+'/summary',{cookie:doctor,body:summary})).status,200)
  assert.equal((await call('/blood-resources',{cookie:doctor,body:{kind:'donors',name:'Test Donor',group:'O+'}})).status,403)
  const donor=await call('/blood-resources',{cookie:blood,body:{kind:'donors',name:'Test Donor',group:'O+'}})
  assert.equal(donor.status,201)
  assert.equal((await call('/donors/'+donor.data.id+'/review',{cookie:blood,body:{status:'Recorded'}})).status,200)
  assert.equal((await call('/blood-resources',{cookie:blood,body:{kind:'stock',group:'O+',component:'Plasma',expiry:'2027-01-01'}})).status,201)
  const events=(await call('/audits',{cookie:privacy})).data
  const event=events.find(e=>!e.reviewed)
  assert.ok(event)
  assert.equal((await call('/audits/'+event.id+'/review',{cookie:privacy,body:{}})).status,200)
  assert.throws(()=>db.prepare('DELETE FROM audit WHERE id=?').run(event.id),/append only/)
  const input={id:'BR-test',patientId:patients[0].id,group:'O+',component:'Red blood cells',units:1,urgency:'Routine',status:'submitted',neededBy:'2027-01-01'}
  assert.equal((await call('/requests',{cookie:doctor,body:input})).status,201)
  assert.equal((await call('/requests',{cookie:doctor,body:input})).status,409)
  assert.equal((await call('/requests/BR-test/transition',{cookie:doctor,body:{status:'approved'}})).status,403)
  assert.equal((await call('/requests/BR-test/transition',{cookie:blood,body:{status:'fulfilled'}})).status,409)
  assert.equal((await call('/requests/BR-test/transition',{cookie:blood,body:{status:'approved'}})).status,200)
  assert.equal((await call('/requests/BR-test/transition',{cookie:blood,body:{status:'matching'}})).status,200)
  assert.equal((await call('/requests/BR-test/transition',{cookie:blood,body:{status:'fulfilled'}})).status,200)
  assert.equal((await call('/requests/BR-test/transition',{cookie:blood,body:{status:'cancelled'}})).status,409)
  const staff={email:'new@example.test',name:'New Doctor',role:'Doctor',password:'LongTestPassword!'}
  assert.equal((await call('/staff',{cookie:admin,body:{...staff,role:'Super admin'}})).status,403)
  assert.equal((await call('/staff',{cookie:admin,body:staff})).status,201)
  const newUser=db.prepare('SELECT id FROM users WHERE email=?').get(staff.email)
  const pending=await call('/login',{body:{email:staff.email,password:staff.password}})
  assert.equal((await call('/patients',{cookie:pending.cookie})).status,403)
  assert.equal((await call('/staff/'+newUser.id+'/status',{cookie:admin,body:{status:'Verified'}})).status,200)
  assert.equal((await call('/patients',{cookie:pending.cookie})).status,200)
  assert.equal((await call('/staff/'+newUser.id+'/status',{cookie:admin,body:{status:'Disabled'}})).status,200)
  assert.equal((await call('/session',{cookie:pending.cookie})).status,401)
  assert.equal((await call('/logout',{cookie:doctor,body:{}})).status,200)
  assert.equal((await call('/session',{cookie:doctor})).status,401)
  await new Promise(r=>server.close(r));db.close()
  db=openDatabase(path);server=createApp({db})
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  base='http://127.0.0.1:'+server.address().port
  const again=await login('blood')
  assert.equal((await call('/requests',{cookie:again})).data.find(r=>r.id==='BR-test').status,'fulfilled')
 } finally {
  await new Promise(r=>server.close(r));db.close();rmSync(dir,{recursive:true,force:true})
 }
})
