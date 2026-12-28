import { createServer } from 'node:http'
import { randomBytes, randomUUID, createHash } from 'node:crypto'
import { openDatabase, roles, hashPassword, verifyPassword } from './db.mjs'
import { z } from 'zod'

const patientInput=z.object({
  id:z.string().min(1).max(80), name:z.string().trim().min(2).max(120),
  age:z.number().int().min(0).max(120), sex:z.enum(['Female','Male']),
  blood:z.string().max(30), allergies:z.string().max(2000), consent:z.boolean(),
  facility:z.string().max(120), updated:z.string().max(30),
  medicines:z.string().max(2000), diagnoses:z.string().max(2000)
})
const requestInput=z.object({
  id:z.string().min(1).max(80),patientId:z.string().max(80),group:z.enum(['O+','O−','A+','A−','B+','B−','AB+','AB−']),
  component:z.enum(['Red blood cells','Platelets','Plasma']),units:z.number().int().min(1).max(100),
  urgency:z.enum(['Routine','Urgent']),status:z.literal('submitted'),neededBy:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
})
const allowed={
  Doctor:['records','register','bloodRequest','emergency'],
  'Blood-bank staff':['bloodRequest','bloodManage'],
  'Facility admin':['admin'], 'Privacy officer':['audit'],
  'Super admin':['records','register','bloodRequest','bloodManage','admin','audit','emergency']
}
export const permitted=(user,action)=>!!user && roles.includes(user.role) &&
  (user.role!=='Doctor'||!!user.verified) && allowed[user.role].includes(action)
const digest=s=>createHash('sha256').update(s).digest('hex')
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})}
const redacted=p=>p.consent?p:{...p,blood:'Not recorded',allergies:'Restricted',medicines:'Restricted',diagnoses:'Restricted'}

