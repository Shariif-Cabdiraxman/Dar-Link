import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

export const roles = ['Doctor','Blood-bank staff','Facility admin','Privacy officer','Super admin']
export const demoEmails = ['doctor','blood','admin','privacy','super'].map(x=>x+'@dar-link.test')
export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  return salt+':'+scryptSync(password,salt,64).toString('hex')
}
export function verifyPassword(password, stored) {
  const [salt,hash] = stored.split(':')
  if (!salt || !hash) return false
  const actual = scryptSync(password,salt,64)
  const expected = Buffer.from(hash,'hex')
  return actual.length===expected.length && timingSafeEqual(actual,expected)
}
export function openDatabase(path, {demo=false}={}) {
  if(path!==':memory:') mkdirSync(dirname(path),{recursive:true})
  const db=new DatabaseSync(path)
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS migrations (version INTEGER PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
      role TEXT NOT NULL, password_hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
      verified INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
      expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS patients (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS requests (
      id TEXT PRIMARY KEY, patient_id TEXT NOT NULL REFERENCES patients(id), data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS request_history (
      id INTEGER PRIMARY KEY, request_id TEXT NOT NULL REFERENCES requests(id),
      status TEXT NOT NULL, time TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS resources (
      kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(kind,id)
    );
    CREATE TABLE IF NOT EXISTS audit (
      id TEXT PRIMARY KEY, actor INTEGER NOT NULL REFERENCES users(id),
      event TEXT NOT NULL, patient_id TEXT, time TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit_reviews (
      audit_id TEXT PRIMARY KEY REFERENCES audit(id), reviewer INTEGER NOT NULL REFERENCES users(id),
      time TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS duplicate_decisions (
      pair TEXT PRIMARY KEY, decision TEXT NOT NULL, actor INTEGER NOT NULL REFERENCES users(id)
    );
    CREATE TRIGGER IF NOT EXISTS audit_no_update BEFORE UPDATE ON audit
      BEGIN SELECT RAISE(ABORT,'Audit events are append only'); END;
    CREATE TRIGGER IF NOT EXISTS audit_no_delete BEFORE DELETE ON audit
      BEGIN SELECT RAISE(ABORT,'Audit events are append only'); END;
  `)
  db.prepare('INSERT OR IGNORE INTO migrations(version) VALUES(1)').run()
  if(demo && !db.prepare('SELECT 1 FROM migrations WHERE version=2').get()) {
    const seed=JSON.parse(readFileSync(fileURLToPath(new URL('../server-seed.json',import.meta.url)),'utf8'))
    db.exec('BEGIN IMMEDIATE')
    try {
      const patient=db.prepare('INSERT INTO patients VALUES(?,?)')
      for(const p of seed.patients) patient.run(p.id,JSON.stringify(p))
      const request=db.prepare('INSERT INTO requests VALUES(?,?,?)')
      for(const r of seed.requests) request.run(r.id,r.patientId,JSON.stringify(r))
      const history=db.prepare('INSERT INTO request_history(request_id,status,time) VALUES(?,?,?)')
      for(const [id,entries] of Object.entries(seed.history)) for(const h of entries) history.run(id,h.status,h.time)
      const resource=db.prepare('INSERT INTO resources VALUES(?,?,?)')
      for(const kind of ['donors','stock','staff']) seed[kind].forEach((item,i)=>resource.run(kind,item.id??String(i),JSON.stringify(item)))
      const user=db.prepare('INSERT INTO users(email,name,role,password_hash,verified) VALUES(?,?,?,?,1)')
      const password=hashPassword('DarLinkDemo!2026')
      roles.forEach((role,i)=>user.run(demoEmails[i],role==='Doctor'?'Dr. Amina Yusuf':role,role,password))
      db.prepare('INSERT INTO migrations VALUES(2)').run()
      db.exec('COMMIT')
    } catch(e) {db.exec('ROLLBACK');throw e}
  }
  return db
}