export function createApp({db=openDatabase(':memory:'),secure=false,origin,staticDir}={}) {
  const attempts=new Map()
  const server=createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','DENY')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'")
    res.setHeader('Cache-Control','no-store')
    if(secure)res.setHeader('Strict-Transport-Security','max-age=31536000')
    const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data))}
    try {
      const url=new URL(req.url,'http://localhost')
      const path=url.pathname
      if(!path.startsWith('/api/')) {
        if(staticDir) {await serveStatic(req,res,path,staticDir);return}
        fail(404,'Not found')
      }
      if(!['GET','HEAD'].includes(req.method)) {
        const requestOrigin=req.headers.origin
        const expected=origin??((secure?'https':'http')+'://'+req.headers.host)
        if(!requestOrigin||requestOrigin!==expected)fail(403,'Invalid request origin')
        if(!req.headers['content-type']?.startsWith('application/json'))fail(415,'JSON required')
      }
      const body=async()=>{
        let raw=''
        for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>16384)fail(413,'Request too large')}
        try{return JSON.parse(raw||'{}')}catch{fail(400,'Invalid JSON')}
      }
      const cookie=/(?:^|;\s*)dar_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie??'')?.[1]
      const user=cookie?db.prepare(`SELECT u.id,u.email,u.name,u.role,u.verified FROM sessions s
        JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>? AND u.active=1`).get(digest(cookie),Date.now()):null
      const requireAction=action=>{if(!user)fail(401,'Sign in required');if(!permitted(user,action))fail(403,'Access denied')}
      const audit=(event,id=null)=>db.prepare('INSERT INTO audit VALUES(?,?,?,?,?)').run(randomUUID(),user.id,event,id,new Date().toISOString())
      const transaction=fn=>{db.exec('BEGIN IMMEDIATE');try{const value=fn();db.exec('COMMIT');return value}catch(e){db.exec('ROLLBACK');throw e}}
      const cookieHeader=(value,age)=>`dar_session=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${secure?'; Secure':''}`
      if(path==='/api/login'&&req.method==='POST') {
        const key=req.socket.remoteAddress??'unknown'
        const now=Date.now(),entry=attempts.get(key)
        if(entry&&entry.until>now&&entry.count>=10)fail(429,'Too many attempts. Try again later')
        const input=z.object({email:z.string().email().max(254),password:z.string().min(1).max(256)}).parse(await body())
        const account=db.prepare('SELECT * FROM users WHERE email=? AND active=1').get(input.email.toLowerCase())
        // A fixed dummy hash keeps unknown-account verification on the same scrypt path.
        const dummy='00000000000000000000000000000000:'+ '00'.repeat(64)
        const valid=verifyPassword(input.password,account?.password_hash??dummy)
        if(!account||!valid) {
          const current=entry&&entry.until>now?entry:{count:0,until:now+15*60*1000}
          current.count++;attempts.set(key,current);fail(401,'Invalid email or password')
        }
        attempts.delete(key)
        const token=randomBytes(32).toString('hex'),expires=now+8*60*60*1000
        db.prepare('DELETE FROM sessions WHERE expires<=?').run(now)
        if(cookie)db.prepare('DELETE FROM sessions WHERE token_hash=?').run(digest(cookie))
        db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token),account.id,expires)
        db.prepare('INSERT INTO audit VALUES(?,?,?,?,?)').run(randomUUID(),account.id,'Staff signed in',null,new Date().toISOString())
        res.setHeader('Set-Cookie',cookieHeader(token,28800))
        return send(200,{id:account.id,email:account.email,name:account.name,role:account.role,verified:!!account.verified})
      }
      if(!user)fail(401,'Sign in required')
      if(path==='/api/session'&&req.method==='GET')return send(200,user)
      if(path==='/api/logout'&&req.method==='POST') {
        db.prepare('DELETE FROM sessions WHERE token_hash=?').run(digest(cookie))
        audit('Staff signed out')
        res.setHeader('Set-Cookie',cookieHeader('',0));return send(200,{ok:true})
      }
      if(path==='/api/patients'&&req.method==='GET') {
        requireAction('records')
        audit('Patient registry accessed')
        return send(200,db.prepare('SELECT data FROM patients ORDER BY rowid DESC').all().map(r=>redacted(JSON.parse(r.data))))
      }
      if(path==='/api/patients'&&req.method==='POST') {
        requireAction('register')
        const p=patientInput.parse(await body())
        transaction(()=>{
          if(db.prepare('SELECT 1 FROM patients WHERE id=?').get(p.id))fail(409,'Patient ID already exists')
          db.prepare('INSERT INTO patients VALUES(?,?)').run(p.id,JSON.stringify(p));audit('Patient registered',p.id)
        })
        return send(201,redacted(p))
      }
      const patientRoute=/^\/api\/patients\/([^/]+)\/(consent|emergency)$/.exec(path)
      if(patientRoute&&req.method==='POST') {
        const [,raw,operation]=patientRoute,id=decodeURIComponent(raw)
        requireAction(operation==='emergency'?'emergency':'records')
        const input=await body()
        const row=db.prepare('SELECT data FROM patients WHERE id=?').get(id)
        if(!row)fail(404,'Patient not found')
        const p=JSON.parse(row.data)
        if(operation==='consent') {
          const {value}=z.object({value:z.boolean()}).parse(input)
          transaction(()=>{p.consent=value;db.prepare('UPDATE patients SET data=? WHERE id=?').run(JSON.stringify(p),id);audit('Consent updated',id)})
          return send(200,redacted(p))
        }
        const {reason}=z.object({reason:z.enum(['Immediate clinical need','Urgent care coordination'])}).parse(input)
        transaction(()=>audit('Emergency access · '+reason,id))
        return send(200,p)
      }
      const clinicalRoute=/^\/api\/patients\/([^/]+)\/summary$/.exec(path)
      if(clinicalRoute&&req.method==='POST') {
        requireAction('records')
        const input=z.object({blood:z.enum(['Not recorded','O+','O−','A+','A−','B+','B−','AB+','AB−']),
          allergies:z.string().max(2000),medicines:z.string().max(2000),diagnoses:z.string().max(2000)}).parse(await body())
        const id=decodeURIComponent(clinicalRoute[1])
        const result=transaction(()=>{
          const row=db.prepare('SELECT data FROM patients WHERE id=?').get(id)
          if(!row)fail(404,'Patient not found')
          const p=JSON.parse(row.data)
          if(!p.consent)fail(403,'Consent required')
          Object.assign(p,input,{updated:new Date().toISOString().slice(0,10)})
          db.prepare('UPDATE patients SET data=? WHERE id=?').run(JSON.stringify(p),id)
          audit('Clinical summary updated',id)
          return p
        })
        return send(200,result)
      }
      if(path==='/api/requests'&&req.method==='GET') {
        requireAction('bloodRequest')
        return send(200,db.prepare('SELECT data FROM requests ORDER BY rowid DESC').all().map(r=>JSON.parse(r.data)))
      }
      if(path==='/api/requests'&&req.method==='POST') {
        requireAction('register')
        const r=requestInput.parse(await body()),time=new Date().toISOString()
        transaction(()=>{
          if(!db.prepare('SELECT 1 FROM patients WHERE id=?').get(r.patientId))fail(404,'Patient not found')
          if(db.prepare('SELECT 1 FROM requests WHERE id=?').get(r.id))fail(409,'Request ID already exists')
          db.prepare('INSERT INTO requests VALUES(?,?,?)').run(r.id,r.patientId,JSON.stringify(r))
          db.prepare('INSERT INTO request_history(request_id,status,time) VALUES(?,?,?)').run(r.id,r.status,time)
          audit('Request submitted',r.patientId)
        })
        return send(201,r)
      }
      const transition=/^\/api\/requests\/([^/]+)\/transition$/.exec(path)
      if(transition&&req.method==='POST') {
        requireAction('bloodRequest')
        const {status}=z.object({status:z.enum(['approved','matching','fulfilled','rejected','cancelled'])}).parse(await body())
        if(status!=='cancelled')requireAction('bloodManage')
        const id=decodeURIComponent(transition[1])
        transaction(()=>{
          const row=db.prepare('SELECT data FROM requests WHERE id=?').get(id)
          if(!row)fail(404,'Request not found')
          const r=JSON.parse(row.data),next={submitted:'approved',approved:'matching',matching:'fulfilled'}
          if(!next[r.status] || !(next[r.status]===status||status==='cancelled'||(r.status==='submitted'&&status==='rejected')))fail(409,'Invalid transition')
          r.status=status
          db.prepare('UPDATE requests SET data=? WHERE id=?').run(JSON.stringify(r),id)
          db.prepare('INSERT INTO request_history(request_id,status,time) VALUES(?,?,?)').run(id,status,new Date().toISOString())
          audit('Request '+id+' · '+status,r.patientId)
        })
        return send(200,{ok:true})
      }
      if(path==='/api/history'&&req.method==='GET') {
        requireAction('bloodRequest')
        const history={}
        for(const r of db.prepare('SELECT request_id,status,time FROM request_history ORDER BY id').all())
          (history[r.request_id]??=[]).push({status:r.status,time:r.time})
        return send(200,history)
      }
      if(path==='/api/resources'&&req.method==='GET') {
        const result={donors:[],stock:[],staff:[]}
        for(const r of db.prepare('SELECT kind,data FROM resources').all())
          if(r.kind!=='staff'&&permitted(user,'bloodManage'))result[r.kind].push(JSON.parse(r.data))
        if(permitted(user,'admin'))result.staff=db.prepare('SELECT id,email,name,role,active,verified FROM users ORDER BY name').all()
          .map(u=>({...u,status:!u.active?'Disabled':u.verified?'Verified':'Pending'}))
        return send(200,result)
      }
      if(path==='/api/blood-resources'&&req.method==='POST') {
        requireAction('bloodManage')
        const group=z.enum(['O+','O−','A+','A−','B+','B−','AB+','AB−'])
        const input=z.discriminatedUnion('kind',[
          z.object({kind:z.literal('donors'),name:z.string().trim().min(2).max(120),group}),
          z.object({kind:z.literal('stock'),group,component:z.enum(['Red blood cells','Platelets','Plasma']),
            expiry:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)})
        ]).parse(await body())
        const id=(input.kind==='donors'?'DN-':'UN-')+randomUUID()
        const item=input.kind==='donors'?{id,name:input.name,group:input.group,status:'Review required'}:
          {id,group:input.group,component:input.component,expiry:input.expiry}
        transaction(()=>{
          db.prepare('INSERT INTO resources VALUES(?,?,?)').run(input.kind,id,JSON.stringify(item))
          audit(input.kind==='donors'?'Donor record added':'Stock unit recorded')
        })
        return send(201,item)
      }
      const donorReview=/^\/api\/donors\/([^/]+)\/review$/.exec(path)
      if(donorReview&&req.method==='POST') {
        requireAction('bloodManage')
        const {status}=z.object({status:z.enum(['Recorded','Review required'])}).parse(await body())
        const id=decodeURIComponent(donorReview[1])
        transaction(()=>{
          const row=db.prepare("SELECT data FROM resources WHERE kind='donors' AND id=?").get(id)
          if(!row)fail(404,'Donor not found')
          const item=JSON.parse(row.data);item.status=status
          db.prepare("UPDATE resources SET data=? WHERE kind='donors' AND id=?").run(JSON.stringify(item),id)
          audit('Donor record review updated')
        })
        return send(200,{ok:true})
      }
      if(path==='/api/staff'&&req.method==='POST') {
        requireAction('admin')
        const input=z.object({email:z.string().email().max(254),name:z.string().trim().min(2).max(120),
          role:z.enum(roles),password:z.string().min(12).max(256)}).parse(await body())
        if(user.role!=='Super admin'&&!['Doctor','Blood-bank staff'].includes(input.role))fail(403,'Access denied')
        transaction(()=>{
          if(db.prepare('SELECT 1 FROM users WHERE email=?').get(input.email.toLowerCase()))fail(409,'Email already exists')
          db.prepare('INSERT INTO users(email,name,role,password_hash,verified) VALUES(?,?,?,?,?)')
            .run(input.email.toLowerCase(),input.name,input.role,hashPassword(input.password),input.role==='Doctor'?0:1)
          audit('Staff account created')
        })
        return send(201,{ok:true})
      }
      const staffRoute=/^\/api\/staff\/(\d+)\/status$/.exec(path)
      if(staffRoute&&req.method==='POST') {
        requireAction('admin')
        const {status}=z.object({status:z.enum(['Verified','Disabled'])}).parse(await body())
        const id=Number(staffRoute[1]),target=db.prepare('SELECT * FROM users WHERE id=?').get(id)
        if(!target)fail(404,'Staff account not found')
        if(id===user.id || (user.role!=='Super admin'&&!['Doctor','Blood-bank staff'].includes(target.role)))fail(403,'Access denied')
        transaction(()=>{
          if(status==='Verified')db.prepare('UPDATE users SET verified=1,active=1 WHERE id=?').run(id)
          else {db.prepare('UPDATE users SET active=0 WHERE id=?').run(id);db.prepare('DELETE FROM sessions WHERE user_id=?').run(id)}
          audit('Staff account '+id+' · '+status)
        })
        return send(200,{ok:true})
      }
      if(path==='/api/audits'&&req.method==='GET') {
        requireAction('audit')
        return send(200,db.prepare(`SELECT a.id,a.event,a.patient_id AS patientId,a.time,
          CASE WHEN r.audit_id IS NOT NULL OR a.event NOT LIKE 'Emergency access · %' THEN 1 ELSE 0 END AS reviewed
          FROM audit a LEFT JOIN audit_reviews r ON r.audit_id=a.id ORDER BY a.rowid DESC`).all().map(a=>({...a,reviewed:!!a.reviewed})))
      }
      const review=/^\/api\/audits\/([^/]+)\/review$/.exec(path)
      if(review&&req.method==='POST') {
        requireAction('audit');await body()
        const id=decodeURIComponent(review[1])
        if(!db.prepare("SELECT 1 FROM audit WHERE id=? AND event LIKE 'Emergency access · %'").get(id))fail(404,'Review not found')
        db.prepare('INSERT OR IGNORE INTO audit_reviews VALUES(?,?,?)').run(id,user.id,new Date().toISOString())
        return send(200,{ok:true})
      }
      if(path==='/api/duplicates'&&req.method==='GET') {
        requireAction('records')
        return send(200,Object.fromEntries(db.prepare('SELECT pair,decision FROM duplicate_decisions').all().map(r=>[r.pair,r.decision])))
      }
      if(path==='/api/duplicates'&&req.method==='POST') {
        requireAction('records')
        const {ids,decision}=z.object({ids:z.array(z.string().max(80)).length(2),decision:z.enum(['Keep separate','Escalated','Link for review'])}).parse(await body())
        const pair=[...ids].sort().join('|')
        if(ids[0]===ids[1]||ids.some(id=>!db.prepare('SELECT 1 FROM patients WHERE id=?').get(id)))fail(400,'Invalid pair')
        transaction(()=>{db.prepare('INSERT OR REPLACE INTO duplicate_decisions VALUES(?,?,?)').run(pair,decision,user.id);audit('Duplicate review: '+decision,ids[0])})
        return send(200,{ok:true})
      }
      fail(404,'Not found')
    } catch(e) {
      if(res.headersSent){res.end();return}
      if(e instanceof z.ZodError)return send(400,{error:'Invalid input'})
      if(e.status)return send(e.status,{error:e.message})
      console.error('API error',e)
      send(500,{error:'Internal server error'})
    }
  })
  return server
}

import { readFile, stat } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
async function serveStatic(req,res,path,root) {
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return}
  const base=resolve(root),file=resolve(base,'.'+decodeURIComponent(path))
  if(file!==base&&!file.startsWith(base+sep)){res.writeHead(403);res.end();return}
  let target=file
  try {if(!(await stat(target)).isFile())target=resolve(base,'index.html')}
  catch {if(extname(path)){res.writeHead(404);res.end();return}target=resolve(base,'index.html')}
  const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon','.json':'application/json','.woff2':'font/woff2'}
  const data=await readFile(target)
  res.writeHead(200,{'Content-Type':types[extname(target)]??'application/octet-stream'})
  res.end(req.method==='HEAD'?undefined:data)
}
